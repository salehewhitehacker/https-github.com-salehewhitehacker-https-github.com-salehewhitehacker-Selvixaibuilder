import crypto from 'crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  referralCodes,
  referrals,
  referralSettings,
  securityEvents,
  userAuthAccounts,
  users,
} from '../../../db/schema.ts';
import type {
  ReferralRecordDTO,
  ReferralSettingsDTO,
  ReferralSummaryDTO,
} from '../../../shared/types/models.ts';
import { recordAuditLog } from './auditService.ts';
import { sendReferralRewardEmail } from '../emailService.ts';

const REFERRAL_CODE_REGEX = /^SLV[A-Z0-9]{4,10}$/;
const DEVICE_FP_REGEX = /^[a-zA-Z0-9_-]{16,128}$/;
const SAME_IP_LOOKBACK_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
const GLOBAL_IP_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const IP_ANCHOR_THROTTLE_MS = 6 * 60 * 60 * 1000; // 6 hours
const REFERRER_HOURLY_CAP = 10;

const BLOCKED_MESSAGE_SW =
  'Referral imezuiwa na mfumo wa usalama. Huwezi kujialika mwenyewe au kutumia IP/kifaa kilekile kupata credits.';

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

function getReferralHmacSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.ADMIN_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'selvix-ref-hmac-v1'
  );
}

function normalizeIp(ip: string | null | undefined): string {
  if (!ip) return '';
  const cleaned = ip.replace(/^::ffff:/i, '').trim().toLowerCase();
  if (!cleaned || cleaned === 'unknown') return '';
  return cleaned;
}

function hashReferralSignal(kind: 'ip' | 'device', value: string): string {
  return crypto
    .createHmac('sha256', getReferralHmacSecret())
    .update(`selvix-ref:${kind}:${value}`)
    .digest('hex')
    .slice(0, 32);
}

function hashIpForFraudCheck(ip: string): string {
  return hashReferralSignal('ip', normalizeIp(ip) || 'unknown');
}

function sanitizeDeviceFingerprint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!DEVICE_FP_REGEX.test(trimmed)) return null;
  return trimmed;
}

