import crypto from 'crypto';
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { adminMfaSettings, otpChallenges } from '../../db/schema.ts';
import { constantTimeCompare, decryptSecret, encryptSecret } from './admin/cryptoSecurity.ts';
import { maskEmailAddress, maskPhoneNumber, normalizePhoneNumber } from './nextsmsService.ts';

export type OtpPurpose =
  | 'user_register'
  | 'user_login'
  | 'user_reset'
  | 'admin_login'
  | 'admin_setup';

export type OtpChannel = 'whatsapp' | 'email';

export interface AdminMfaSettingsPublicDTO {
  whatsappOtpEnabled: boolean;
  emailOtpEnabled: boolean;
  requireBothChannels: boolean;
  otpExpiryMinutes: number;
  resendCooldownSec: number;
  primaryWhatsappConfigured: boolean;
  primaryWhatsappMasked: string | null;
  backupWhatsappConfigured: boolean;
  backupWhatsappMasked: string | null;
  backupEmailConfigured: boolean;
  backupEmailMasked: string | null;
  loginAlertWhatsappEnabled: boolean;
  loginAlertEmailEnabled: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface AdminMfaDestinations {
  primaryWhatsapp: string | null;
  backupWhatsapp: string | null;
  backupEmail: string | null;
}

const EPHEMERAL_OTP_HMAC_KEY = crypto.randomBytes(32);

function getOtpHmacKey(): Buffer {
  const seed =
    process.env.OTP_HMAC_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_ENCRYPTION_KEY?.trim() ||
    process.env.SQL_PASSWORD?.trim();
  if (!seed) return EPHEMERAL_OTP_HMAC_KEY;
  return crypto.createHash('sha256').update(`selvix-otp-hmac-v1:${seed}`).digest();
}

export function hashDestination(normalizedDestination: string): string {
  return crypto
    .createHmac('sha256', getOtpHmacKey())
    .update(`dest:${normalizedDestination.trim().toLowerCase()}`)
    .digest('hex');
}

export function hashOtpCode(params: {
  challengeId: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
  otpCode: string;
}): string {
  const context = `otp:${params.challengeId}:${params.purpose}:${params.channel}:${params.otpCode.trim()}`;
  return crypto.createHmac('sha256', getOtpHmacKey()).update(context).digest('hex');
}

export function generateNumericOtp(digits = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

/**
 * Generates two guaranteed-distinct 6-digit OTPs so dual-channel MFA
 * always sends different codes to WhatsApp and Email simultaneously.
 */
export function generateDistinctOtpPair(digits = 6): {
  whatsappCode: string;
  emailCode: string;
} {
  const whatsappCode = generateNumericOtp(digits);
  let emailCode = generateNumericOtp(digits);
  while (emailCode === whatsappCode) {
    emailCode = generateNumericOtp(digits);
  }
  return { whatsappCode, emailCode };
}

export function generateChallengeId(): string {
  return `otp_${crypto.randomBytes(16).toString('hex')}`;
}

export function generateChallengeGroupId(): string {
  return `grp_${crypto.randomBytes(16).toString('hex')}`;
}

export async function createOtpChallenge(params: {
  challengeGroupId: string;
  userUid?: string | null;
  purpose: OtpPurpose;
  channel: OtpChannel;
  destinationNormalized: string;
  destinationMasked: string;
  otpCode: string;
  expiryMinutes: number;
  maxAttempts?: number;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ challengeId: string; expiresAt: Date }> {
  const challengeId = generateChallengeId();
  const safeExpiryMinutes = Math.max(1, Math.min(30, params.expiryMinutes || 5));
  const expiresAt = new Date(Date.now() + safeExpiryMinutes * 60 * 1000);
  const destinationHash = hashDestination(params.destinationNormalized);
  const otpHash = hashOtpCode({
    challengeId,
    purpose: params.purpose,
    channel: params.channel,
    otpCode: params.otpCode,
  });

  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx.insert(otpChallenges).values({
      id: challengeId,
      challengeGroupId: params.challengeGroupId,
      userUid: params.userUid ?? null,
      purpose: params.purpose,
      channel: params.channel,
      destinationHash,
      destinationMasked: params.destinationMasked,
      otpHash,
      attempts: 0,
      maxAttempts: Math.max(1, Math.min(10, params.maxAttempts ?? 5)),
      metadataJson: params.metadata ?? {},
      ipAddress: params.ipAddress ? params.ipAddress.slice(0, 80) : null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 260) : null,
      expiresAt,
    });
  });

