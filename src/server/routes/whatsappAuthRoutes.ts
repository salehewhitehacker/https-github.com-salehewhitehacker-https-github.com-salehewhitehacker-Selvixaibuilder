import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { eq } from 'drizzle-orm';
import {
  isDatabaseUnavailableError,
  logDatabaseUnavailableOnce,
  withRlsContext,
} from '../../db/index.ts';
import { userAuthAccounts, userRoles, users } from '../../db/schema.ts';
import { extractClientIp, syncUserWithDefaultRole } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { recordSecurityEvent } from '../services/admin/enterpriseTelemetryService.ts';
import { ensureWelcomeNotificationForUser } from '../services/admin/notificationService.ts';
import {
  notifySuperAdminSuspiciousLogin,
  notifySuperAdminUserLogin,
} from '../services/admin/securityAlertEmailService.ts';
import { issuePublicSessionToken } from '../services/publicSessionService.ts';
import {
  isAnyNextSmsOtpConfigured,
  maskPhoneNumber,
  normalizePhoneNumber,
  sendNextSmsOtp,
  sendNextSmsSecurityAlert,
} from '../services/nextsmsService.ts';
import {
  checkResendCooldown,
  createOtpChallenge,
  generateChallengeGroupId,
  generateNumericOtp,
  invalidatePreviousChallengesForDestination,
  verifyAndConsumeOtpChallenge,
} from '../services/otpService.ts';

export const whatsappAuthRouter = Router();

const OTP_EXPIRY_MINUTES = 5;
const RESEND_COOLDOWN_SEC = 60;

const waReqIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 8,
  message: 'Maombi mengi mno ya WhatsApp OTP kutoka mtandao wako. Subiri dakika 15.',
});

const waReqPhoneLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 3,
  keyGenerator: (req) => {
    const phone = typeof req.body?.phone === 'string' ? normalizePhoneNumber(req.body.phone) : null;
    return `wa-otp-req:${phone || 'invalid'}`;
  },
  message: 'OTP tayari imetumwa kwa namba hii hivi karibuni. Tafadhali subiri.',
});

const waVerifyIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 12,
  message: 'Majaribio mengi mno ya kuthibitisha OTP. Subiri dakika 15.',
});

const waVerifyPhoneLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 6,
  keyGenerator: (req) => {
    const phone = typeof req.body?.phone === 'string' ? normalizePhoneNumber(req.body.phone) : null;
    return `wa-otp-ver:${phone || 'invalid'}`;
  },
  message: 'Majaribio mengi mno kwa namba hii. Subiri dakika 15.',
});

function setPublicSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '')
      .toLowerCase()
      .includes('https') ||
    (process.env.APP_URL || '').startsWith('https://');
  res.cookie('svx_pub_sess', token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function buildSyntheticWhatsAppEmail(normalizedPhone: string): string {
  const hash = crypto.createHash('sha256').update(`wa:${normalizedPhone}`).digest('hex').slice(0, 14);
  return `wa_${hash}@phone.selvix.local`;
}

/**
 * POST /api/auth/whatsapp/register/request-otp
 * Starts a WhatsApp OTP registration challenge. Role is strictly enforced as 'user' on verify.
 */
whatsappAuthRouter.post(
  '/register/request-otp',
  waReqIpLimiter,
  waReqPhoneLimiter,
  async (req: Request, res: Response) => {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawPhone = typeof body.phone === 'string' ? body.phone : '';
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const emailRaw =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';

    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Weka namba sahihi ya WhatsApp (mfano: 0750012345).' });
      return;
    }

    const maskedPhone = maskPhoneNumber(normalizedPhone);

    if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      res.status(400).json({ error: 'Anwani ya barua pepe si sahihi.' });
      return;
    }

    try {
      const cooldown = await checkResendCooldown({
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        cooldownSec: RESEND_COOLDOWN_SEC,
      });
      if (!cooldown.allowed) {
        res.status(429).json({
          error: `Subiri sekunde ${cooldown.retryAfterSec} kabla ya kuomba OTP nyingine.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
        return;
      }

      if (!(await isAnyNextSmsOtpConfigured())) {
        res.status(503).json({
          error: 'Huduma ya SMS / WhatsApp OTP haijakamilishwa kwenye server kwa sasa. Tumia Email au Google.',
        });
        return;
      }

      await invalidatePreviousChallengesForDestination({
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
      });

      const otpCode = generateNumericOtp(6);
      const groupId = generateChallengeGroupId();
      const { challengeId } = await createOtpChallenge({
        challengeGroupId: groupId,
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        destinationMasked: maskedPhone,
        otpCode,
        expiryMinutes: OTP_EXPIRY_MINUTES,
        metadata: {
          fullName: fullName || 'Selvix Builder',
          email: emailRaw || null,
        },
        ipAddress,
        userAgent,
      });

      // Avoid account enumeration: always return the same neutral message shape
      const existingAccount = await withRlsContext('system', 'system_auth', async (tx) => {
        const rows = await tx
          .select({ uid: userAuthAccounts.uid })
          .from(userAuthAccounts)
          .where(eq(userAuthAccounts.phoneNormalized, normalizedPhone))
          .limit(1);
        return rows[0] ?? null;
      });

      if (!existingAccount) {
        const sendRes = await sendNextSmsOtp({
          toPhone: normalizedPhone,
          otpCode,
          purpose: 'user_register',
          challengeId,
        });
        if (!sendRes.ok) {
          console.warn('[Phone Register OTP Dispatch Failed]', {
            maskedPhone,
            errorCode: sendRes.errorCode,
            errorSummary: sendRes.errorSummary,
          });
        }
      }

      await recordSecurityEvent({
        eventType: 'signup',
        severity: 'low',
        ipAddress,
        userAgent,
        details: { channel: 'whatsapp_otp_requested', maskedPhone },
      });

      res.status(200).json({
        ok: true,
        maskedPhone,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendCooldownSeconds: RESEND_COOLDOWN_SEC,
        message: `Kama namba ${maskedPhone} inastahili kusajiliwa, tumetuma code ya tarakimu 6 kwa SMS / WhatsApp.`,
      });
    } catch (err) {
      if (isDatabaseUnavailableError(err)) {
        logDatabaseUnavailableOnce('WhatsApp Register Request OTP', err);
        res.status(503).json({ error: 'Database temporarily unavailable.' });
        return;
      }
      console.error('[WhatsApp Register OTP Request Error]', err);
      res.status(500).json({ error: 'Imeshindikana kutuma OTP kwa sasa.' });
    }
  }
);

/**
 * POST /api/auth/whatsapp/register/verify-otp
 * Verifies WhatsApp registration OTP atomically, creates user strictly with role 'user',
 * and issues a signed public session cookie + Bearer token.
 */
whatsappAuthRouter.post(
  '/register/verify-otp',
  waVerifyIpLimiter,
  waVerifyPhoneLimiter,
  async (req: Request, res: Response) => {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawPhone = typeof body.phone === 'string' ? body.phone : '';
    const otpCode = typeof body.otp === 'string' ? body.otp : '';

    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Weka namba sahihi ya WhatsApp.' });
      return;
    }

    const maskedPhone = maskPhoneNumber(normalizedPhone);

    try {
      const verification = await verifyAndConsumeOtpChallenge({
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        otpCode,
      });

      if (!verification.ok) {
        await recordSecurityEvent({
          eventType: 'login_failed',
          severity: verification.reason === 'locked' ? 'high' : 'medium',
          ipAddress,
          userAgent,
          details: { channel: 'whatsapp_register_otp', maskedPhone, reason: verification.reason },
        });
        const errorMsg =
          verification.reason === 'expired'
            ? 'Code ya OTP imeisha muda wake. Omba nyingine.'
            : verification.reason === 'locked'
              ? 'Majaribio mengi yamekosewa. Omba OTP mpya.'
              : 'Code ya OTP si sahihi.';
        res.status(400).json({ error: errorMsg });
        return;
      }

      const existing = await withRlsContext('system', 'system_auth', async (tx) => {
        const rows = await tx
          .select()
          .from(userAuthAccounts)
          .where(eq(userAuthAccounts.phoneNormalized, normalizedPhone))
          .limit(1);
        return rows[0] ?? null;
      });

      if (existing) {
        res.status(409).json({
          error: 'Namba hii tayari ina akaunti. Tafadhali chagua Ingia (Sign In).',
        });
        return;
      }

      const metaFullName =
        typeof verification.metadata?.fullName === 'string' && verification.metadata.fullName.trim()
          ? verification.metadata.fullName.trim().slice(0, 100)
          : 'Selvix Builder';
      const metaEmail =
        typeof verification.metadata?.email === 'string' && verification.metadata.email.trim()
          ? verification.metadata.email.trim().toLowerCase()
          : buildSyntheticWhatsAppEmail(normalizedPhone);

      const newUid = `wa-${crypto.randomBytes(12).toString('hex')}`;
      const synced = await syncUserWithDefaultRole({
        uid: newUid,
        email: metaEmail,
        fullName: metaFullName,
        workspaceName: `${metaFullName.split(' ')[0] || 'Selvix'}'s Workspace`,
        allowOwnerBootstrap: false,
      });

      await withRlsContext(synced.uid, 'system_auth', async (tx) => {
        await tx
          .insert(userAuthAccounts)
          .values({
            uid: synced.uid,
            email: metaEmail,
            passwordHash: null,
            authProvidersJson: ['whatsapp'],
            emailVerified: false,
            phoneNormalized: normalizedPhone,
            phoneMasked: maskedPhone,
            phoneVerified: true,
            whatsappOtpEnabled: true,
          })
          .onConflictDoUpdate({
            target: userAuthAccounts.uid,
            set: {
              phoneNormalized: normalizedPhone,
              phoneMasked: maskedPhone,
              phoneVerified: true,
              whatsappOtpEnabled: true,
              updatedAt: new Date(),
            },
          });
      });

      await ensureWelcomeNotificationForUser({
        uid: synced.uid,
        fullName: metaFullName,
      }).catch(() => undefined);

      const userRow = await withRlsContext(synced.uid, 'system_auth', async (tx) => {
        const rows = await tx.select().from(users).where(eq(users.uid, synced.uid)).limit(1);
        return rows[0] ?? null;
      });

      const sessionToken = issuePublicSessionToken({
        uid: synced.uid,
        email: metaEmail,
        role: 'user',
        provider: 'email',
      });
      setPublicSessionCookie(req, res, sessionToken);

      await recordSecurityEvent({
        userUid: synced.uid,
        email: metaEmail,
        eventType: 'signup',
        severity: 'low',
        ipAddress,
        userAgent,
        details: { channel: 'whatsapp_otp_verified', maskedPhone },
      });
      void notifySuperAdminUserLogin({
        uid: synced.uid,
        fullName: userRow?.fullName || metaFullName,
        email: metaEmail,
        role: 'user',
        authMethod: 'WhatsApp OTP Registration',
        ipAddress,
        userAgent,
      }).catch(() => undefined);

      res.status(201).json({
        ok: true,
        token: sessionToken,
        user: {
          uid: synced.uid,
          email: metaEmail,
          fullName: userRow?.fullName || metaFullName,
          workspaceName: userRow?.workspaceName || 'Selvix Workspace',
          region: userRow?.region || 'East Africa',
          planTier: userRow?.planTier || 'Free',
          creditsBalance: userRow?.creditsBalance ?? 5,
          role: 'user',
          phoneMasked: maskedPhone,
          phoneVerified: true,
        },
      });
    } catch (err) {
      if (isDatabaseUnavailableError(err)) {
        logDatabaseUnavailableOnce('WhatsApp Register Verify OTP', err);
        res.status(503).json({ error: 'Database temporarily unavailable.' });
        return;
      }
      console.error('[WhatsApp Register OTP Verify Error]', err);
      res.status(500).json({ error: 'Imeshindikana kuthibitisha OTP kwa sasa.' });
    }
  }
);

