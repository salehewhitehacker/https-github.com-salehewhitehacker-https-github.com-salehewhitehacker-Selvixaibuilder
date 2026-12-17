import crypto from 'crypto';
import { desc, eq, gte, sql } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  referralCodes,
  referrals,
  referralSettings,
  users,
} from '../../../db/schema.ts';
import type {
  ReferralRecordDTO,
  ReferralSettingsDTO,
  ReferralSummaryDTO,
} from '../../../shared/types/models.ts';
import { recordAuditLog } from './auditService.ts';
import { sendReferralRewardEmail } from '../emailService.ts';

function toSettingsDTO(row: typeof referralSettings.$inferSelect): ReferralSettingsDTO {
  return {
    enabled: row.enabled,
    referrerRewardCredits: row.referrerRewardCredits,
    inviteeBonusCredits: row.inviteeBonusCredits,
    requireFirstAiUse: row.requireFirstAiUse,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function toRecordDTO(row: typeof referrals.$inferSelect): ReferralRecordDTO {
  return {
    id: row.id,
    referralCode: row.referralCode,
    referrerUid: row.referrerUid,
    referredUid: row.referredUid,
    referredEmail: row.referredEmail,
    status:
      row.status === 'rewarded' || row.status === 'blocked' ? row.status : 'pending',
    rewardCredits: row.rewardCredits,
    inviteeBonusGranted: row.inviteeBonusGranted,
    fraudFlag: row.fraudFlag,
    createdAt: row.createdAt.toISOString(),
    qualifiedAt: row.qualifiedAt ? row.qualifiedAt.toISOString() : null,
    rewardedAt: row.rewardedAt ? row.rewardedAt.toISOString() : null,
  };
}

function hashIpForFraudCheck(ip: string): string {
  return crypto.createHash('sha256').update(`selvix-ref|${ip}`).digest('hex').slice(0, 24);
}

function generateCandidateCode(uid: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${uid}|${Date.now()}|${Math.random()}`)
    .digest('hex')
    .toUpperCase();
  return `SLV${hash.slice(0, 5)}`;
}

export async function ensureReferralSettingsSeeded(): Promise<ReferralSettingsDTO> {
  return withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(referralSettings)
      .where(eq(referralSettings.id, 'default'));
    if (rows[0]) return toSettingsDTO(rows[0]);

    const inserted = await tx
      .insert(referralSettings)
      .values({
        id: 'default',
        enabled: true,
        referrerRewardCredits: 100,
        inviteeBonusCredits: 100,
        requireFirstAiUse: true,
        updatedBy: 'system_seed',
      })
      .onConflictDoNothing({ target: referralSettings.id })
      .returning();

    if (inserted[0]) return toSettingsDTO(inserted[0]);
    const fallback = await tx
      .select()
      .from(referralSettings)
      .where(eq(referralSettings.id, 'default'));
    return toSettingsDTO(fallback[0]);
  });
}

export async function getOrCreateReferralCode(userUid: string): Promise<string> {
  return withRlsContext(userUid, 'system_auth', async (tx) => {
    const existing = await tx
      .select()
      .from(referralCodes)
      .where(eq(referralCodes.userUid, userUid));
    if (existing[0]) return existing[0].code;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCandidateCode(userUid);
      try {
        await tx.insert(referralCodes).values({ userUid, code });
        return code;
      } catch {
        // Retry if rare code collision occurs
      }
    }
    const fallbackCode = `SLV${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    await tx.insert(referralCodes).values({ userUid, code: fallbackCode });
    return fallbackCode;
  });
}

export async function getReferralSummaryForUser(userUid: string): Promise<ReferralSummaryDTO> {
  const settings = await ensureReferralSettingsSeeded();
  const code = await getOrCreateReferralCode(userUid);

  const history = await withRlsContext(userUid, 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.referrerUid, userUid))
      .orderBy(desc(referrals.createdAt));
    return rows.map(toRecordDTO);
  });

  const successfulReferrals = history.filter((r) => r.status === 'rewarded').length;
  const pendingReferrals = history.filter((r) => r.status === 'pending').length;
  const earnedCredits = history.reduce((sum, r) => sum + r.rewardCredits, 0);

  return {
    code,
    settings,
    stats: {
      totalInvitations: history.length,
      successfulReferrals,
      pendingReferrals,
      earnedCredits,
    },
    history,
  };
}

/**
 * Claims an invite code when a new user registers/syncs.
 * Enforces anti-fraud checks (blocks self-referral, duplicate referral, and IP abuse).
 */