  return { challengeId, expiresAt };
}

export async function invalidatePreviousChallengesForDestination(params: {
  purpose: OtpPurpose;
  channel: OtpChannel;
  destinationNormalized: string;
}): Promise<void> {
  const destinationHash = hashDestination(params.destinationNormalized);
  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx
      .update(otpChallenges)
      .set({ invalidatedAt: new Date() })
      .where(
        and(
          eq(otpChallenges.purpose, params.purpose),
          eq(otpChallenges.channel, params.channel),
          eq(otpChallenges.destinationHash, destinationHash),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      );
  });
}

export async function invalidateChallengeGroup(challengeGroupId: string): Promise<void> {
  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx
      .update(otpChallenges)
      .set({ invalidatedAt: new Date() })
      .where(
        and(
          eq(otpChallenges.challengeGroupId, challengeGroupId),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      );
  });
}

export async function checkResendCooldown(params: {
  purpose: OtpPurpose;
  channel: OtpChannel;
  destinationNormalized: string;
  cooldownSec: number;
}): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const destinationHash = hashDestination(params.destinationNormalized);
  const rows = await withRlsContext('system', 'system_auth', async (tx) => {
    return tx
      .select({ createdAt: otpChallenges.createdAt })
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.purpose, params.purpose),
          eq(otpChallenges.channel, params.channel),
          eq(otpChallenges.destinationHash, destinationHash)
        )
      )
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);
  });

  if (!rows[0]) return { allowed: true, retryAfterSec: 0 };
  const elapsedSec = Math.floor((Date.now() - rows[0].createdAt.getTime()) / 1000);
  if (elapsedSec < params.cooldownSec) {
    return { allowed: false, retryAfterSec: params.cooldownSec - elapsedSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function verifyAndConsumeOtpChallenge(params: {
  purpose: OtpPurpose;
  channel: OtpChannel;
  destinationNormalized: string;
  otpCode: string;
}): Promise<{
  ok: boolean;
  reason?: 'invalid' | 'expired' | 'locked';
  challengeId?: string;
  userUid?: string | null;
  metadata?: Record<string, unknown>;
}> {
  const cleanedCode = (params.otpCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanedCode)) {
    return { ok: false, reason: 'invalid' };
  }

  const destinationHash = hashDestination(params.destinationNormalized);
  const now = new Date();

  return withRlsContext('system', 'system_auth', async (tx) => {
    const latest = await tx
      .select()
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.purpose, params.purpose),
          eq(otpChallenges.channel, params.channel),
          eq(otpChallenges.destinationHash, destinationHash),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      )
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);

    const row = latest[0];
    if (!row) return { ok: false, reason: 'invalid' };
    if (row.expiresAt.getTime() <= now.getTime()) {
      return { ok: false, reason: 'expired' };
    }
    if (row.attempts >= row.maxAttempts) {
      return { ok: false, reason: 'locked' };
    }

    // Atomically increment attempts before verifying to stop parallel brute force
    const incremented = await tx
      .update(otpChallenges)
      .set({ attempts: sql`${otpChallenges.attempts} + 1` })
      .where(
        and(
          eq(otpChallenges.id, row.id),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt),
          gt(otpChallenges.expiresAt, now),
          lt(otpChallenges.attempts, row.maxAttempts)
        )
      )
      .returning({ id: otpChallenges.id });

    if (!incremented[0]) {
      return { ok: false, reason: 'locked' };
    }

    const expectedHash = hashOtpCode({
      challengeId: row.id,
      purpose: params.purpose,
      channel: params.channel,
      otpCode: cleanedCode,
    });

    if (!constantTimeCompare(expectedHash, row.otpHash)) {
      return { ok: false, reason: 'invalid' };
    }

    const consumed = await tx
      .update(otpChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(otpChallenges.id, row.id),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      )
      .returning({ id: otpChallenges.id });

    if (!consumed[0]) {
      return { ok: false, reason: 'invalid' };
    }

    return {
      ok: true,
      challengeId: row.id,
      userUid: row.userUid,
      metadata: row.metadataJson ?? {},
    };
  });
}