function canonicalizeEmail(raw: string): string {
  const clean = raw.trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return clean;
  let local = clean.slice(0, atIdx);
  let domain = clean.slice(atIdx + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  const plusIdx = local.indexOf('+');
  if (plusIdx !== -1) local = local.slice(0, plusIdx);
  if (domain === 'gmail.com') {
    local = local.replace(/\./g, '');
  }
  return `${local}@${domain}`;
}

function generateCandidateCode(uid: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${uid}|${Date.now()}|${Math.random()}`)
    .digest('hex')
    .toUpperCase();
  return `SLV${hash.slice(0, 5)}`;
}

async function logReferralSecurityEvent(params: {
  userUid: string;
  email?: string | null;
  eventType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number;
  status: 'recorded' | 'flagged';
  ipAddress: string;
  userAgent?: string | null;
  details: Record<string, unknown>;
}): Promise<void> {
  try {
    await withRlsContext(params.userUid, 'system_auth', async (tx) => {
      await tx.insert(securityEvents).values({
        userUid: params.userUid,
        email: params.email ?? null,
        eventType: params.eventType,
        severity: params.severity,
        riskScore: params.riskScore,
        ipAddress: params.ipAddress || null,
        userAgent: params.userAgent ? params.userAgent.slice(0, 500) : null,
        status: params.status,
        detailsJson: params.details,
      });
    });
  } catch (err) {
    console.warn('[Referral Security Event Log Warning]', err instanceof Error ? err.message : err);
  }
}

async function recordBlockedReferralAudit(params: {
  referralCode: string;
  referrerUid: string;
  referredUid: string;
  referredEmail: string;
  fraudFlag: string;
  ipAddress: string;
  ipHash: string;
  deviceHash: string | null;
  userAgent?: string | null;
}): Promise<void> {
  await logReferralSecurityEvent({
    userUid: params.referredUid,
    email: params.referredEmail,
    eventType: 'rate_limit',
    severity: 'high',
    riskScore: 85,
    status: 'flagged',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    details: {
      channel: 'referral_anti_fraud',
      reason: params.fraudFlag,
      referralCode: params.referralCode,
      referrerUid: params.referrerUid,
      referredUid: params.referredUid,
      ipHash: params.ipHash,
      deviceHash: params.deviceHash,
    },
  });

  await recordAuditLog(
    { uid: params.referredUid, email: params.referredEmail, role: 'system_auth' },
    'REFERRAL_FRAUD_BLOCKED',
    'referral',
    params.referrerUid,
    {
      referralCode: params.referralCode,
      referredUid: params.referredUid,
      fraudFlag: params.fraudFlag,
      ipHash: params.ipHash,
      deviceMatch: Boolean(params.deviceHash),
    },
    params.ipAddress || null
  );
}

/**
 * Anchors the referrer's current IP and optional device fingerprint hash in security_events
 * when they open their invite link / QR code. Throttled to once every 6 hours per IP.
 * This guarantees same-IP self-referrals are caught even for older accounts.
 */
export async function recordReferrerActivityIp(params: {
  userUid: string;
  email?: string | null;
  ipAddress: string;
  userAgent?: string | null;
  deviceFingerprint?: string | null;
}): Promise<void> {
  const cleanIp = normalizeIp(params.ipAddress);
  const cleanDeviceFp = sanitizeDeviceFingerprint(params.deviceFingerprint);
  const deviceHash = cleanDeviceFp ? hashReferralSignal('device', cleanDeviceFp) : null;
  if (!params.userUid || (!cleanIp && !deviceHash)) return;

  try {
    const throttleCutoff = new Date(Date.now() - IP_ANCHOR_THROTTLE_MS);
    const recentExists = await withRlsContext(params.userUid, 'system_auth', async (tx) => {
      const rows = await tx
        .select({
          ipAddress: securityEvents.ipAddress,
          detailsJson: securityEvents.detailsJson,
        })
        .from(securityEvents)
        .where(
          and(
            eq(securityEvents.userUid, params.userUid),
            gte(securityEvents.createdAt, throttleCutoff)
          )
        )
        .orderBy(desc(securityEvents.createdAt))
        .limit(30);

      return rows.some((r) => {
        const ipMatches = !cleanIp || normalizeIp(r.ipAddress) === cleanIp;
        const storedDevice =
          typeof r.detailsJson?.deviceHash === 'string' ? r.detailsJson.deviceHash : null;
        const deviceMatches = !deviceHash || storedDevice === deviceHash;
        return ipMatches && deviceMatches;
      });
    });

    if (recentExists) return;

    await logReferralSecurityEvent({
      userUid: params.userUid,
      email: params.email ?? null,
      eventType: 'referral_ip_anchor',
      severity: 'low',
      riskScore: 0,
      status: 'recorded',
      ipAddress: cleanIp,
      userAgent: params.userAgent,
      details: {
        channel: 'referral_anchor',
        ipHash: cleanIp ? hashReferralSignal('ip', cleanIp) : null,
        deviceHash,
      },
    });
  } catch (err) {
    console.warn('[Referral IP Anchor Warning]', err instanceof Error ? err.message : err);
  }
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
 * Enforces strict multi-layer anti-fraud protection:
 *  - Blocks self-referral by UID, canonical email (Gmail dot/+alias), and phone number.
 *  - Blocks same-IP claims matching the referrer's historical IPs (even with a new Google account).
 *  - Blocks duplicate IP claims for the same referrer or across the platform within 30 days.
 *  - Blocks same browser/device fingerprint hash matching the referrer or a prior claim.
 *  - Enforces atomic single-claim insertion so concurrent calls can never double-grant credits.
 */
export async function claimReferralInvite(params: {
  code: string;
  referredUid: string;
  referredEmail: string;
  ipAddress: string;
  userAgent?: string | null;
  deviceFingerprint?: string | null;
}): Promise<{
  ok: boolean;
  status: 'pending' | 'rewarded' | 'blocked' | 'ignored';
  message: string;
  fraudFlag?: string;
}> {
  const settings = await ensureReferralSettingsSeeded();
  if (!settings.enabled) {
    return {
      ok: false,
      status: 'ignored',
      message: 'Referral reward program is currently paused.',
    };
  }

  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode || !REFERRAL_CODE_REGEX.test(cleanCode)) {
    return { ok: false, status: 'ignored', message: 'Invalid referral code format.' };
  }

  const cleanIp = normalizeIp(params.ipAddress);
  const ipHash = hashIpForFraudCheck(cleanIp || params.ipAddress);
  const cleanDeviceFp = sanitizeDeviceFingerprint(params.deviceFingerprint);
  const deviceHash = cleanDeviceFp ? hashReferralSignal('device', cleanDeviceFp) : null;
  const cleanReferredEmail = params.referredEmail.trim().toLowerCase();
  const canonicalReferredEmail = canonicalizeEmail(cleanReferredEmail);

  const claimOutcome = await withRlsContext(params.referredUid, 'system_auth', async (tx) => {
    // 1. Lookup code owner
    const codeRows = await tx
      .select()
      .from(referralCodes)
      .where(eq(referralCodes.code, cleanCode));
    if (!codeRows[0]) {
      return {
        ok: false,
        status: 'ignored' as const,
        message: 'Invalid referral code.',
        referrerUid: '',
        referrerEmail: '',
        referrerName: '',
        fraudFlag: undefined as string | undefined,
        shouldAuditBlock: false,
      };
    }
    const referrerUid = codeRows[0].userUid;

    // 2. Prevent self-referral by UID (do not insert row for own UID)
    if (referrerUid === params.referredUid) {
      return {
        ok: false,
        status: 'blocked' as const,
        message: BLOCKED_MESSAGE_SW,
        referrerUid,
        referrerEmail: '',
        referrerName: '',
        fraudFlag: 'SELF_REFERRAL_UID',
        shouldAuditBlock: true,
      };
    }

    // 3. Idempotent check: already processed for this referredUid
    const existingRef = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.referredUid, params.referredUid));
    if (existingRef[0]) {
      if (existingRef[0].status === 'blocked') {
        return {
          ok: false,
          status: 'blocked' as const,
          message: BLOCKED_MESSAGE_SW,
          referrerUid,
          referrerEmail: '',
          referrerName: '',
          fraudFlag: existingRef[0].fraudFlag ?? 'BLOCKED',
          shouldAuditBlock: false,
        };
      }
      return {
        ok: true,
        status: (existingRef[0].status === 'rewarded' ? 'rewarded' : 'pending') as
          | 'pending'
          | 'rewarded',
        message: 'Referral already attributed.',
        referrerUid,
        referrerEmail: '',
        referrerName: '',
        fraudFlag: undefined as string | undefined,
        shouldAuditBlock: false,
      };
    }

    // 4. Lookup referrer profile & status
    const referrerUsers = await tx
      .select()
      .from(users)
      .where(eq(users.uid, referrerUid));
    const referrerUser = referrerUsers[0] ?? null;
    if (!referrerUser || referrerUser.status === 'suspended') {
      return {
        ok: false,
        status: 'ignored' as const,
        message: 'Referral code owner is not eligible.',
        referrerUid,
        referrerEmail: '',
        referrerName: '',
        fraudFlag: undefined as string | undefined,
        shouldAuditBlock: false,
      };
    }

    const blockClaim = async (fraudFlag: string) => {
      await tx
        .insert(referrals)
        .values({
          referralCode: cleanCode,
          referrerUid,
          referredUid: params.referredUid,
          referredEmail: cleanReferredEmail,
          status: 'blocked',
          rewardCredits: 0,
          inviteeBonusGranted: 0,
          fraudFlag,
          ipHash,
        })
        .onConflictDoNothing({ target: referrals.referredUid });

      return {
        ok: false,
        status: 'blocked' as const,
        message: BLOCKED_MESSAGE_SW,
        referrerUid,
        referrerEmail: '',
        referrerName: '',
        fraudFlag,
        shouldAuditBlock: true,
      };
    };

    // 5. Self-referral by Canonical Email (blocks Gmail dots & +alias tricks)
    if (canonicalizeEmail(referrerUser.email) === canonicalReferredEmail) {
      return await blockClaim('SELF_REFERRAL_EMAIL');
    }

    // 6. Self-referral by verified/normalized phone number
    const authAccounts = await tx
      .select({
        uid: userAuthAccounts.uid,
        phoneNormalized: userAuthAccounts.phoneNormalized,
      })
      .from(userAuthAccounts)
      .where(inArray(userAuthAccounts.uid, [referrerUid, params.referredUid]));
    const referrerPhone = authAccounts.find((a) => a.uid === referrerUid)?.phoneNormalized;
    const referredPhone = authAccounts.find((a) => a.uid === params.referredUid)?.phoneNormalized;
    if (referrerPhone && referredPhone && referrerPhone === referredPhone) {
      return await blockClaim('SELF_REFERRAL_PHONE');
    }

    // 7. Same-IP & Same-Device Checks against Referrer's Historical Security Events (90 days)
    const lookbackDate = new Date(Date.now() - SAME_IP_LOOKBACK_MS);
    const referrerEvents = await tx
      .select({
        ipAddress: securityEvents.ipAddress,
        detailsJson: securityEvents.detailsJson,
      })
      .from(securityEvents)
      .where(
        and(
          eq(securityEvents.userUid, referrerUid),
          gte(securityEvents.createdAt, lookbackDate)
        )
      )
      .orderBy(desc(securityEvents.createdAt))
      .limit(200);

    if (cleanIp) {
      const matchesReferrerIp = referrerEvents.some(
        (evt) => normalizeIp(evt.ipAddress) === cleanIp
      );
      if (matchesReferrerIp) {
        return await blockClaim('SAME_IP_SELF_REFERRAL');
      }
    }

    if (deviceHash) {
      const matchesReferrerDevice = referrerEvents.some(
        (evt) => evt.detailsJson?.deviceHash === deviceHash
      );
      if (matchesReferrerDevice) {
        return await blockClaim('SAME_DEVICE_FINGERPRINT');
      }
    }

    // 8. IP Reuse Guards on referrals table
    if (cleanIp) {
      const sameIpClaims = await tx
        .select({
          referrerUid: referrals.referrerUid,
          status: referrals.status,
          createdAt: referrals.createdAt,
        })
        .from(referrals)
        .where(eq(referrals.ipHash, ipHash));

      // Never allow two claims from the same IP for the same referrer (ever)
      if (sameIpClaims.some((r) => r.referrerUid === referrerUid)) {
        return await blockClaim('DUPLICATE_IP_SAME_REFERRER');
      }

      // Block any IP that already claimed a referral within 30 days
      const cooldownCutoff = new Date(Date.now() - GLOBAL_IP_COOLDOWN_MS);
      if (sameIpClaims.some((r) => new Date(r.createdAt) >= cooldownCutoff)) {
        return await blockClaim('IP_ALREADY_USED');
      }
    }

    // 9. Cross-account Device Fingerprint Guard (last 30 days)
    if (deviceHash) {
      const cooldownCutoff = new Date(Date.now() - GLOBAL_IP_COOLDOWN_MS);
      const deviceMatches = await tx
        .select({ userUid: securityEvents.userUid })
        .from(securityEvents)
        .where(
          and(
            gte(securityEvents.createdAt, cooldownCutoff),
            sql`${securityEvents.detailsJson}->>'deviceHash' = ${deviceHash}`
          )
        )
        .limit(5);

      if (deviceMatches.some((row) => row.userUid && row.userUid !== params.referredUid)) {
        return await blockClaim('SAME_DEVICE_FINGERPRINT');
      }
    }

    // 10. Referrer Velocity Burst Guard (max 10 valid claims per hour)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentForReferrer = await tx
      .select({ id: referrals.id })
      .from(referrals)
      .where(
        and(
          eq(referrals.referrerUid, referrerUid),
          gte(referrals.createdAt, oneHourAgo)
        )
      );
    if (recentForReferrer.length >= REFERRER_HOURLY_CAP) {
      return await blockClaim('REFERRER_VELOCITY_EXCEEDED');
    }

    // 11. Atomic referral record insertion BEFORE awarding ANY credits
    const immediateReward = !settings.requireFirstAiUse;
    const inviteeBonus = Math.max(0, settings.inviteeBonusCredits);
    const referrerReward = Math.max(0, settings.referrerRewardCredits);

    const inserted = await tx
      .insert(referrals)
      .values({
        referralCode: cleanCode,
        referrerUid,
        referredUid: params.referredUid,
        referredEmail: cleanReferredEmail,
        status: immediateReward ? 'rewarded' : 'pending',
        rewardCredits: immediateReward ? referrerReward : 0,
        inviteeBonusGranted: inviteeBonus,
        ipHash,
        qualifiedAt: immediateReward ? new Date() : null,
        rewardedAt: immediateReward ? new Date() : null,
      })
      .onConflictDoNothing({ target: referrals.referredUid })
      .returning();

    if (!inserted[0]) {
      return {
        ok: true,
        status: 'pending' as const,
        message: 'Referral already attributed.',
        referrerUid,
        referrerEmail: '',
        referrerName: '',
        fraudFlag: undefined as string | undefined,
        shouldAuditBlock: false,
      };
    }

    // 12. Grant invitee welcome bonus safely after atomic insert succeeded
    if (inviteeBonus > 0) {
      await tx
        .update(users)
        .set({
          creditsBalance: sql`${users.creditsBalance} + ${inviteeBonus}`,
          topUpCredits: sql`${users.topUpCredits} + ${inviteeBonus}`,
        })
        .where(eq(users.uid, params.referredUid));
    }

    if (immediateReward && referrerReward > 0) {
      await tx
        .update(users)
        .set({
          creditsBalance: sql`${users.creditsBalance} + ${referrerReward}`,
          topUpCredits: sql`${users.topUpCredits} + ${referrerReward}`,
        })
        .where(eq(users.uid, referrerUid));
    }

    return {
      ok: true,
      status: (immediateReward ? 'rewarded' : 'pending') as 'pending' | 'rewarded',
      message: immediateReward
        ? `Referral credited with ${referrerReward} credits.`
        : `Invite linked! Referrer will earn ${referrerReward} credits when you start building with AI.`,
      referrerUid,
      referrerEmail: immediateReward ? referrerUser.email : '',
      referrerName: immediateReward ? referrerUser.fullName : '',
      fraudFlag: undefined as string | undefined,
      shouldAuditBlock: false,
    };
  });

  if (claimOutcome.shouldAuditBlock && claimOutcome.fraudFlag) {
    await recordBlockedReferralAudit({
      referralCode: cleanCode,
      referrerUid: claimOutcome.referrerUid,
      referredUid: params.referredUid,
      referredEmail: cleanReferredEmail,
      fraudFlag: claimOutcome.fraudFlag,
      ipAddress: cleanIp,
      ipHash,
      deviceHash,
      userAgent: params.userAgent,
    });
  } else if (claimOutcome.ok && (claimOutcome.status === 'pending' || claimOutcome.status === 'rewarded')) {
    await logReferralSecurityEvent({
      userUid: params.referredUid,
      email: cleanReferredEmail,
      eventType: 'referral_claimed',
      severity: 'low',
      riskScore: 0,
      status: 'recorded',
      ipAddress: cleanIp,
      userAgent: params.userAgent,
      details: {
        channel: 'referral_claim',
        referralCode: cleanCode,
        referrerUid: claimOutcome.referrerUid,
        ipHash,
        deviceHash,
        outcome: claimOutcome.status,
      },
    });
  }

  if (
    claimOutcome.status === 'rewarded' &&
    claimOutcome.referrerEmail &&
    settings.referrerRewardCredits > 0
  ) {
    void sendReferralRewardEmail({
      toEmail: claimOutcome.referrerEmail,
      fullName: claimOutcome.referrerName || 'Builder',
      creditsEarned: settings.referrerRewardCredits,
      referredEmail: cleanReferredEmail,
    }).catch(() => {});
  }

  return {
    ok: claimOutcome.ok,
    status: claimOutcome.status,
    message: claimOutcome.message,
    fraudFlag: claimOutcome.fraudFlag,
  };
}

/**
 * Atomically promotes a pending referral to rewarded once the invited friend
 * performs their first real AI generation on SELVIX AI.
 * Re-checks referrer status, caller IP, and device fingerprint to block VPN-switch self-referrals.
 */
export async function qualifyAndRewardReferral(
  referredUid: string,
  callerIp?: string | null,
  deviceFingerprint?: string | null
): Promise<{
  rewarded: boolean;
  creditsAwarded: number;
  blocked?: boolean;
}> {
  if (!referredUid || referredUid.trim() === '') {
    return { rewarded: false, creditsAwarded: 0 };
  }

  const settings = await ensureReferralSettingsSeeded();
  if (!settings.enabled) {
    return { rewarded: false, creditsAwarded: 0 };
  }

  const cleanCallerIp = normalizeIp(callerIp);
  const cleanDeviceFp = sanitizeDeviceFingerprint(deviceFingerprint);
  const deviceHash = cleanDeviceFp ? hashReferralSignal('device', cleanDeviceFp) : null;

  const result = await withRlsContext(referredUid, 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(referrals)
      .where(eq(referrals.referredUid, referredUid));

    const ref = rows[0];
    if (!ref || ref.status !== 'pending') {
      return {
        rewarded: false,
        creditsAwarded: 0,
        blocked: false,
        fraudFlag: undefined as string | undefined,
        referralCode: '',
        referrerUid: '',
        referrerEmail: '',
        referrerName: '',
        referredEmail: '',
        ipHash: '',
      };
    }

    const referrerRows = await tx
      .select()
      .from(users)
      .where(eq(users.uid, ref.referrerUid));
    const referrerUser = referrerRows[0] ?? null;

    if (!referrerUser || referrerUser.status === 'suspended') {
      return {
        rewarded: false,
        creditsAwarded: 0,
        blocked: true,
        fraudFlag: 'REFERRER_SUSPENDED',
        referralCode: ref.referralCode,
        referrerUid: ref.referrerUid,
        referrerEmail: '',
        referrerName: '',
        referredEmail: ref.referredEmail,
        ipHash: ref.ipHash ?? '',
      };
    }

    // Re-check same-IP and same-device at qualification time (blocks VPN-signup then real-IP usage)
    if (cleanCallerIp || deviceHash) {
      const lookbackDate = new Date(Date.now() - SAME_IP_LOOKBACK_MS);
      const referrerEvents = await tx
        .select({
          ipAddress: securityEvents.ipAddress,
          detailsJson: securityEvents.detailsJson,
        })
        .from(securityEvents)
        .where(
          and(
            eq(securityEvents.userUid, ref.referrerUid),
            gte(securityEvents.createdAt, lookbackDate)
          )
        )
        .orderBy(desc(securityEvents.createdAt))
        .limit(200);

      const ipFraud =
        Boolean(cleanCallerIp) &&
        referrerEvents.some((evt) => normalizeIp(evt.ipAddress) === cleanCallerIp);
      const deviceFraud =
        Boolean(deviceHash) &&
        referrerEvents.some((evt) => evt.detailsJson?.deviceHash === deviceHash);

      if (ipFraud || deviceFraud) {
        const fraudFlag = ipFraud ? 'SAME_IP_AT_QUALIFICATION' : 'SAME_DEVICE_AT_QUALIFICATION';
        await tx
          .update(referrals)
          .set({
            status: 'blocked',
            rewardCredits: 0,
            fraudFlag,
          })
          .where(and(eq(referrals.id, ref.id), eq(referrals.status, 'pending')));

        return {
          rewarded: false,
          creditsAwarded: 0,
          blocked: true,
          fraudFlag,
          referralCode: ref.referralCode,
          referrerUid: ref.referrerUid,
          referrerEmail: '',
          referrerName: '',
          referredEmail: ref.referredEmail,
          ipHash: ref.ipHash ?? hashIpForFraudCheck(cleanCallerIp || 'unknown'),
        };
      }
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
      .where(and(eq(referrals.id, ref.id), eq(referrals.status, 'pending')))
      .returning();

    if (!updated[0]) {
      return {
        rewarded: false,
        creditsAwarded: 0,
        blocked: false,
        fraudFlag: undefined as string | undefined,
        referralCode: ref.referralCode,
        referrerUid: ref.referrerUid,
        referrerEmail: '',
        referrerName: '',
        referredEmail: ref.referredEmail,
        ipHash: ref.ipHash ?? '',
      };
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

    return {
      rewarded: true,
      creditsAwarded: rewardAmount,
      blocked: false,
      fraudFlag: undefined as string | undefined,
      referralCode: ref.referralCode,
      referrerUid: ref.referrerUid,
      referrerEmail: referrerUser.email,
      referrerName: referrerUser.fullName,
      referredEmail: ref.referredEmail,
      ipHash: ref.ipHash ?? '',
    };
  });

  if (result.blocked && result.fraudFlag) {
    await recordBlockedReferralAudit({
      referralCode: result.referralCode,
      referrerUid: result.referrerUid,
      referredUid,
      referredEmail: result.referredEmail,
      fraudFlag: result.fraudFlag,
      ipAddress: cleanCallerIp,
      ipHash: result.ipHash,
      deviceHash,
    });
    return { rewarded: false, creditsAwarded: 0, blocked: true };
  }

  if (result.rewarded) {
    await recordAuditLog(
      { uid: referredUid, email: 'referral_qualification', role: 'system_auth' },
      'REFERRAL_REWARD_GRANTED',
      'user',
      result.referrerUid,
      { referredUid, creditsAwarded: result.creditsAwarded },
      cleanCallerIp || null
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