/**
 * POST /api/auth/whatsapp/login/request-otp
 * Sends a WhatsApp login OTP using uniform enumeration-safe responses.
 */
whatsappAuthRouter.post(
  '/login/request-otp',
  waReqIpLimiter,
  waReqPhoneLimiter,
  async (req: Request, res: Response) => {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
    const normalizedPhone = normalizePhoneNumber(rawPhone);

    if (!normalizedPhone) {
      res.status(400).json({ error: 'Weka namba sahihi ya WhatsApp (mfano: 0750012345).' });
      return;
    }

    const maskedPhone = maskPhoneNumber(normalizedPhone);

    try {
      const cooldown = await checkResendCooldown({
        purpose: 'user_login',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        cooldownSec: RESEND_COOLDOWN_SEC,
      });
      if (!cooldown.allowed) {
        res.status(429).json({
          error: `Subiri sekunde ${cooldown.retryAfterSec} kabla ya kuomba OTP nyingine.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
        return;
      }

      if (!(await isAnyNextSmsOtpConfigured())) {
        res.status(503).json({
          error: 'Huduma ya SMS / WhatsApp OTP haijakamilishwa kwenye server kwa sasa. Tumia Email au Google.',
        });
        return;
      }

      await invalidatePreviousChallengesForDestination({
        purpose: 'user_login',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
      });

      const accountRow = await withRlsContext('system', 'system_auth', async (tx) => {
        const rows = await tx
          .select()
          .from(userAuthAccounts)
          .where(eq(userAuthAccounts.phoneNormalized, normalizedPhone))
          .limit(1);
        return rows[0] ?? null;
      });

      // Only send real WhatsApp message if account exists and is not suspended
      if (accountRow) {
        const otpCode = generateNumericOtp(6);
        const groupId = generateChallengeGroupId();
        const { challengeId } = await createOtpChallenge({
          challengeGroupId: groupId,
          userUid: accountRow.uid,
          purpose: 'user_login',
          channel: 'whatsapp',
          destinationNormalized: normalizedPhone,
          destinationMasked: maskedPhone,
          otpCode,
          expiryMinutes: OTP_EXPIRY_MINUTES,
          ipAddress,
          userAgent,
        });

        const sendRes = await sendNextSmsOtp({
          toPhone: normalizedPhone,
          otpCode,
          purpose: 'user_login',
          challengeId,
        });
        if (!sendRes.ok) {
          console.warn('[Phone Login OTP Dispatch Failed]', {
            maskedPhone,
            errorCode: sendRes.errorCode,
            errorSummary: sendRes.errorSummary,
          });
        }
      } else {
        // Still record a dummy challenge timestamp to equalize cooldown/timing
        await createOtpChallenge({
          challengeGroupId: generateChallengeGroupId(),
          purpose: 'user_login',
          channel: 'whatsapp',
          destinationNormalized: normalizedPhone,
          destinationMasked: maskedPhone,
          otpCode: generateNumericOtp(6),
          expiryMinutes: 1,
          ipAddress,
          userAgent,
        });
      }

      // Uniform enumeration-safe response regardless of whether account exists
      res.status(200).json({
        ok: true,
        maskedPhone,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendCooldownSeconds: RESEND_COOLDOWN_SEC,
        message: `Kama namba ${maskedPhone} imesajiliwa, tumetuma code ya tarakimu 6 kwa SMS / WhatsApp.`,
      });
    } catch (err) {
      if (isDatabaseUnavailableError(err)) {
        logDatabaseUnavailableOnce('WhatsApp Login Request OTP', err);
        res.status(503).json({ error: 'Database temporarily unavailable.' });
        return;
      }
      console.error('[WhatsApp Login OTP Request Error]', err);
      res.status(500).json({ error: 'Imeshindikana kutuma OTP kwa sasa.' });
    }
  }
);

/**
 * POST /api/auth/whatsapp/login/verify-otp
 * Verifies WhatsApp login OTP atomically and issues a user session token + cookie.
 */
whatsappAuthRouter.post(
  '/login/verify-otp',
  waVerifyIpLimiter,
  waVerifyPhoneLimiter,
  async (req: Request, res: Response) => {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
    const otpCode = typeof req.body?.otp === 'string' ? req.body.otp : '';

    const normalizedPhone = normalizePhoneNumber(rawPhone);
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Weka namba sahihi ya WhatsApp.' });
      return;
    }

    const maskedPhone = maskPhoneNumber(normalizedPhone);

    try {
      const verification = await verifyAndConsumeOtpChallenge({
        purpose: 'user_login',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        otpCode,
      });

      if (!verification.ok || !verification.userUid) {
        await recordSecurityEvent({
          eventType: 'login_failed',
          severity: verification.reason === 'locked' ? 'high' : 'medium',
          ipAddress,
          userAgent,
          details: { channel: 'whatsapp_login_otp', maskedPhone, reason: verification.reason },
        });
        const errorMsg =
          verification.reason === 'expired'
            ? 'Code ya OTP imeisha muda wake. Omba nyingine.'
            : verification.reason === 'locked'
              ? 'Majaribio mengi yamekosewa. Omba OTP mpya.'
              : 'Code ya OTP si sahihi.';
        res.status(401).json({ error: errorMsg });
        return;
      }

      const accountLookup = await withRlsContext(verification.userUid, 'system_auth', async (tx) => {
        const userRows = await tx
          .select()
          .from(users)
          .where(eq(users.uid, verification.userUid!))
          .limit(1);
        const userRow = userRows[0] ?? null;
        if (!userRow) return null;

        const roleRows = await tx
          .select({ role: userRoles.role })
          .from(userRoles)
          .where(eq(userRoles.userId, userRow.id))
          .limit(1);
        return {
          userRow,
          role: roleRows[0]?.role || 'user',
        };
      });

      if (!accountLookup || accountLookup.userRow.status === 'suspended') {
        res.status(403).json({ error: 'Akaunti haipatikani au imesimamishwa.' });
        return;
      }

      // Admin accounts MUST authenticate through the protected admin login + dual-channel MFA
      if (
        accountLookup.role === 'super_admin' ||
        accountLookup.role === 'admin' ||
        accountLookup.role === 'support'
      ) {
        await recordSecurityEvent({
          userUid: accountLookup.userRow.uid,
          email: accountLookup.userRow.email,
          eventType: 'login_failed',
          severity: 'high',
          ipAddress,
          userAgent,
          details: { channel: 'whatsapp_login_blocked_admin_role', maskedPhone },
        });
        void notifySuperAdminSuspiciousLogin({
          email: accountLookup.userRow.email,
          reason: 'Blocked attempt to log in to a privileged account via public WhatsApp OTP.',
          authMethod: 'WhatsApp OTP (Public)',
          ipAddress,
          userAgent,
          severity: 'high',
        }).catch(() => undefined);
        res.status(403).json({
          error: 'Akaunti hii haiwezi kuingia kupitia ukurasa wa umma.',
        });
        return;
      }

      const userRow = accountLookup.userRow;
      const sessionToken = issuePublicSessionToken({
        uid: userRow.uid,
        email: userRow.email,
        role: accountLookup.role,
        provider: 'email',
      });
      setPublicSessionCookie(req, res, sessionToken);

      await recordSecurityEvent({
        userUid: userRow.uid,
        email: userRow.email,
        eventType: 'login_success',
        severity: 'low',
        ipAddress,
        userAgent,
        details: { channel: 'whatsapp_otp', maskedPhone },
      });
      void notifySuperAdminUserLogin({
        uid: userRow.uid,
        fullName: userRow.fullName,
        email: userRow.email,
        role: accountLookup.role,
        authMethod: 'WhatsApp OTP',
        ipAddress,
        userAgent,
      }).catch(() => undefined);

      // Best-effort login alert via active NextSMS channel (SMS or WhatsApp)
      void sendNextSmsSecurityAlert({
        toPhone: normalizedPhone,
        purpose: 'user_login_alert',
        messageText: `Selvix AI Builder: Akaunti yako imeingia kwa mafanikio (${maskedPhone}). IP: ${ipAddress}. Kama si wewe, wasiliana na support mara moja.`,
      }).catch(() => undefined);

      res.status(200).json({
        ok: true,
        token: sessionToken,
        user: {
          uid: userRow.uid,
          email: userRow.email,
          fullName: userRow.fullName,
          workspaceName: userRow.workspaceName,
          region: userRow.region,
          planTier: userRow.planTier,
          creditsBalance: userRow.creditsBalance,
          role: accountLookup.role,
          phoneMasked: maskedPhone,
          phoneVerified: true,
        },
      });
    } catch (err) {
      if (isDatabaseUnavailableError(err)) {
        logDatabaseUnavailableOnce('WhatsApp Login Verify OTP', err);
        res.status(503).json({ error: 'Database temporarily unavailable.' });
        return;
      }
      console.error('[WhatsApp Login OTP Verify Error]', err);
      res.status(500).json({ error: 'Imeshindikana kuthibitisha OTP kwa sasa.' });
    }
  }
);