export async function getChallengeGroupRows(challengeGroupId: string) {
  return withRlsContext('system', 'system_auth', async (tx) => {
    return tx
      .select()
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.challengeGroupId, challengeGroupId),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      );
  });
}

/**
 * Verifies one or both OTP channels belonging to a single admin MFA challenge group.
 * All required channels must validate before ANY challenge in the group is consumed.
 */
export async function verifyAdminMfaChallengeGroup(params: {
  challengeGroupId: string;
  whatsappCode?: string;
  emailCode?: string;
  requireBoth: boolean;
}): Promise<{
  ok: boolean;
  reason?: 'invalid' | 'expired' | 'locked' | 'missing_channel';
  userUid?: string | null;
  metadata?: Record<string, unknown>;
  matchedChannels?: OtpChannel[];
}> {
  const now = new Date();
  return withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.challengeGroupId, params.challengeGroupId),
          eq(otpChallenges.purpose, 'admin_login'),
          isNull(otpChallenges.usedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      );

    if (rows.length === 0) {
      return { ok: false, reason: 'invalid' };
    }

    // Check expiry & attempts lock across group
    for (const row of rows) {
      if (row.expiresAt.getTime() <= now.getTime()) {
        return { ok: false, reason: 'expired' };
      }
      if (row.attempts >= row.maxAttempts) {
        return { ok: false, reason: 'locked' };
      }
    }

    // Atomically increment attempts across all active rows in this group
    const updatedIds: string[] = [];
    for (const row of rows) {
      const inc = await tx
        .update(otpChallenges)
        .set({ attempts: sql`${otpChallenges.attempts} + 1` })
        .where(
          and(
            eq(otpChallenges.id, row.id),
            isNull(otpChallenges.usedAt),
            isNull(otpChallenges.invalidatedAt),
            gt(otpChallenges.expiresAt, now),
            lt(otpChallenges.attempts, row.maxAttempts)
          )
        )
        .returning({ id: otpChallenges.id });
      if (!inc[0]) {
        return { ok: false, reason: 'locked' };
      }
      updatedIds.push(row.id);
    }

    const waRow = rows.find((r) => r.channel === 'whatsapp');
    const emailRow = rows.find((r) => r.channel === 'email');

    const cleanedWa = (params.whatsappCode || '').replace(/\s+/g, '');
    const cleanedEmail = (params.emailCode || '').replace(/\s+/g, '');

    const checkRow = (row: typeof rows[number], code: string): boolean => {
      if (!/^\d{6}$/.test(code)) return false;
      const expected = hashOtpCode({
        challengeId: row.id,
        purpose: 'admin_login',
        channel: row.channel as OtpChannel,
        otpCode: code,
      });
      return constantTimeCompare(expected, row.otpHash);
    };

    const waValid = waRow ? checkRow(waRow, cleanedWa) : false;
    const emailValid = emailRow ? checkRow(emailRow, cleanedEmail) : false;

    const matchedChannels: OtpChannel[] = [];
    if (waValid) matchedChannels.push('whatsapp');
    if (emailValid) matchedChannels.push('email');

    if (params.requireBoth && waRow && emailRow) {
      if (!waValid || !emailValid) {
        return { ok: false, reason: 'invalid' };
      }
    } else if (waRow && emailRow && !params.requireBoth) {
      if (!waValid && !emailValid) {
        return { ok: false, reason: 'invalid' };
      }
    } else if (waRow && !waValid) {
      return { ok: false, reason: 'invalid' };
    } else if (emailRow && !emailValid) {
      return { ok: false, reason: 'invalid' };
    }

    // Consume all rows in the group atomically so no leftover code can be replayed
    for (const rowId of updatedIds) {
      await tx
        .update(otpChallenges)
        .set({ usedAt: now })
        .where(
          and(
            eq(otpChallenges.id, rowId),
            isNull(otpChallenges.usedAt),
            isNull(otpChallenges.invalidatedAt)
          )
        );
    }

    return {
      ok: true,
      userUid: rows[0].userUid,
      metadata: rows[0].metadataJson ?? {},
      matchedChannels,
    };
  });
}