export async function claimReferralInvite(params: {
  code: string;
  referredUid: string;
  referredEmail: string;
  ipAddress: string;
}): Promise<{ ok: boolean; status: 'pending' | 'rewarded' | 'ignored'; message: string }> {
  const settings = await ensureReferralSettingsSeeded();
  if (!settings.enabled) {
    return { ok: false, status: 'ignored', message: 'Referral reward program is currently paused.' };
  }

  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode) {
    return { ok: false, status: 'ignored', message: 'Missing referral code.' };
  }

    const ipHash = hashIpForFraudCheck(params.ipAddress);

  const claimOutcome = await withRlsContext(params.referredUid, 'system_auth', async (tx) => {
    // 1. Lookup code owner
    const codeRows = await tx
      .select()
      .from(referralCodes)
      .where(eq(referralCodes.code, cleanCode));
    if (!codeRows[0]) {
      return { ok: false, status: 'ignored' as const, message: 'Invalid referral code.', referrerEmail: '', referrerName: '' };
    }
    const referrerUid = codeRows[0].userUid;

    // 2. Prevent self-referral by UID or Email
    if (referrerUid === params.referredUid) {
      return { ok: false, status: 'ignored' as const, message: 'Self-referrals are not permitted.', referrerEmail: '', referrerName: '' };
    }
    const referrerUsers = await tx
      .select()
      .from(users)
      .where(eq(users.uid, referrerUid));
    const referrerUser = referrerUsers[0] ?? null;
    if (
      referrerUser &&
      referrerUser.email.toLowerCase() === params.referredEmail.trim().toLowerCase()
    ) {
      return { ok: false, status: 'ignored' as const, message: 'Self-referrals are not permitted.', referrerEmail: '', referrerName: '' };
    }

    // 3. Prevent duplicate referral for same referredUid
    const existingRef = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.referredUid, params.referredUid));
    if (existingRef[0]) {
      return {
        ok: true,
        status: (existingRef[0].status === 'rewarded' ? 'rewarded' : 'pending') as 'pending' | 'rewarded',
        message: 'Referral already attributed.',
        referrerEmail: '',
        referrerName: '',
      };
    }

    // 4. Rate/IP fraud guard: max 3 signups per IP hash per 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const sameIpClaims = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.ipHash, ipHash));
    const recentSameIp = sameIpClaims.filter((r) => new Date(r.createdAt) >= oneDayAgo);
    const suspicious = recentSameIp.length >= 3;

    if (suspicious) {
      await tx.insert(referrals).values({
        referralCode: cleanCode,
        referrerUid,
        referredUid: params.referredUid,
        referredEmail: params.referredEmail.trim().toLowerCase(),
        status: 'blocked',
        rewardCredits: 0,
        inviteeBonusGranted: 0,
        fraudFlag: 'IP_VELOCITY_EXCEEDED',
        ipHash,
      });
      return {
        ok: false,
        status: 'ignored' as const,
        message: 'Referral flagged by automated anti-abuse protection.',
        referrerEmail: '',
        referrerName: '',
      };
    }

    // 5. Grant invitee welcome bonus if configured
    const inviteeBonus = settings.inviteeBonusCredits;
    if (inviteeBonus > 0) {
      await tx
        .update(users)
        .set({
          creditsBalance: sql`${users.creditsBalance} + ${inviteeBonus}`,
          topUpCredits: sql`${users.topUpCredits} + ${inviteeBonus}`,
        })
        .where(eq(users.uid, params.referredUid));
    }

    // 6. If first AI use is NOT required, reward referrer immediately; otherwise keep pending
    const immediateReward = !settings.requireFirstAiUse;
    await tx.insert(referrals).values({
      referralCode: cleanCode,
      referrerUid,
      referredUid: params.referredUid,
      referredEmail: params.referredEmail.trim().toLowerCase(),
      status: immediateReward ? 'rewarded' : 'pending',
      rewardCredits: immediateReward ? settings.referrerRewardCredits : 0,
      inviteeBonusGranted: inviteeBonus,
      ipHash,
      qualifiedAt: immediateReward ? new Date() : null,
      rewardedAt: immediateReward ? new Date() : null,
    });

    if (immediateReward && settings.referrerRewardCredits > 0) {
      await tx
        .update(users)
        .set({
          creditsBalance: sql`${users.creditsBalance} + ${settings.referrerRewardCredits}`,
          topUpCredits: sql`${users.topUpCredits} + ${settings.referrerRewardCredits}`,
        })
        .where(eq(users.uid, referrerUid));
    }

    return {
      ok: true,
      status: (immediateReward ? 'rewarded' : 'pending') as 'pending' | 'rewarded',
      message: immediateReward
        ? `Referral credited with ${settings.referrerRewardCredits} credits.`
        : `Invite linked! Referrer will earn ${settings.referrerRewardCredits} credits when you start building with AI.`,
      referrerEmail: immediateReward ? referrerUser?.email ?? '' : '',
      referrerName: immediateReward ? referrerUser?.fullName ?? '' : '',
    };
  });

  if (claimOutcome.status === 'rewarded' && claimOutcome.referrerEmail && settings.referrerRewardCredits > 0) {
    void sendReferralRewardEmail({
      toEmail: claimOutcome.referrerEmail,
      fullName: claimOutcome.referrerName || 'Builder',
      creditsEarned: settings.referrerRewardCredits,
      referredEmail: params.referredEmail.trim().toLowerCase(),
    }).catch(() => {});
  }

  return {
    ok: claimOutcome.ok,
    status: claimOutcome.status,
    message: claimOutcome.message,
  };
}