// =========================================================================
// ADMIN MFA SETTINGS (ENCRYPTED BACKUP DESTINATIONS + DUAL-CHANNEL TOGGLES)
// =========================================================================

const DEFAULT_MFA_SETTINGS: AdminMfaSettingsPublicDTO = {
  whatsappOtpEnabled: false,
  emailOtpEnabled: false,
  requireBothChannels: true,
  otpExpiryMinutes: 5,
  resendCooldownSec: 60,
  primaryWhatsappConfigured: false,
  primaryWhatsappMasked: null,
  backupWhatsappConfigured: false,
  backupWhatsappMasked: null,
  backupEmailConfigured: false,
  backupEmailMasked: null,
  loginAlertWhatsappEnabled: true,
  loginAlertEmailEnabled: true,
  updatedBy: null,
  updatedAt: null,
};

export async function getAdminMfaSettings(): Promise<AdminMfaSettingsPublicDTO> {
  try {
    const rows = await withRlsContext('system', 'system_auth', async (tx) => {
      return tx
        .select({
          id: adminMfaSettings.id,
          whatsappOtpEnabled: adminMfaSettings.whatsappOtpEnabled,
          emailOtpEnabled: adminMfaSettings.emailOtpEnabled,
          requireBothChannels: adminMfaSettings.requireBothChannels,
          otpExpiryMinutes: adminMfaSettings.otpExpiryMinutes,
          resendCooldownSec: adminMfaSettings.resendCooldownSec,
          primaryWhatsappEncrypted: adminMfaSettings.primaryWhatsappEncrypted,
          primaryWhatsappMasked: adminMfaSettings.primaryWhatsappMasked,
          backupWhatsappEncrypted: adminMfaSettings.backupWhatsappEncrypted,
          backupWhatsappMasked: adminMfaSettings.backupWhatsappMasked,
          backupEmailEncrypted: adminMfaSettings.backupEmailEncrypted,
          backupEmailMasked: adminMfaSettings.backupEmailMasked,
          loginAlertWhatsappEnabled: adminMfaSettings.loginAlertWhatsappEnabled,
          loginAlertEmailEnabled: adminMfaSettings.loginAlertEmailEnabled,
          updatedBy: adminMfaSettings.updatedBy,
          updatedAt: adminMfaSettings.updatedAt,
        })
        .from(adminMfaSettings)
        .where(eq(adminMfaSettings.id, 'default'))
        .limit(1);
    });
    const row = rows[0];
    if (!row) return { ...DEFAULT_MFA_SETTINGS };

    return {
      whatsappOtpEnabled: Boolean(row.whatsappOtpEnabled),
      emailOtpEnabled: Boolean(row.emailOtpEnabled),
      requireBothChannels: Boolean(row.requireBothChannels),
      otpExpiryMinutes: Math.max(1, Math.min(30, row.otpExpiryMinutes || 5)),
      resendCooldownSec: Math.max(20, Math.min(300, row.resendCooldownSec || 60)),
      primaryWhatsappConfigured: Boolean(row.primaryWhatsappEncrypted),
      primaryWhatsappMasked: row.primaryWhatsappMasked ?? null,
      backupWhatsappConfigured: Boolean(row.backupWhatsappEncrypted),
      backupWhatsappMasked: row.backupWhatsappMasked ?? null,
      backupEmailConfigured: Boolean(row.backupEmailEncrypted),
      backupEmailMasked: row.backupEmailMasked ?? null,
      loginAlertWhatsappEnabled: Boolean(row.loginAlertWhatsappEnabled),
      loginAlertEmailEnabled: Boolean(row.loginAlertEmailEnabled),
      updatedBy: row.updatedBy ?? null,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    };
  } catch {
    return { ...DEFAULT_MFA_SETTINGS };
  }
}

export async function getAdminMfaDestinationsDecrypted(): Promise<AdminMfaDestinations> {
  try {
    const rows = await withRlsContext('system', 'system_auth', async (tx) => {
      return tx
        .select({
          primaryWhatsappEncrypted: adminMfaSettings.primaryWhatsappEncrypted,
          backupWhatsappEncrypted: adminMfaSettings.backupWhatsappEncrypted,
          backupEmailEncrypted: adminMfaSettings.backupEmailEncrypted,
        })
        .from(adminMfaSettings)
        .where(eq(adminMfaSettings.id, 'default'))
        .limit(1);
    });
    const row = rows[0];
    if (!row) {
      return { primaryWhatsapp: null, backupWhatsapp: null, backupEmail: null };
    }
    return {
      primaryWhatsapp: row.primaryWhatsappEncrypted
        ? decryptSecret(row.primaryWhatsappEncrypted)
        : null,
      backupWhatsapp: row.backupWhatsappEncrypted
        ? decryptSecret(row.backupWhatsappEncrypted)
        : null,
      backupEmail: row.backupEmailEncrypted ? decryptSecret(row.backupEmailEncrypted) : null,
    };
  } catch {
    return { primaryWhatsapp: null, backupWhatsapp: null, backupEmail: null };
  }
}