/**
 * Atomically promotes a pending referral to rewarded once the invited friend
 * performs their first real AI generation on SELVIX AI.
 */
export async function qualifyAndRewardReferral(referredUid: string): Promise<{
  rewarded: boolean;
  creditsAwarded: number;
}> {
  if (!referredUid || referredUid.trim() === '') {
    return { rewarded: false, creditsAwarded: 0 };
  }

  const settings = await ensureReferralSettingsSeeded();
  if (!settings.enabled) {
    return { rewarded: false, creditsAwarded: 0 };
  }

  const result = await withRlsContext(referredUid, 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.referredUid, referredUid));

    const ref = rows[0];
    if (!ref || ref.status !== 'pending') {
      return { rewarded: false, creditsAwarded: 0, referrerUid: '' };
    }

    const rewardAmount = Math.max(0, settings.referrerRewardCredits);
    const updated = await tx
      .update(referrals)
      .set({
        status: 'rewarded',
        rewardCredits: rewardAmount,
        qualifiedAt: new Date(),
        rewardedAt: new Date(),
      })
      .where(eq(referrals.id, ref.id))
      .returning();

    if (!updated[0]) {
      return { rewarded: false, creditsAwarded: 0, referrerUid: '' };
    }

    if (rewardAmount > 0) {
      await tx
        .update(users)
        .set({
          creditsBalance: sql`${users.creditsBalance} + ${rewardAmount}`,
          topUpCredits: sql`${users.topUpCredits} + ${rewardAmount}`,
        })
        .where(eq(users.uid, ref.referrerUid));
    }

    const referrerRows = await tx
      .select()
      .from(users)
      .where(eq(users.uid, ref.referrerUid));

    return {
      rewarded: true,
      creditsAwarded: rewardAmount,
      referrerUid: ref.referrerUid,
      referrerEmail: referrerRows[0]?.email ?? '',
      referrerName: referrerRows[0]?.fullName ?? '',
      referredEmail: ref.referredEmail,
    };
  });

  if (result.rewarded) {
    await recordAuditLog(
      { uid: referredUid, email: 'referral_qualification', role: 'system_auth' },
      'REFERRAL_REWARD_GRANTED',
      'user',
      result.referrerUid,
      { referredUid, creditsAwarded: result.creditsAwarded },
      null
    );

    if (result.referrerEmail && result.creditsAwarded > 0) {
      void sendReferralRewardEmail({
        toEmail: result.referrerEmail,
        fullName: result.referrerName || 'Builder',
        creditsEarned: result.creditsAwarded,
        referredEmail: result.referredEmail,
      }).catch(() => {});
    }
  }

  return { rewarded: result.rewarded, creditsAwarded: result.creditsAwarded };
}

export async function updateReferralSettingsAdmin(
  adminUid: string,
  adminRole: string,
  patch: Partial<ReferralSettingsDTO>
): Promise<ReferralSettingsDTO> {
  const current = await ensureReferralSettingsSeeded();
  const next = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    referrerRewardCredits:
      typeof patch.referrerRewardCredits === 'number' && Number.isFinite(patch.referrerRewardCredits)
        ? Math.max(0, Math.min(100000, Math.round(patch.referrerRewardCredits)))
        : current.referrerRewardCredits,
    inviteeBonusCredits:
      typeof patch.inviteeBonusCredits === 'number' && Number.isFinite(patch.inviteeBonusCredits)
        ? Math.max(0, Math.min(100000, Math.round(patch.inviteeBonusCredits)))
        : current.inviteeBonusCredits,
    requireFirstAiUse:
      typeof patch.requireFirstAiUse === 'boolean'
        ? patch.requireFirstAiUse
        : current.requireFirstAiUse,
  };

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const updated = await tx
      .update(referralSettings)
      .set({
        ...next,
        updatedBy: adminUid,
        updatedAt: new Date(),
      })
      .where(eq(referralSettings.id, 'default'))
      .returning();
    return toSettingsDTO(updated[0]);
  });
}

export async function getAllReferralsAdmin(
  adminUid: string,
  adminRole: string
): Promise<{ settings: ReferralSettingsDTO; referrals: ReferralRecordDTO[] }> {
  const settings = await ensureReferralSettingsSeeded();
  const list = await withRlsContext(adminUid, adminRole, async (tx) => {
    const rows = await tx.select().from(referrals).orderBy(desc(referrals.createdAt));
    return rows.map(toRecordDTO);
  });
  return { settings, referrals: list };
}

export async function updateReferralStatusAdmin(
  adminUid: string,
  adminRole: string,
  id: number,
  status: 'blocked' | 'pending' | 'rewarded'
): Promise<ReferralRecordDTO | null> {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const existing = await tx.select().from(referrals).where(eq(referrals.id, id));
    if (!existing[0]) return null;

    const updated = await tx
      .update(referrals)
      .set({
        status,
        fraudFlag: status === 'blocked' ? 'BLOCKED_BY_ADMIN' : null,
      })
      .where(eq(referrals.id, id))
      .returning();
    return updated[0] ? toRecordDTO(updated[0]) : null;
  });
}