export async function updateAdminMfaSettings(params: {
  actorUid: string;
  whatsappOtpEnabled?: boolean;
  emailOtpEnabled?: boolean;
  requireBothChannels?: boolean;
  otpExpiryMinutes?: number;
  resendCooldownSec?: number;
  primaryWhatsapp?: string | null;
  backupWhatsapp?: string | null;
  backupEmail?: string | null;
  loginAlertWhatsappEnabled?: boolean;
  loginAlertEmailEnabled?: boolean;
}): Promise<AdminMfaSettingsPublicDTO> {
  await withRlsContext(params.actorUid, 'super_admin', async (tx) => {
    const existingRows = await tx
      .select({
        id: adminMfaSettings.id,
        whatsappOtpEnabled: adminMfaSettings.whatsappOtpEnabled,
        emailOtpEnabled: adminMfaSettings.emailOtpEnabled,
        requireBothChannels: adminMfaSettings.requireBothChannels,
        otpExpiryMinutes: adminMfaSettings.otpExpiryMinutes,
        resendCooldownSec: adminMfaSettings.resendCooldownSec,
        primaryWhatsappEncrypted: adminMfaSettings.primaryWhatsappEncrypted,
        primaryWhatsappMasked: adminMfaSettings.primaryWhatsappMasked,
        backupWhatsappEncrypted: adminMfaSettings.backupWhatsappEncrypted,
        backupWhatsappMasked: adminMfaSettings.backupWhatsappMasked,
        backupEmailEncrypted: adminMfaSettings.backupEmailEncrypted,
        backupEmailMasked: adminMfaSettings.backupEmailMasked,
        loginAlertWhatsappEnabled: adminMfaSettings.loginAlertWhatsappEnabled,
        loginAlertEmailEnabled: adminMfaSettings.loginAlertEmailEnabled,
      })
      .from(adminMfaSettings)
      .where(eq(adminMfaSettings.id, 'default'))
      .limit(1);
    const existing = existingRows[0];

    let primaryWaEnc = existing?.primaryWhatsappEncrypted ?? null;
    let primaryWaMasked = existing?.primaryWhatsappMasked ?? null;
    if (params.primaryWhatsapp !== undefined) {
      if (params.primaryWhatsapp === null || params.primaryWhatsapp.trim() === '') {
        primaryWaEnc = null;
        primaryWaMasked = null;
      } else {
        const norm = normalizePhoneNumber(params.primaryWhatsapp);
        if (!norm) {
          throw new Error('Primary WhatsApp number is invalid. Use e.g. 0750012345 or 255750012345.');
        }
        primaryWaEnc = encryptSecret(norm);
        primaryWaMasked = maskPhoneNumber(norm);
      }
    }

    let backupWaEnc = existing?.backupWhatsappEncrypted ?? null;
    let backupWaMasked = existing?.backupWhatsappMasked ?? null;
    if (params.backupWhatsapp !== undefined) {
      if (params.backupWhatsapp === null || params.backupWhatsapp.trim() === '') {
        backupWaEnc = null;
        backupWaMasked = null;
      } else {
        const norm = normalizePhoneNumber(params.backupWhatsapp);
        if (!norm) {
          throw new Error('Backup WhatsApp number is invalid. Use e.g. 0750012345 or 255750012345.');
        }
        backupWaEnc = encryptSecret(norm);
        backupWaMasked = maskPhoneNumber(norm);
      }
    }

    let backupEmailEnc = existing?.backupEmailEncrypted ?? null;
    let backupEmailMasked = existing?.backupEmailMasked ?? null;
    if (params.backupEmail !== undefined) {
      if (params.backupEmail === null || params.backupEmail.trim() === '') {
        backupEmailEnc = null;
        backupEmailMasked = null;
      } else {
        const cleaned = params.backupEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
          throw new Error('Backup email address is invalid.');
        }
        backupEmailEnc = encryptSecret(cleaned);
        backupEmailMasked = maskEmailAddress(cleaned);
      }
    }

    const nextValues = {
      id: 'default',
      whatsappOtpEnabled:
        params.whatsappOtpEnabled ?? existing?.whatsappOtpEnabled ?? false,
      emailOtpEnabled: params.emailOtpEnabled ?? existing?.emailOtpEnabled ?? false,
      requireBothChannels:
        params.requireBothChannels ?? existing?.requireBothChannels ?? true,
      otpExpiryMinutes: Math.max(
        1,
        Math.min(30, Math.round(params.otpExpiryMinutes ?? existing?.otpExpiryMinutes ?? 5))
      ),
      resendCooldownSec: Math.max(
        20,
        Math.min(300, Math.round(params.resendCooldownSec ?? existing?.resendCooldownSec ?? 60))
      ),
      primaryWhatsappEncrypted: primaryWaEnc,
      primaryWhatsappMasked: primaryWaMasked,
      backupWhatsappEncrypted: backupWaEnc,
      backupWhatsappMasked: backupWaMasked,
      backupEmailEncrypted: backupEmailEnc,
      backupEmailMasked: backupEmailMasked,
      loginAlertWhatsappEnabled:
        params.loginAlertWhatsappEnabled ?? existing?.loginAlertWhatsappEnabled ?? true,
      loginAlertEmailEnabled:
        params.loginAlertEmailEnabled ?? existing?.loginAlertEmailEnabled ?? true,
      updatedBy: params.actorUid,
      updatedAt: new Date(),
    };

    if (existing) {
      await tx
        .update(adminMfaSettings)
        .set(nextValues)
        .where(eq(adminMfaSettings.id, 'default'));
    } else {
      await tx.insert(adminMfaSettings).values(nextValues);
    }
  });

  return getAdminMfaSettings();
}
