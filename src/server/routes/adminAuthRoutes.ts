import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { adminAuth } from '../../lib/firebase-admin.ts';
import {
  isDatabaseUnavailableError,
  logDatabaseUnavailableOnce,
  withRlsContext,
} from '../../db/index.ts';
import {
  adminCredentials,
  passwordResetOtps,
  platformIntegrations,
  userAuthAccounts,
  userProjects,
  userRoles,
  users,
} from '../../db/schema.ts';
import {
  sendAdminMfaOtpEmail,
  sendPasswordChangedEmail,
  sendPasswordResetOtpEmail,
  sendSignupVerificationOtpEmail,
  sendWelcomeEmail,
} from '../services/emailService.ts';
import {
  getSuperAdminAlertRecipients,
  invalidateSuperAdminRecipientCache,
  maskEmailForLog,
  notifySuperAdminSecuritySettingChanged,
  notifySuperAdminSuspiciousLogin,
  notifySuperAdminUserLogin,
} from '../services/admin/securityAlertEmailService.ts';
import {
  addUnsubscribedEmail,
  verifyUnsubscribeToken,
} from '../services/admin/emailPlatformConfigService.ts';
import { ensureWelcomeNotificationForUser } from '../services/admin/notificationService.ts';
import { parseUserAgent, recordSecurityEvent } from '../services/admin/enterpriseTelemetryService.ts';
import {
  fetchNextSmsBalance,
  fetchNextSmsDashboardSnapshot,
  getNextSmsConfigStatus,
  listRecentOtpDeliveryLogs,
  maskEmailAddress,
  maskPhoneNumber,
  normalizePhoneNumber,
  recordOtpDeliveryLog,
  saveNextSmsCredentials,
  sendNextSmsOtp,
  sendNextSmsSecurityAlert,
  sendSmsOtpMessage,
  sendWhatsAppAuthTemplate,
} from '../services/nextsmsService.ts';
import {
  checkResendCooldown,
  createOtpChallenge,
  generateChallengeGroupId,
  generateDistinctOtpPair,
  generateNumericOtp,
  getAdminMfaDestinationsDecrypted,
  getAdminMfaSettings,
  getChallengeGroupRows,
  invalidateChallengeGroup,
  invalidatePreviousChallengesForDestination,
  updateAdminMfaSettings,
  verifyAdminMfaChallengeGroup,
  verifyAndConsumeOtpChallenge,
} from '../services/otpService.ts';
import {
  issueGitHubStateToken,
  issueGoogleStateToken,
  issuePublicSessionToken,
  resolveAuthenticatedPublicUser,
  verifyGitHubStateToken,
  verifyGoogleStateToken,
} from '../services/publicSessionService.ts';
import {
  isLikelyValidGitHubClientId,
  normalizeGoogleClientIdValue,
  parseStoredOAuthPair,
} from '../services/admin/oauthConfigHelper.ts';
import {
  AdminRequest,
  DEFAULT_OWNER_EMAIL,
  checkLoginRateLimit,
  extractClientIp,
  isUserAdminRole,
  issueAdminSession,
  recordLoginFailure,
  requireAdminAuth,
  requireAdminRole,
  resetLoginFailures,
  revokeAdminSession,
  syncUserWithDefaultRole,
} from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { recordAuditLog } from '../services/admin/auditService.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';

const registerIpLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: 'Akaunti nyingi zimeundwa kutoka mtandao wako. Tafadhali jaribu tena baada ya saa 1.',
});

const registerDailyLimiter = createRateLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  maxRequests: 10,
  message: 'Umefika kikomo cha usajili kwa leo. Tafadhali jaribu tena kesho.',
});

const loginIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  message: 'Majaribio mengi mno ya kuingia kutoka mtandao wako. Subiri dakika 15.',
});

const otpRequestIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message: 'Maombi mengi mno ya OTP kutoka mtandao wako. Subiri dakika 15.',
});

const otpRequestEmailLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 3,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `otp-req-email:${email || 'unknown'}`;
  },
  message: 'Kama barua pepe hii imesajiliwa, tayari OTP imetumwa hivi karibuni. Subiri dakika 15.',
});

const otpVerifyIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Majaribio mengi mno ya kuthibitisha OTP. Subiri dakika 15.',
});

const otpVerifyEmailLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 6,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `otp-ver-email:${email || 'unknown'}`;
  },
  message: 'Majaribio mengi mno ya OTP kwa akaunti hii. Omba OTP mpya baada ya dakika 15.',
});
import {
  deleteOwnedUserProject,
  getWatermarkEntitlements,
  listOwnedUserProjects,
  syncUserProjectsMetadata,
  type SyncUserProjectInput,
} from '../services/admin/platformCatalogService.ts';
import {
  buildOtpAuthUri,
  constantTimeCompare,
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  hashPassword,
  hashSessionToken,
  verifyPassword,
  verifyTotpCode,
} from '../services/admin/cryptoSecurity.ts';

export const publicAuthRouter = Router();
export const adminAuthRouter = Router();

function formatPublicUserDto(
  userRow: typeof users.$inferSelect | null | undefined,
  fallback: { uid: string; email: string; fullName: string; role: string },
  authRow?: typeof userAuthAccounts.$inferSelect | null
) {
  return {
    uid: fallback.uid,
    email: userRow?.email ?? fallback.email,
    fullName: userRow?.fullName ?? fallback.fullName,
    workspaceName: userRow?.workspaceName ?? `${(fallback.fullName || 'Selvix').split(' ')[0]} Builder`,
    region: userRow?.region ?? 'Africa / Global',
    planTier: userRow?.planTier ?? 'Free',
    monthlyCreditsLimit: userRow?.monthlyCreditsLimit ?? 30,
    topUpCredits: userRow?.topUpCredits ?? 0,
    creditsBalance: userRow?.creditsBalance ?? userRow?.monthlyCreditsLimit ?? 30,
    templatesEnabled: Boolean(userRow?.templatesEnabled),
    role: fallback.role,
    avatarUrl: authRow?.avatarUrl ?? null,
    authProviders: Array.isArray(authRow?.authProvidersJson) ? authRow.authProvidersJson : [],
    hasPassword: Boolean(authRow?.passwordHash),
    emailVerified: Boolean(authRow?.emailVerified),
    githubUsername: authRow?.githubUsername ?? null,
    status: userRow?.status ?? 'active',
    createdAt: userRow?.createdAt ? new Date(userRow.createdAt).toISOString() : new Date().toISOString(),
  };
}

const ALLOWED_AVATAR_PRESETS = new Set([
  'orbit',
  'ember',
  'cobalt',
  'emerald',
  'violet',
  'gold',
  'coral',
  'indigo',
]);

function hasImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function validateAvatarInput(
  raw: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Invalid avatar format.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.startsWith('preset:')) {
    const presetId = trimmed.slice('preset:'.length).trim().toLowerCase();
    if (!ALLOWED_AVATAR_PRESETS.has(presetId)) {
      return { ok: false, error: 'Selected avatar preset is invalid.' };
    }
    return { ok: true, value: `preset:${presetId}` };
  }
  if (trimmed.startsWith('https://')) {
    if (trimmed.length > 500) {
      return { ok: false, error: 'Avatar URL is too long.' };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        return { ok: false, error: 'Avatar URL must use HTTPS.' };
      }
      return { ok: true, value: parsed.toString() };
    } catch {
      return { ok: false, error: 'Invalid avatar HTTPS URL.' };
    }
  }
  const dataMatch = trimmed.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!dataMatch) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a PNG, JPG, or WebP image.',
    };
  }
  const mimeType = dataMatch[1].toLowerCase();
  const buf = Buffer.from(dataMatch[2], 'base64');
  if (buf.length === 0 || buf.length > 512 * 1024) {
    return {
      ok: false,
      error: 'Profile photo must be under 512 KB after compression.',
    };
  }
  if (!hasImageMagicBytes(buf, mimeType)) {
    return {
      ok: false,
      error: 'Uploaded file signature does not match PNG, JPEG, or WebP.',
    };
  }
  return {
    ok: true,
    value: `data:${mimeType};base64,${buf.toString('base64')}`,
  };
}

function isTrustedCookieMutation(req: Request, authSource: string): boolean {
  if (authSource !== 'public_cookie') return true;
  if (req.headers['x-requested-with']) return true;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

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

function isLocalHostName(host: string): boolean {
  const clean = host.trim().toLowerCase();
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

function getRequestPublicOrigin(req: Request): string | null {
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  if (!hostHeader) return null;
  try {
    const hostOnly = hostHeader.split(':')[0].toLowerCase();
    const scheme = isLocalHostName(hostOnly)
      ? protoHeader === 'http' || protoHeader === 'https'
        ? protoHeader
        : 'http'
      : 'https';
    const parsed = new URL(`${scheme}://${hostHeader}`);
    return parsed.origin;
  } catch {
    return null;
  }
}

async function isAllowedOriginUrl(rawOrigin: string, req?: Request): Promise<boolean> {
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'http:' && !isLocalHostName(host)) return false;

    if (
      isLocalHostName(host) ||
      host.endsWith('.run.app') ||
      host === 'selvixtech.online' ||
      host.endsWith('.selvixtech.online')
    ) {
      return true;
    }

    const reqOrigin = req ? getRequestPublicOrigin(req) : null;
    if (reqOrigin) {
      const reqHost = new URL(reqOrigin).hostname.toLowerCase();
      if (reqHost === host) return true;
    }

    const envAppUrl = process.env.APP_URL?.trim();
    if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
      try {
        const appHost = new URL(envAppUrl).hostname.toLowerCase();
        if (appHost === host) return true;
      } catch {
        // Ignore invalid APP_URL
      }
    }

    const domainCfg = await getEffectiveDomainConfig().catch(() => null);
    if (domainCfg) {
      const studio = domainCfg.studioDomain.toLowerCase();
      const publish = domainCfg.publishDomain.toLowerCase();
      if (
        host === studio ||
        host === publish ||
        host.endsWith(`.${publish}`) ||
        host.endsWith(`.${studio}`)
      ) {
        return true;
      }
    }

    return false;
  } catch {
    return false;
  }
}

async function resolvePublicStudioOrigin(req: Request): Promise<string> {
  let resolvedOrigin = '';

  // 1. Prefer explicit browser origin sent by client when valid & non-local
  const queryOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
  if (queryOrigin && (await isAllowedOriginUrl(queryOrigin, req))) {
    const parsedQuery = new URL(queryOrigin);
    if (!isLocalHostName(parsedQuery.hostname)) {
      resolvedOrigin = parsedQuery.origin;
    }
  }

  // 2. Next prefer actual public request host headers (x-forwarded-host / Host)
  if (!resolvedOrigin) {
    const reqOrigin = getRequestPublicOrigin(req);
    if (reqOrigin) {
      const parsedReq = new URL(reqOrigin);
      if (!isLocalHostName(parsedReq.hostname)) {
        resolvedOrigin = parsedReq.origin;
      }
    }
  }

  // 3. Next prefer Admin-configured Studio Domain (takes precedence over stale .env APP_URL)
  if (!resolvedOrigin) {
    const domainCfg = await getEffectiveDomainConfig().catch(() => null);
    if (domainCfg?.studioUrl && !isLocalHostName(domainCfg.studioDomain)) {
      resolvedOrigin = domainCfg.studioUrl;
    }
  }

  // 4. Next prefer configured public APP_URL (non-local)
  if (!resolvedOrigin) {
    const envAppUrl = process.env.APP_URL?.trim();
    if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
      try {
        const parsedApp = new URL(envAppUrl);
        if (!isLocalHostName(parsedApp.hostname)) {
          resolvedOrigin = parsedApp.origin;
        }
      } catch {
        // Ignore invalid APP_URL
      }
    }
  }

  // 5. Localhost fallback ONLY when truly running locally with no public domain
  if (!resolvedOrigin) {
    const reqOrigin = getRequestPublicOrigin(req);
    resolvedOrigin = reqOrigin || 'http://localhost:3000';
  }

  return resolvedOrigin;
}

async function resolveOAuthCallbackUris(req: Request): Promise<{
  origin: string;
  githubRedirectUri: string;
  supabaseRedirectUri: string;
  googleRedirectUri: string;
}> {
  const resolvedOrigin = await resolvePublicStudioOrigin(req);

  let githubRedirectUri = `${resolvedOrigin}/api/auth/github/callback`;
  const explicitCallback = process.env.GITHUB_REDIRECT_URI?.trim();
  if (explicitCallback && !explicitCallback.includes('/__/auth/handler')) {
    try {
      const parsedExplicit = new URL(explicitCallback);
      if (
        !isLocalHostName(parsedExplicit.hostname) &&
        parsedExplicit.origin === resolvedOrigin
      ) {
        githubRedirectUri = explicitCallback;
      }
    } catch {
      // Ignore invalid override
    }
  }

  let googleRedirectUri = `${resolvedOrigin}/api/auth/google/callback`;
  const explicitGoogleCallback = (
    process.env.GOOGLE_OAUTH_REDIRECT_URI ||
    process.env.GOOGLE_REDIRECT_URI ||
    ''
  ).trim();
  if (explicitGoogleCallback && !explicitGoogleCallback.includes('/__/auth/handler')) {
    try {
      const parsedGoogleExplicit = new URL(explicitGoogleCallback);
      if (
        !isLocalHostName(parsedGoogleExplicit.hostname) &&
        parsedGoogleExplicit.origin === resolvedOrigin
      ) {
        googleRedirectUri = explicitGoogleCallback;
      }
    } catch {
      // Ignore invalid override
    }
  }

  return {
    origin: resolvedOrigin,
    githubRedirectUri,
    supabaseRedirectUri: `${resolvedOrigin}/api/auth/github/supabase-callback`,
    googleRedirectUri,
  };
}

async function resolveGitHubCallbackUri(
  req: Request
): Promise<{ origin: string; redirectUri: string; supabaseRedirectUri: string }> {
  const uris = await resolveOAuthCallbackUris(req);
  return {
    origin: uris.origin,
    redirectUri: uris.githubRedirectUri,
    supabaseRedirectUri: uris.supabaseRedirectUri,
  };
}

function normalizeSupabaseProjectUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let trimmed = raw.trim().replace(/^['"]+|['"]+$/g, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { url?: unknown; supabaseUrl?: unknown };
      const inner =
        typeof parsed.url === 'string'
          ? parsed.url
          : typeof parsed.supabaseUrl === 'string'
          ? parsed.supabaseUrl
          : '';
      trimmed = inner.trim();
    } catch {
      return '';
    }
  }
  if (!/^https:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.endsWith('.supabase.co') && !parsed.hostname.includes('.')) {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

const DEFAULT_SUPABASE_AUTH_URL = 'https://rkfvhumbxrxblpthnshc.supabase.co';

async function resolveGitHubAuthConfig(): Promise<{
  mode: 'direct_github' | 'supabase_oauth';
  clientId: string;
  clientSecret: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}> {
  const rawEnvClientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
  const envClientId = isLikelyValidGitHubClientId(rawEnvClientId) ? rawEnvClientId : '';
  const envSecret = process.env.GITHUB_OAUTH_SECRET?.trim() || '';

  const dbSecrets = await withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    return {
      githubRaw: row?.githubOauthEncrypted ? decryptSecret(row.githubOauthEncrypted) ?? '' : '',
      supabaseRaw: row?.supabaseOauthEncrypted ? decryptSecret(row.supabaseOauthEncrypted) ?? '' : '',
    };
  }).catch(() => ({ githubRaw: '', supabaseRaw: '' }));

  const dbPair = parseStoredOAuthPair(dbSecrets.githubRaw, 'github');

  const effectiveClientId = envClientId || dbPair.clientId;
  const effectiveSecret = envSecret || dbPair.clientSecret;

  const supabaseUrl =
    normalizeSupabaseProjectUrl(process.env.SUPABASE_URL) ||
    normalizeSupabaseProjectUrl(process.env.VITE_SUPABASE_URL) ||
    normalizeSupabaseProjectUrl(process.env.SUPABASE_AUTH_URL) ||
    normalizeSupabaseProjectUrl(process.env.SUPABASE_OAUTH_CALLBACK_URL) ||
    normalizeSupabaseProjectUrl(dbSecrets.supabaseRaw) ||
    DEFAULT_SUPABASE_AUTH_URL;

  let supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    '';
  if (!supabaseAnonKey && dbSecrets.supabaseRaw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(dbSecrets.supabaseRaw) as { anonKey?: unknown };
      if (typeof parsed.anonKey === 'string') {
        supabaseAnonKey = parsed.anonKey.trim();
      }
    } catch {
      // Ignore
    }
  }

  return {
    mode: effectiveClientId && effectiveSecret ? 'direct_github' : 'supabase_oauth',
    clientId: effectiveClientId,
    clientSecret: effectiveSecret,
    supabaseUrl,
    supabaseAnonKey,
  };
}

function renderOAuthPopupHtml(
  messagePayload: Record<string, unknown>,
  title: string,
  targetOrigin?: string
): string {
  const safeJson = JSON.stringify(messagePayload).replace(/</g, '\\u003c');
  const safeOrigin = JSON.stringify(targetOrigin || '').replace(/</g, '\\u003c');
  const safeTitle = String(title || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const errorText =
    typeof messagePayload.error === 'string' ? messagePayload.error.trim() : '';
  const safeErrorText = errorText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const isError = Boolean(errorText);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #070B14; color: #F8FAFC; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; box-sizing: border-box; }
    .card { padding: 24px 28px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.12); background: #0D1322; max-width: 400px; width: 100%; text-align: center; }
    p { font-size: 14px; color: #CBD5E1; margin: 10px 0 0; line-height: 1.5; }
    a { display: inline-block; margin-top: 16px; padding: 9px 16px; border-radius: 8px; background: #0B57D0; color: #FFFFFF; text-decoration: none; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <strong>${safeTitle}</strong>
    <p>${isError ? safeErrorText : 'Inakamilisha kuingia... Dirisha hili litajifunga kiotomatiki.'}</p>
    ${isError ? '<a href="/">Return to Selvix AI Builder</a>' : ''}
  </div>
  <script>
    (function() {
      var payload = ${safeJson};
      var expectedOrigin = ${safeOrigin} || window.location.origin;
      var hasError = ${isError ? 'true' : 'false'};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, expectedOrigin);
          window.close();
          return;
        }
      } catch (e) {}
      if (!hasError) {
        window.location.replace(expectedOrigin + '/');
      }
    })();
  </script>
</body>
</html>`;
}

/**
 * POST /api/auth/sync
 * Public workspace/user registration & profile sync.
 * Strictly blocks any client attempt to assign roles (`403` on privilege escalation attempt)
 * and always enforces `'user'` role on new accounts.
 */
publicAuthRouter.post('/sync', async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const ipAddress = extractClientIp(req);

    // Always verify the caller's actual authenticated identity before syncing any account.
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({
        error: 'Unauthorized: Valid session or Firebase ID token is required to sync account.',
      });
      return;
    }

    if ('role' in body && body.role !== undefined && body.role !== 'user') {
      await recordAuditLog(
        {
          uid: caller.uid,
          email: caller.email || (typeof body.email === 'string' ? body.email : 'unknown'),
          role: 'system_auth',
        },
        'PRIVILEGE_ESCALATION_BLOCKED',
        'auth',
        caller.email || caller.uid,
        { attemptedRole: body.role },
        ipAddress
      );
      res.status(403).json({
        error: 'Forbidden: Public registration cannot assign administrative roles.',
      });
      return;
    }

    // Derive authoritative identity from the verified token/session — never trust spoofed body uid/email.
    const uid = caller.uid;
    const email = (caller.email || (typeof body.email === 'string' ? body.email : ''))
      .trim()
      .toLowerCase();
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const workspaceName =
      typeof body.workspaceName === 'string' ? body.workspaceName.trim() : undefined;
    const region = typeof body.region === 'string' ? body.region.trim() : undefined;

    if (!uid || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid authenticated uid and email are required.' });
      return;
    }

    const synced = await syncUserWithDefaultRole({
      uid,
      email,
      fullName: fullName || email.split('@')[0],
      workspaceName,
      region,
      allowOwnerBootstrap: false,
    });

    // Ensure welcome email is sent on first signup even via client SDK /auth/sync
    withRlsContext(synced.uid, 'system_auth', async (tx) => {
      const authRows = await tx
        .select()
        .from(userAuthAccounts)
        .where(eq(userAuthAccounts.email, email));
      const existingAuth = authRows[0];
      if (!existingAuth) {
        await tx
          .insert(userAuthAccounts)
          .values({
            uid: synced.uid,
            email,
            authProvidersJson: ['email'],
            emailVerified: false,
          })
          .onConflictDoNothing({ target: userAuthAccounts.email });
      }
      return { shouldSendWelcome: !existingAuth?.welcomeEmailSentAt };
    })
      .then((state) => {
        if (!state.shouldSendWelcome) return;
        void ensureWelcomeNotificationForUser({
          uid: synced.uid,
          fullName: fullName || email.split('@')[0],
        });
        sendWelcomeEmail({
          toEmail: email,
          fullName: fullName || email.split('@')[0],
          loginProvider: 'email',
        })
          .then(async (mailRes) => {
            if (mailRes.sent) {
              await withRlsContext(synced.uid, 'system_auth', async (tx) => {
                await tx
                  .update(userAuthAccounts)
                  .set({ welcomeEmailSentAt: new Date() })
                  .where(eq(userAuthAccounts.email, email));
              }).catch(() => {});
            }
          })
          .catch(() => {});
      })
      .catch(() => {});

    res.json({
      ok: true,
      role: synced.role,
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Auth Sync', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Auth Sync Error]', err);
    res.status(500).json({ error: 'Failed to synchronize user workspace record.' });
  }
});

let cachedGsiClientScript: { code: string; expiresAt: number } | null = null;
let pendingGsiClientFetch: Promise<string> | null = null;

async function fetchGoogleGsiClientScript(): Promise<string> {
  if (cachedGsiClientScript && Date.now() < cachedGsiClientScript.expiresAt) {
    return cachedGsiClientScript.code;
  }
  if (pendingGsiClientFetch) {
    return pendingGsiClientFetch;
  }

  pendingGsiClientFetch = (async () => {
    const upstream = await fetch('https://accounts.google.com/gsi/client', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/javascript, */*;q=0.8',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      throw new Error(`Upstream GSI client returned HTTP ${upstream.status}`);
    }
    let scriptText = await upstream.text();
    if (!scriptText || !scriptText.includes('initTokenClient')) {
      throw new Error('Upstream GSI payload did not include OAuth2 token client');
    }
    scriptText = scriptText.replace(
      /document\.currentScript\.nonce/g,
      '(document.currentScript&&document.currentScript.nonce)'
    );
    cachedGsiClientScript = {
      code: scriptText,
      expiresAt: Date.now() + 30 * 60 * 1000,
    };
    return scriptText;
  })().finally(() => {
    pendingGsiClientFetch = null;
  });

  return pendingGsiClientFetch;
}

publicAuthRouter.get(['/oauth-sdk.js', '/gsi-client.js'], async (_req, res) => {
  try {
    const scriptText = await fetchGoogleGsiClientScript();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(scriptText);
  } catch (err) {
    console.error('[GSI Mirror Fetch Error]', err);
    res.status(502).type('application/javascript').send('// Unable to load Google Sign-In script');
  }
});

function readAiStudioGoogleClientId(): string {
  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    typeof __dirname !== 'undefined'
      ? path.resolve(__dirname, '../../../firebase-applet-config.json')
      : '',
  ].filter(Boolean);

  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
          oAuthClientId?: unknown;
        };
        const normalized =
          typeof parsed.oAuthClientId === 'string'
            ? normalizeGoogleClientIdValue(parsed.oAuthClientId)
            : '';
        if (normalized) return normalized;
      }
    } catch {
      // Ignore unreadable config
    }
  }
  return '';
}

function isPreviewOrLocalOrigin(origin?: string): boolean {
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host.endsWith('.run.app') || isLocalHostName(host);
  } catch {
    return false;
  }
}

async function resolveGoogleAuthConfig(origin?: string): Promise<{
  clientId: string;
  clientSecret: string;
  source: 'database' | 'env' | 'aistudio_preview' | 'none';
}> {
  const envClientId = normalizeGoogleClientIdValue(
    process.env.GOOGLE_OAUTH_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_OAUTH_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID
  );
  const envSecret = (
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    ''
  ).trim();

  const dbRaw = await withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    return row?.netlifyTokenEncrypted ? decryptSecret(row.netlifyTokenEncrypted) ?? '' : '';
  }).catch(() => '');

  const dbPair = parseStoredOAuthPair(dbRaw, 'google');
  const clientId = dbPair.clientId || envClientId;
  const clientSecret = dbPair.clientSecret || envSecret;

  if (clientId) {
    return {
      clientId,
      clientSecret,
      source: dbPair.clientId ? 'database' : 'env',
    };
  }

  // Only fall back to AI Studio's preview OAuth Client ID on .run.app or localhost — NEVER on builder.selvixtech.online
  if (isPreviewOrLocalOrigin(origin)) {
    const previewClientId = readAiStudioGoogleClientId();
    if (previewClientId) {
      return {
        clientId: previewClientId,
        clientSecret: '',
        source: 'aistudio_preview',
      };
    }
  }

  return {
    clientId: '',
    clientSecret: '',
    source: 'none',
  };
}

async function resolveAllowedGoogleOAuthClientIds(): Promise<string[]> {
  const ids = new Set<string>();
  const addId = (raw?: unknown) => {
    const normalized = typeof raw === 'string' ? normalizeGoogleClientIdValue(raw) : '';
    if (normalized) ids.add(normalized);
  };

  addId(process.env.GOOGLE_OAUTH_CLIENT_ID);
  addId(process.env.GOOGLE_CLIENT_ID);
  addId(process.env.VITE_GOOGLE_OAUTH_CLIENT_ID);
  addId(process.env.VITE_GOOGLE_CLIENT_ID);
  addId(readAiStudioGoogleClientId());

  const dbRaw = await withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    return row?.netlifyTokenEncrypted ? decryptSecret(row.netlifyTokenEncrypted) ?? '' : '';
  }).catch(() => '');
  const dbPair = parseStoredOAuthPair(dbRaw, 'google');
  addId(dbPair.clientId);

  return Array.from(ids);
}

interface VerifiedGoogleTokenResult {
  uid: string;
  sub: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  picture: string | null;
}

async function verifyGoogleOAuthAccessToken(
  accessToken: string
): Promise<VerifiedGoogleTokenResult> {
  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!infoRes.ok) {
    throw new Error('Google access token is invalid or expired.');
  }

  const tokenInfo = (await infoRes.json()) as {
    aud?: string;
    azp?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean | string;
    expires_in?: string | number;
  };

  const allowedClientIds = await resolveAllowedGoogleOAuthClientIds();
  if (allowedClientIds.length > 0) {
    const tokenAud = normalizeGoogleClientIdValue(tokenInfo.aud);
    const tokenAzp = normalizeGoogleClientIdValue(tokenInfo.azp);
    if (!allowedClientIds.includes(tokenAud) && !allowedClientIds.includes(tokenAzp)) {
      throw new Error('Google authentication token was not issued for this application.');
    }
  }

  if (tokenInfo.expires_in !== undefined && Number(tokenInfo.expires_in) <= 0) {
    throw new Error('Google authentication token has expired.');
  }

  const emailVerified =
    tokenInfo.email_verified === true || tokenInfo.email_verified === 'true';

  let userInfo: {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  } = {};

  try {
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (profileRes.ok) {
      userInfo = (await profileRes.json()) as typeof userInfo;
    }
  } catch {
    // Fall back to tokeninfo fields if userinfo fails transiently
  }

  const sub = (userInfo.sub || tokenInfo.sub || '').trim();
  const email = (userInfo.email || tokenInfo.email || '').trim().toLowerCase();
  const isVerified = emailVerified || Boolean(userInfo.email_verified);

  if (userInfo.sub && tokenInfo.sub && userInfo.sub !== tokenInfo.sub) {
    throw new Error('Google user identity mismatch.');
  }
  if (!sub || !email) {
    throw new Error('Authenticated Google account must have an email address.');
  }
  if (!isVerified) {
    throw new Error('Google account email address is not verified.');
  }

  const fullName =
    typeof userInfo.name === 'string' && userInfo.name.trim()
      ? userInfo.name.trim()
      : email.split('@')[0];
  const picture =
    typeof userInfo.picture === 'string' && userInfo.picture.startsWith('https://')
      ? userInfo.picture
      : null;

  return {
    uid: `google_${sub}`,
    sub,
    email,
    emailVerified: true,
    fullName,
    picture,
  };
}

async function syncAndIssuePublicGoogleSession(params: {
  req: Request;
  res: Response;
  verified: VerifiedGoogleTokenResult;
  requestedName?: string;
}): Promise<{
  suspended: boolean;
  token?: string;
  user?: ReturnType<typeof formatPublicUserDto>;
}> {
  const { req, res, verified, requestedName } = params;
  const fullName = (requestedName && requestedName.trim()) || verified.fullName;

  const synced = await syncUserWithDefaultRole({
    uid: verified.uid,
    email: verified.email,
    fullName,
    workspaceName: `${fullName.split(' ')[0]} Studio`,
    allowOwnerBootstrap: false,
  });

  const { userRecord, authRow, isFirstSignup } = await withRlsContext(
    synced.uid,
    'system_auth',
    async (tx) => {
      const uRows = await tx.select().from(users).where(eq(users.uid, synced.uid));
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, verified.email));

      const existingAuth = authRows[0] ?? null;
      const providers = new Set<string>(existingAuth?.authProvidersJson ?? []);
      providers.add('google');

      let savedAuthRow: typeof userAuthAccounts.$inferSelect | null = existingAuth;
      if (existingAuth) {
        const updatedAuth = await tx
          .update(userAuthAccounts)
          .set({
            uid: synced.uid,
            authProvidersJson: Array.from(providers),
            avatarUrl: existingAuth.avatarUrl || verified.picture,
            emailVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(userAuthAccounts.id, existingAuth.id))
          .returning();
        savedAuthRow = updatedAuth[0] ?? existingAuth;
      } else {
        const insertedAuth = await tx
          .insert(userAuthAccounts)
          .values({
            uid: synced.uid,
            email: verified.email,
            authProvidersJson: Array.from(providers),
            avatarUrl: verified.picture,
            emailVerified: true,
          })
          .returning();
        savedAuthRow = insertedAuth[0] ?? null;
      }

      return {
        userRecord: uRows[0] ?? null,
        authRow: savedAuthRow,
        isFirstSignup: !existingAuth?.welcomeEmailSentAt,
      };
    }
  );

  if (userRecord?.status === 'suspended') {
    return { suspended: true };
  }

  if (isFirstSignup) {
    void ensureWelcomeNotificationForUser({
      uid: synced.uid,
      fullName: userRecord?.fullName ?? fullName,
    });
    sendWelcomeEmail({
      toEmail: verified.email,
      fullName: userRecord?.fullName ?? fullName,
      loginProvider: 'google',
    })
      .then(async (mailRes) => {
        if (mailRes.sent) {
          await withRlsContext(synced.uid, 'system_auth', async (tx) => {
            await tx
              .update(userAuthAccounts)
              .set({ welcomeEmailSentAt: new Date() })
              .where(eq(userAuthAccounts.email, verified.email));
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }

  const sessionToken = issuePublicSessionToken({
    uid: synced.uid,
    email: verified.email,
    role: synced.role,
    provider: 'google',
  });
  setPublicSessionCookie(req, res, sessionToken);
  void notifySuperAdminUserLogin({
    uid: synced.uid,
    fullName: userRecord?.fullName ?? fullName,
    email: verified.email,
    role: synced.role,
    authMethod: 'Google OAuth',
    ipAddress: extractClientIp(req),
    userAgent: req.headers['user-agent'],
  }).catch(() => undefined);

  return {
    suspended: false,
    token: sessionToken,
    user: formatPublicUserDto(
      userRecord,
      {
        uid: synced.uid,
        email: verified.email,
        fullName: userRecord?.fullName ?? fullName,
        role: synced.role,
      },
      authRow
    ),
  };
}

/**
 * GET /api/auth/google/url
 * Returns Google OAuth Authorization Code URL bound to the active domain (e.g. https://builder.selvixtech.online)
 * when Client ID + Secret are configured, or falls back cleanly to dynamic GIS Client ID.
 */
publicAuthRouter.get('/google/url', async (req, res) => {
  try {
    const { origin, googleRedirectUri } = await resolveOAuthCallbackUris(req);
    const target: 'public' | 'admin' = req.query.target === 'admin' ? 'admin' : 'public';
    const googleCfg = await resolveGoogleAuthConfig(origin);

    const previewRedirectExplicit = Boolean(
      (process.env.GOOGLE_OAUTH_REDIRECT_URI || process.env.GOOGLE_REDIRECT_URI || '')
        .trim()
        .startsWith(origin)
    );
    const previewHasFirebaseFallback = Boolean(readAiStudioGoogleClientId());

    // On AI Studio preview (.run.app / localhost), custom Google Client IDs registered only for
    // builder.selvixtech.online will fail with Error 400: redirect_uri_mismatch unless explicitly
    // allowlisted. Route preview logins seamlessly through Firebase Auth popup instead.
    if (
      isPreviewOrLocalOrigin(origin) &&
      !previewRedirectExplicit &&
      req.query.forceServerOAuth !== '1' &&
      previewHasFirebaseFallback
    ) {
      res.json({
        mode: 'firebase_popup',
        clientId: readAiStudioGoogleClientId(),
        redirectUri: googleRedirectUri,
        origin,
      });
      return;
    }

    if (googleCfg.clientId && googleCfg.clientSecret) {
      const state = issueGoogleStateToken({
        origin,
        redirectUri: googleRedirectUri,
        target,
      });
      const params = new URLSearchParams({
        client_id: googleCfg.clientId,
        redirect_uri: googleRedirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        access_type: 'offline',
        prompt: 'select_account',
        state,
      });
      res.json({
        mode: 'server_oauth',
        url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        clientId: googleCfg.clientId,
        redirectUri: googleRedirectUri,
        origin,
      });
      return;
    }

    if (googleCfg.source === 'aistudio_preview') {
      res.json({
        mode: 'firebase_popup',
        clientId: googleCfg.clientId,
        redirectUri: googleRedirectUri,
        origin,
      });
      return;
    }

    if (googleCfg.clientId) {
      res.json({
        mode: 'gis_client',
        clientId: googleCfg.clientId,
        redirectUri: googleRedirectUri,
        origin,
      });
      return;
    }

    res.json({
      mode: 'unconfigured',
      redirectUri: googleRedirectUri,
      origin,
    });
  } catch (err) {
    console.error('[Google OAuth URL Error]', err);
    res.status(500).json({ error: 'Failed to prepare Google sign-in URL.' });
  }
});

/**
 * GET /api/auth/google/callback (and trailing slash)
 * Exchanges Google OAuth 2.0 authorization code bound to https://builder.selvixtech.online/api/auth/google/callback,
 * verifies tokeninfo/userinfo, creates/syncs PostgreSQL public OR admin session, and notifies window.opener.
 */
async function handleGoogleOAuthCallback(req: Request, res: Response): Promise<void> {
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
  const oauthErrorDesc =
    typeof req.query.error_description === 'string' ? req.query.error_description : '';
  const stateParam = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  const parsedState = stateParam ? verifyGoogleStateToken(stateParam) : null;
  const target: 'public' | 'admin' = parsedState?.target === 'admin' ? 'admin' : 'public';
  const errEventType =
    target === 'admin' ? 'SELVIX_ADMIN_GOOGLE_AUTH_ERROR' : 'SELVIX_GOOGLE_AUTH_ERROR';

  if (oauthError) {
    res.send(
      renderOAuthPopupHtml(
        {
          type: errEventType,
          error: oauthErrorDesc || `Google authorization cancelled (${oauthError}).`,
        },
        'Google Sign-In Cancelled',
        parsedState?.origin
      )
    );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code || !parsedState) {
    res.status(400).send(
      renderOAuthPopupHtml(
        {
          type: errEventType,
          error: 'Invalid or expired Google OAuth state. Please try signing in again.',
        },
        'Google Sign-In Failed',
        parsedState?.origin
      )
    );
    return;
  }

  try {
    const googleCfg = await resolveGoogleAuthConfig(parsedState.origin);
    if (!googleCfg.clientId || !googleCfg.clientSecret) {
      res.status(500).send(
        renderOAuthPopupHtml(
          {
            type: errEventType,
            error: 'Google OAuth Client ID and Client Secret are not configured on the server.',
          },
          'Google Sign-In Failed',
          parsedState.origin
        )
      );
      return;
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: googleCfg.clientId,
        client_secret: googleCfg.clientSecret,
        redirect_uri: parsedState.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(10000),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      res.status(400).send(
        renderOAuthPopupHtml(
          {
            type: errEventType,
            error:
              tokenJson.error_description ||
              tokenJson.error ||
              'Failed to exchange Google authorization code.',
          },
          'Google Sign-In Failed',
          parsedState.origin
        )
      );
      return;
    }

    const verified = await verifyGoogleOAuthAccessToken(tokenJson.access_token);

    if (target === 'admin') {
      const ipAddress = extractClientIp(req);
      const synced = await syncUserWithDefaultRole({
        uid: verified.uid,
        email: verified.email,
        fullName: verified.fullName,
        allowOwnerBootstrap: true,
      });

      if (synced.bootstrappedOwner) {
        await recordAuditLog(
          { uid: synced.uid, email: verified.email, role: synced.role },
          'OWNER_BOOTSTRAP',
          'auth',
          synced.uid,
          { method: 'google_oauth', email: verified.email },
          ipAddress
        );
      }

      if (synced.role === 'user') {
        await recordAuditLog(
          { uid: synced.uid, email: verified.email, role: 'user' },
          'ADMIN_LOGIN_DENIED',
          'auth',
          synced.uid,
          { reason: 'Standard user attempted admin Google login' },
          ipAddress
        );
        res.status(403).send(
          renderOAuthPopupHtml(
            {
              type: 'SELVIX_ADMIN_GOOGLE_AUTH_ERROR',
              error:
                'Access Denied: Your account does not have an Admin, Support, or Super Admin role.',
            },
            'Admin Access Denied',
            parsedState.origin
          )
        );
        return;
      }

      const token = await issueAdminSession({
        uid: synced.uid,
        role: synced.role,
        authMethod: 'firebase_oauth',
        ipAddress,
      });

      await recordAuditLog(
        { uid: synced.uid, email: verified.email, role: synced.role },
        'ADMIN_LOGIN_SUCCESS',
        'auth',
        synced.uid,
        { authMethod: 'google_oauth_code' },
        ipAddress
      );
      void notifySuperAdminUserLogin({
        uid: synced.uid,
        fullName: verified.fullName,
        email: verified.email,
        role: synced.role,
        authMethod: 'Google OAuth (Admin Console)',
        ipAddress,
        userAgent: req.headers['user-agent'],
        isAdminRoute: true,
      }).catch(() => undefined);

      res.send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_ADMIN_GOOGLE_AUTH_SUCCESS',
            token,
            user: {
              uid: synced.uid,
              email: verified.email,
              fullName: verified.fullName,
              role: synced.role,
              authMethod: 'firebase_oauth',
              twoFactorEnabled: false,
            },
          },
          'Admin Sign-In Successful',
          parsedState.origin
        )
      );
      return;
    }

    const sessionResult = await syncAndIssuePublicGoogleSession({
      req,
      res,
      verified,
    });

    if (sessionResult.suspended) {
      res.status(403).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GOOGLE_AUTH_ERROR',
            error: 'Akaunti yako imesitishwa kwa muda. Wasiliana na msaada wa Selvix.',
          },
          'Account Suspended',
          parsedState.origin
        )
      );
      return;
    }

    res.send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GOOGLE_AUTH_SUCCESS',
          token: sessionResult.token,
          user: sessionResult.user,
        },
        'Google Sign-In Successful',
        parsedState.origin
      )
    );
  } catch (err) {
    console.error('[Google OAuth Callback Error]', err);
    res.status(500).send(
      renderOAuthPopupHtml(
        {
          type: errEventType,
          error:
            err instanceof Error
              ? err.message
              : 'Imeshindwa kukamilisha kuingia kupitia Google. Tafadhali jaribu tena.',
        },
        'Google Sign-In Error',
        parsedState.origin
      )
    );
  }
}

publicAuthRouter.get(['/google/callback', '/google/callback/'], handleGoogleOAuthCallback);

/**
 * POST /api/auth/google-verify
 * Verifies a Google OAuth 2.0 access token directly against Google tokeninfo/userinfo,
 * syncs the user's PostgreSQL account, and issues a Selvix session cookie + token.
 */
publicAuthRouter.post('/google-verify', async (req, res) => {
  const authHeader = req.headers.authorization;
  const accessToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : typeof req.body?.accessToken === 'string'
      ? req.body.accessToken.trim()
      : '';

  if (!accessToken) {
    res.status(401).json({ error: 'Missing Google authentication token.' });
    return;
  }

  let verified: VerifiedGoogleTokenResult;
  try {
    verified = await verifyGoogleOAuthAccessToken(accessToken);
  } catch (verifyErr) {
    console.error('[Google OAuth Verify Error]', verifyErr);
    res.status(401).json({
      error:
        verifyErr instanceof Error
          ? verifyErr.message
          : 'Google verification failed or expired. Please try again.',
    });
    return;
  }

  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const requestedName =
      typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : undefined;

    const sessionResult = await syncAndIssuePublicGoogleSession({
      req,
      res,
      verified,
      requestedName,
    });

    if (sessionResult.suspended) {
      res.status(403).json({
        error: 'Akaunti yako imesitishwa kwa muda. Wasiliana na msaada wa Selvix.',
      });
      return;
    }

    res.json({
      ok: true,
      token: sessionResult.token,
      user: sessionResult.user,
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Google Public Verify DB Sync', err);
      res.status(503).json({
        error: 'Database temporarily unavailable. Please try again once PostgreSQL is reachable.',
      });
      return;
    }
    console.error('[Google Public Verify DB Sync Error]', err);
    res.status(500).json({
      error: 'Google verification succeeded, but syncing your workspace account failed. Please try again.',
    });
  }
});

/**
 * POST /api/auth/firebase-verify
 * Verifies a signed-in user's Firebase ID token (Google / Apple / Email), syncs their PostgreSQL
 * workspace account & user_auth_accounts, issues a server session cookie + token, and returns
 * the authoritative user record.
 */
publicAuthRouter.post('/firebase-verify', async (req, res) => {
  const authHeader = req.headers.authorization;
  const idToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : typeof req.body?.idToken === 'string'
      ? req.body.idToken.trim()
      : '';

  if (!idToken) {
    res.status(401).json({ error: 'Missing Firebase authentication token.' });
    return;
  }

  let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch (verifyErr) {
    console.error('[Firebase Token Verify Error]', verifyErr);
    res.status(401).json({
      error: 'Firebase session verification failed or expired. Please try signing in with Google again.',
    });
    return;
  }

  try {
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Authenticated Google account must have an email address.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const requestedName =
      typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : '';
    const fullName = requestedName || decoded.name || email.split('@')[0];

    const firebaseProvider = decoded.firebase?.sign_in_provider ?? 'google.com';
    const normalizedProvider: 'google' | 'apple' | 'email' =
      firebaseProvider === 'apple.com'
        ? 'apple'
        : firebaseProvider === 'password'
        ? 'email'
        : 'google';

    const synced = await syncUserWithDefaultRole({
      uid: decoded.uid,
      email,
      fullName,
      workspaceName: `${fullName.split(' ')[0]} Studio`,
      allowOwnerBootstrap: false,
    });

    const decodedPicture =
      typeof decoded.picture === 'string' && decoded.picture.startsWith('https://')
        ? decoded.picture
        : null;

    const { userRecord, authRow, isFirstSignup } = await withRlsContext(
      synced.uid,
      'system_auth',
      async (tx) => {
        const uRows = await tx.select().from(users).where(eq(users.uid, synced.uid));
        const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, email));

        const existingAuth = authRows[0] ?? null;
        const providers = new Set<string>(existingAuth?.authProvidersJson ?? []);
        providers.add(normalizedProvider);

        let savedAuthRow: typeof userAuthAccounts.$inferSelect | null = existingAuth;
        if (existingAuth) {
          const updatedAuth = await tx
            .update(userAuthAccounts)
            .set({
              uid: synced.uid,
              authProvidersJson: Array.from(providers),
              avatarUrl: existingAuth.avatarUrl || decodedPicture,
              emailVerified: Boolean(decoded.email_verified) || existingAuth.emailVerified,
              updatedAt: new Date(),
            })
            .where(eq(userAuthAccounts.id, existingAuth.id))
            .returning();
          savedAuthRow = updatedAuth[0] ?? existingAuth;
        } else {
          const insertedAuth = await tx
            .insert(userAuthAccounts)
            .values({
              uid: synced.uid,
              email,
              authProvidersJson: Array.from(providers),
              avatarUrl: decodedPicture,
              emailVerified: Boolean(decoded.email_verified),
            })
            .returning();
          savedAuthRow = insertedAuth[0] ?? null;
        }

        return {
          userRecord: uRows[0] ?? null,
          authRow: savedAuthRow,
          isFirstSignup: !existingAuth?.welcomeEmailSentAt,
        };
      }
    );

    if (userRecord?.status === 'suspended') {
      res.status(403).json({
        error: 'Akaunti yako imesitishwa kwa muda. Wasiliana na msaada wa Selvix.',
      });
      return;
    }

    if (isFirstSignup) {
      void ensureWelcomeNotificationForUser({
        uid: synced.uid,
        fullName: userRecord?.fullName ?? fullName,
      });
      sendWelcomeEmail({
        toEmail: email,
        fullName: userRecord?.fullName ?? fullName,
        loginProvider: normalizedProvider === 'apple' ? 'email' : normalizedProvider,
      })
        .then(async (mailRes) => {
          if (mailRes.sent) {
            await withRlsContext(synced.uid, 'system_auth', async (tx) => {
              await tx
                .update(userAuthAccounts)
                .set({ welcomeEmailSentAt: new Date() })
                .where(eq(userAuthAccounts.email, email));
            }).catch(() => {});
          }
        })
        .catch(() => {});
    }

    const sessionToken = issuePublicSessionToken({
      uid: synced.uid,
      email,
      role: synced.role,
      provider: normalizedProvider,
    });
    setPublicSessionCookie(req, res, sessionToken);
    void notifySuperAdminUserLogin({
      uid: synced.uid,
      fullName: userRecord?.fullName ?? fullName,
      email,
      role: synced.role,
      authMethod:
        normalizedProvider === 'apple'
          ? 'Apple Sign-In'
          : normalizedProvider === 'email'
            ? 'Email / Firebase'
            : 'Google Sign-In (Firebase)',
      ipAddress: extractClientIp(req),
      userAgent: req.headers['user-agent'],
    }).catch(() => undefined);

    res.json({
      ok: true,
      token: sessionToken,
      user: formatPublicUserDto(
        userRecord,
        {
          uid: synced.uid,
          email,
          fullName: userRecord?.fullName ?? fullName,
          role: synced.role,
        },
        authRow
      ),
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Firebase Public Verify DB Sync', err);
      res.status(503).json({
        error: 'Database temporarily unavailable. Please try again once PostgreSQL is reachable.',
      });
      return;
    }
    console.error('[Firebase Public Verify DB Sync Error]', err);
    res.status(500).json({
      error: 'Google verification succeeded, but syncing your workspace account failed. Please try again.',
    });
  }
});

/**
 * GET /api/auth/entitlements?uid=...&projectId=...
 * Server-authoritative plan tier, credits balance, and watermark enforcement status.
 * Client UI, preview, ZIP export, and live deploy all respect this PostgreSQL truth.
 */
publicAuthRouter.get('/entitlements', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to verify workspace entitlements.' });
      return;
    }
    const requestedUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const isAdmin = requestedUid && requestedUid !== identity.uid
      ? await isUserAdminRole(identity.uid)
      : false;
    const targetUid = isAdmin ? requestedUid : identity.uid;
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : undefined;
    const entitlements = await getWatermarkEntitlements(targetUid, projectId);
    res.json({ ok: true, entitlements });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Auth Entitlements', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Auth Entitlements Error]', err);
    res.status(500).json({ error: 'Failed to load workspace entitlements.' });
  }
});

/**
 * GET /api/auth/projects
 * Loads the signed-in user's owned projects including AI chat messages, versions, and files.
 */
publicAuthRouter.get('/projects', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to load your saved projects.' });
      return;
    }
    const projects = await listOwnedUserProjects(identity.uid);
    res.json({ ok: true, projects });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Projects Load', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Projects Load Error]', err);
    res.status(500).json({ error: 'Failed to load saved projects.' });
  }
});

/**
 * POST /api/auth/projects/sync
 * Syncs owned workspace projects (files, AI chat messages, version snapshots, metadata)
 * to PostgreSQL user_projects. NEVER allows client to set watermarkOverride.
 */
publicAuthRouter.post('/projects/sync', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to sync projects.' });
      return;
    }
    const body = (req.body ?? {}) as {
      ownerUid?: string;
      ownerEmail?: string;
      projects?: SyncUserProjectInput[];
    };
    const requestedOwnerUid = typeof body.ownerUid === 'string' ? body.ownerUid.trim() : '';
    if (requestedOwnerUid && requestedOwnerUid !== identity.uid) {
      res.status(403).json({ error: 'Forbidden: project ownership mismatch.' });
      return;
    }
    await syncUserProjectsMetadata({
      ownerUid: identity.uid,
      ownerEmail: identity.email || (typeof body.ownerEmail === 'string' ? body.ownerEmail : ''),
      projects: Array.isArray(body.projects) ? body.projects : [],
    });
    res.json({ ok: true });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Projects Sync', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Projects Sync Error]', err);
    res.status(500).json({ error: 'Failed to sync workspace projects.' });
  }
});

/**
 * DELETE /api/auth/projects/:projectId
 * Permanently removes an owned project from PostgreSQL user_projects.
 */
publicAuthRouter.delete('/projects/:projectId', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to delete project.' });
      return;
    }
    const projectId = typeof req.params.projectId === 'string' ? req.params.projectId.trim() : '';
    if (!projectId) {
      res.status(400).json({ error: 'projectId is required.' });
      return;
    }
    const deleted = await deleteOwnedUserProject(identity.uid, projectId);
    res.json({ ok: true, deleted });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Project Delete', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Project Delete Error]', err);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

/**
 * GET /api/auth/session
 * Restores verified public user session from Bearer token or HttpOnly cookie into memory.
 */
publicAuthRouter.get('/session', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'No active session.' });
      return;
    }

    const data = await withRlsContext(identity.uid, 'system_auth', async (tx) => {
      const userRows = await tx.select().from(users).where(eq(users.uid, identity.uid));
      const userRow = userRows[0] ?? null;
      if (!userRow) return null;
      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, userRow.id));
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, userRow.email));
      return {
        userRow,
        role: roleRows[0]?.role ?? 'user',
        authRow: authRows[0] ?? null,
      };
    });

    if (!data) {
      res.status(401).json({ error: 'Session user not found.' });
      return;
    }

    const freshToken = issuePublicSessionToken({
      uid: data.userRow.uid,
      email: data.userRow.email,
      role: data.role,
      provider: 'email',
    });

    res.json({
      ok: true,
      token: freshToken,
      user: formatPublicUserDto(
        data.userRow,
        {
          uid: data.userRow.uid,
          email: data.userRow.email,
          fullName: data.userRow.fullName,
          role: data.role,
        },
        data.authRow
      ),
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Public Session', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Public Session Error]', err);
    res.status(500).json({ error: 'Unable to verify session.' });
  }
});

publicAuthRouter.post('/logout', (_req, res) => {
  res.clearCookie('svx_pub_sess', { path: '/' });
  res.json({ ok: true });
});

async function syncAndIssueGitHubStyleSession(params: {
  req: Request;
  res: Response;
  candidateUid: string;
  email: string;
  fullName: string;
  githubId: string | null;
  githubUsername: string | null;
  avatarUrl: string | null;
  studioOrigin?: string;
}): Promise<{
  token: string;
  user: ReturnType<typeof formatPublicUserDto>;
}> {
  const email = params.email.trim().toLowerCase();
  const fullName = params.fullName.trim() || email.split('@')[0];

  const synced = await syncUserWithDefaultRole({
    uid: params.candidateUid,
    email,
    fullName,
    workspaceName: `${fullName.split(' ')[0]} Studio`,
    allowOwnerBootstrap: false,
  });

  const { userRecord, authRow, isFirstSignup } = await withRlsContext(
    synced.uid,
    'system_auth',
    async (tx) => {
      const uRows = await tx.select().from(users).where(eq(users.uid, synced.uid));
      const existingAuthRows = await tx
        .select()
        .from(userAuthAccounts)
        .where(eq(userAuthAccounts.email, email));
      const existingAuth = existingAuthRows[0];

      const providers = new Set<string>(existingAuth?.authProvidersJson ?? []);
      providers.add('github');

      let savedAuth: typeof userAuthAccounts.$inferSelect | null = existingAuth ?? null;
      if (existingAuth) {
        const updated = await tx
          .update(userAuthAccounts)
          .set({
            uid: synced.uid,
            authProvidersJson: Array.from(providers),
            githubId: params.githubId ?? existingAuth.githubId,
            githubUsername: params.githubUsername ?? existingAuth.githubUsername,
            avatarUrl: existingAuth.avatarUrl ?? params.avatarUrl ?? null,
            emailVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(userAuthAccounts.id, existingAuth.id))
          .returning();
        savedAuth = updated[0] ?? existingAuth;
      } else {
        const inserted = await tx
          .insert(userAuthAccounts)
          .values({
            uid: synced.uid,
            email,
            authProvidersJson: Array.from(providers),
            githubId: params.githubId,
            githubUsername: params.githubUsername,
            avatarUrl: params.avatarUrl,
            emailVerified: true,
          })
          .returning();
        savedAuth = inserted[0] ?? null;
      }

      return {
        userRecord: uRows[0] ?? null,
        authRow: savedAuth,
        isFirstSignup: !existingAuth?.welcomeEmailSentAt,
      };
    }
  );

  if (userRecord?.status === 'suspended') {
    throw new Error('Akaunti yako imesitishwa kwa muda. Wasiliana na msaada wa Selvix.');
  }

  if (isFirstSignup) {
    void ensureWelcomeNotificationForUser({
      uid: synced.uid,
      fullName,
    });
    sendWelcomeEmail({
      toEmail: email,
      fullName,
      loginProvider: 'github',
      studioUrl: params.studioOrigin,
    })
      .then(async (mailRes) => {
        if (mailRes.sent) {
          await withRlsContext(synced.uid, 'system_auth', async (tx) => {
            await tx
              .update(userAuthAccounts)
              .set({ welcomeEmailSentAt: new Date() })
              .where(eq(userAuthAccounts.email, email));
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }

  const sessionToken = issuePublicSessionToken({
    uid: synced.uid,
    email,
    role: synced.role,
    provider: 'github',
  });
  setPublicSessionCookie(params.req, params.res, sessionToken);
  void notifySuperAdminUserLogin({
    uid: synced.uid,
    fullName: userRecord?.fullName ?? fullName,
    email,
    role: synced.role,
    authMethod: 'GitHub OAuth',
    ipAddress: extractClientIp(params.req),
    userAgent: params.req.headers['user-agent'],
  }).catch(() => undefined);

  return {
    token: sessionToken,
    user: formatPublicUserDto(
      userRecord,
      {
        uid: synced.uid,
        email,
        fullName: userRecord?.fullName ?? fullName,
        role: synced.role,
      },
      authRow
    ),
  };
}

let cachedSupabaseJwks: {
  url: string;
  keys: Array<Record<string, unknown> & { kid?: string; alg?: string; kty?: string }>;
  expiresAt: number;
} | null = null;

async function fetchSupabaseJwks(
  supabaseUrl: string,
  forceRefresh = false
): Promise<Array<Record<string, unknown> & { kid?: string; alg?: string; kty?: string }>> {
  const jwksUrl = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
  if (
    !forceRefresh &&
    cachedSupabaseJwks &&
    cachedSupabaseJwks.url === jwksUrl &&
    Date.now() < cachedSupabaseJwks.expiresAt
  ) {
    return cachedSupabaseJwks.keys;
  }

  const res = await fetch(jwksUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch Supabase JWKS (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    keys?: Array<Record<string, unknown> & { kid?: string; alg?: string; kty?: string }>;
  };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedSupabaseJwks = {
    url: jwksUrl,
    keys,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };
  return keys;
}

async function verifySupabaseOAuthJwt(
  accessToken: string,
  supabaseUrl: string
): Promise<{
  sub: string;
  email: string;
  fullName: string;
  githubId: string | null;
  githubUsername: string | null;
  avatarUrl: string | null;
}> {
  const parts = accessToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Supabase authentication token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    throw new Error('Malformed Supabase authentication token.');
  }

  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    sub?: string;
    aud?: string | string[];
    exp?: number;
    email?: string;
    app_metadata?: { provider?: string; providers?: string[] };
    user_metadata?: {
      sub?: string;
      provider_id?: string;
      email?: string;
      email_verified?: boolean;
      full_name?: string;
      name?: string;
      user_name?: string;
      preferred_username?: string;
      avatar_url?: string;
    };
  };

  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Unable to decode Supabase authentication token.');
  }

  const expectedIss = `${supabaseUrl}/auth/v1`;
  if (!payload.iss || payload.iss.replace(/\/+$/, '') !== expectedIss) {
    throw new Error('Supabase token issuer mismatch.');
  }

  if (!payload.exp || Number(payload.exp) * 1000 <= Date.now()) {
    throw new Error('Supabase authentication session has expired. Please try again.');
  }

  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.includes('authenticated')) {
    throw new Error('Supabase token audience is invalid.');
  }

  let keys = await fetchSupabaseJwks(supabaseUrl, false);
  let matchedJwk = keys.find((k) => (!header.kid || k.kid === header.kid));
  if (!matchedJwk && header.kid) {
    keys = await fetchSupabaseJwks(supabaseUrl, true);
    matchedJwk = keys.find((k) => k.kid === header.kid);
  }
  if (!matchedJwk) {
    throw new Error('Matching Supabase signing key was not found.');
  }

  const publicKey = crypto.createPublicKey({
    key: matchedJwk as crypto.JsonWebKey,
    format: 'jwk',
  });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(sigB64, 'base64url');

  let signatureValid = false;
  if (header.alg === 'ES256') {
    signatureValid = crypto.verify(
      'sha256',
      signingInput,
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      signature
    );
  } else if (header.alg === 'RS256') {
    signatureValid = crypto.verify('sha256', signingInput, publicKey, signature);
  } else {
    throw new Error(`Unsupported Supabase token signing algorithm (${header.alg || 'unknown'}).`);
  }

  if (!signatureValid) {
    throw new Error('Supabase token signature verification failed.');
  }

  const meta = payload.user_metadata ?? {};
  const email = (payload.email || meta.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error(
      'Akaunti yako ya GitHub haina barua pepe iliyothibitishwa. Tafadhali weka barua pepe kwenye GitHub kisha ujaribu tena.'
    );
  }
  if (meta.email_verified === false) {
    throw new Error('Barua pepe ya akaunti yako haijathibitishwa bado.');
  }

  const githubId =
    (typeof meta.provider_id === 'string' && meta.provider_id.trim()) ||
    (typeof meta.sub === 'string' && meta.sub.trim()) ||
    null;
  const githubUsername =
    (typeof meta.user_name === 'string' && meta.user_name.trim()) ||
    (typeof meta.preferred_username === 'string' && meta.preferred_username.trim()) ||
    null;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    githubUsername ||
    email.split('@')[0];
  const avatarUrl =
    typeof meta.avatar_url === 'string' && meta.avatar_url.startsWith('https://')
      ? meta.avatar_url
      : null;

  return {
    sub: payload.sub || githubId || email,
    email,
    fullName,
    githubId,
    githubUsername,
    avatarUrl,
  };
}

/**
 * GET /api/auth/github/url
 * Returns either Direct GitHub OAuth URL or Supabase GitHub OAuth URL,
 * dynamically anchored to the active hosted/configured domain (never forced to localhost).
 */
publicAuthRouter.get('/github/url', async (req, res) => {
  try {
    const authCfg = await resolveGitHubAuthConfig();
    const { origin, redirectUri, supabaseRedirectUri } = await resolveGitHubCallbackUri(req);

    if (authCfg.mode === 'direct_github') {
      const state = issueGitHubStateToken({ origin, redirectUri });
      const params = new URLSearchParams({
        client_id: authCfg.clientId,
        redirect_uri: redirectUri,
        scope: 'read:user user:email',
        state,
      });

      res.json({
        url: `https://github.com/login/oauth/authorize?${params.toString()}`,
        redirectUri,
        mode: 'direct_github',
      });
      return;
    }

    if (authCfg.supabaseUrl) {
      const params = new URLSearchParams({
        provider: 'github',
        redirect_to: supabaseRedirectUri,
        scopes: 'read:user user:email',
      });

      res.json({
        url: `${authCfg.supabaseUrl}/auth/v1/authorize?${params.toString()}`,
        redirectUri: supabaseRedirectUri,
        mode: 'supabase_oauth',
      });
      return;
    }

    res.status(400).json({
      error:
        'GitHub OAuth haijawashwa bado: weka GITHUB_CLIENT_ID & GITHUB_OAUTH_SECRET au SUPABASE_URL kwenye Secrets / .env za seva.',
    });
  } catch (err) {
    console.error('[GitHub OAuth URL Error]', err);
    res.status(500).json({ error: 'Failed to prepare GitHub sign-in URL.' });
  }
});

/**
 * GET /api/auth/github/supabase-callback (and trailing slash)
 * Handles Supabase OAuth redirect (#access_token=... or ?error=...) inside the popup,
 * verifies the Supabase JWT via POST /api/auth/supabase-verify, and notifies window.opener.
 */
publicAuthRouter.get(['/github/supabase-callback', '/github/supabase-callback/'], (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Completing GitHub Sign-In</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #070B14; color: #F8FAFC; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { padding: 24px 28px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.12); background: #0D1322; max-width: 400px; text-align: center; }
    p { font-size: 14px; color: #CBD5E1; margin: 8px 0 0; }
  </style>
</head>
<body>
  <div class="card">
    <strong id="title">SELVIX GitHub Sign-In</strong>
    <p id="status">Inathibitisha akaunti yako ya GitHub...</p>
  </div>
  <script>
    (function() {
      var hashStr = (window.location.hash || '').replace(/^#/, '');
      var searchStr = (window.location.search || '').replace(/^\\?/, '');
      var hashParams = new URLSearchParams(hashStr);
      var queryParams = new URLSearchParams(searchStr);

      function notifyAndClose(payload) {
        try {
          if (window.opener) {
            try {
              window.opener.postMessage(payload, window.location.origin);
            } catch (e) {
              window.opener.postMessage(payload, '*');
            }
            window.close();
            return;
          }
        } catch (e) {}
        if (payload.type === 'SELVIX_GITHUB_AUTH_SUCCESS') {
          window.location.replace('/');
        }
      }

      var errMsg =
        hashParams.get('error_description') ||
        queryParams.get('error_description') ||
        hashParams.get('error') ||
        queryParams.get('error');
      if (errMsg) {
        document.getElementById('status').textContent = errMsg;
        notifyAndClose({ type: 'SELVIX_GITHUB_AUTH_ERROR', error: errMsg });
        return;
      }

      var accessToken = hashParams.get('access_token') || queryParams.get('access_token') || '';
      if (!accessToken) {
        var missingMsg = 'GitHub sign-in did not return an authentication token. Check Supabase Redirect URLs for this domain.';
        document.getElementById('status').textContent = missingMsg;
        notifyAndClose({ type: 'SELVIX_GITHUB_AUTH_ERROR', error: missingMsg });
        return;
      }

      fetch('/api/auth/supabase-verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + accessToken
        },
        body: JSON.stringify({ accessToken: accessToken })
      })
        .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
        .then(function(res) {
          if (!res.ok || !res.data || !res.data.token || !res.data.user) {
            var msg = (res.data && res.data.error) || 'Failed to verify GitHub session.';
            document.getElementById('status').textContent = msg;
            notifyAndClose({ type: 'SELVIX_GITHUB_AUTH_ERROR', error: msg });
            return;
          }
          document.getElementById('status').textContent = 'Imefanikiwa! Inaingia...';
          notifyAndClose({
            type: 'SELVIX_GITHUB_AUTH_SUCCESS',
            token: res.data.token,
            user: res.data.user
          });
        })
        .catch(function() {
          var netErr = 'Imeshindwa kuwasiliana na seva kuthibitisha GitHub.';
          document.getElementById('status').textContent = netErr;
          notifyAndClose({ type: 'SELVIX_GITHUB_AUTH_ERROR', error: netErr });
        });
    })();
  </script>
</body>
</html>`);
});

/**
 * POST /api/auth/supabase-verify
 * Verifies a Supabase Auth JWT from GitHub OAuth against the project's JWKS,
 * syncs the PostgreSQL workspace account, and issues a Selvix public session cookie + token.
 */
publicAuthRouter.post('/supabase-verify', async (req, res) => {
  const authHeader = req.headers.authorization;
  const accessToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : typeof req.body?.accessToken === 'string'
      ? req.body.accessToken.trim()
      : '';

  if (!accessToken) {
    res.status(401).json({ error: 'Missing Supabase authentication token.' });
    return;
  }

  try {
    const authCfg = await resolveGitHubAuthConfig();
    const verified = await verifySupabaseOAuthJwt(accessToken, authCfg.supabaseUrl);
    const reqOrigin = getRequestPublicOrigin(req) || undefined;
    const candidateUid = verified.githubId ? `gh_${verified.githubId}` : `sb_${verified.sub}`;

    const sessionResult = await syncAndIssueGitHubStyleSession({
      req,
      res,
      candidateUid,
      email: verified.email,
      fullName: verified.fullName,
      githubId: verified.githubId,
      githubUsername: verified.githubUsername,
      avatarUrl: verified.avatarUrl,
      studioOrigin: reqOrigin,
    });

    res.json({
      ok: true,
      token: sessionResult.token,
      user: sessionResult.user,
    });
  } catch (err) {
    console.error('[Supabase GitHub Verify Error]', err);
    res.status(401).json({
      error:
        err instanceof Error
          ? err.message
          : 'Imeshindwa kuthibitisha kuingia kupitia GitHub.',
    });
  }
});

/**
 * GET /api/auth/github/callback (and trailing slash)
 * Exchanges GitHub OAuth code, fetches user & verified email, creates/syncs user in PostgreSQL,
 * sends welcome email on first signup, and closes popup via window.opener.postMessage.
 */
async function handleGitHubOAuthCallback(req: Request, res: Response): Promise<void> {
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
  const oauthErrorDesc =
    typeof req.query.error_description === 'string' ? req.query.error_description : '';
  if (oauthError) {
    res.send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_ERROR',
          error: oauthErrorDesc || `GitHub authorization cancelled (${oauthError}).`,
        },
        'GitHub Sign-In Cancelled'
      )
    );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const stateParam = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  const parsedState = stateParam ? verifyGitHubStateToken(stateParam) : null;

  if (!code || !parsedState) {
    res.status(400).send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_ERROR',
          error: 'Invalid or expired GitHub OAuth state. Please try signing in again.',
        },
        'GitHub Sign-In Failed'
      )
    );
    return;
  }

  try {
    const authCfg = await resolveGitHubAuthConfig();
    if (authCfg.mode !== 'direct_github' || !authCfg.clientId || !authCfg.clientSecret) {
      res.status(500).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GITHUB_AUTH_ERROR',
            error: 'GitHub OAuth credentials are not configured on the server.',
          },
          'GitHub Sign-In Failed',
          parsedState.origin
        )
      );
      return;
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: authCfg.clientId,
        client_secret: authCfg.clientSecret,
        code,
        redirect_uri: parsedState.redirectUri,
      }),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      res.status(400).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GITHUB_AUTH_ERROR',
            error:
              tokenJson.error_description ||
              tokenJson.error ||
              'Failed to exchange GitHub authorization code.',
          },
          'GitHub Sign-In Failed',
          parsedState.origin
        )
      );
      return;
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'SELVIX-AI-BUILDER',
    };

    const [ghUserRes, ghEmailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders }),
      fetch('https://api.github.com/user/emails', { headers: ghHeaders }),
    ]);

    if (!ghUserRes.ok) {
      res.status(400).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GITHUB_AUTH_ERROR',
            error: 'Could not read your GitHub profile.',
          },
          'GitHub Sign-In Failed',
          parsedState.origin
        )
      );
      return;
    }

    const ghUser = (await ghUserRes.json()) as {
      id: number | string;
      login: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
    };

    const ghEmails = ghEmailsRes.ok
      ? ((await ghEmailsRes.json().catch(() => [])) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>)
      : [];

    const primaryVerifiedEmail =
      ghEmails.find((e) => e.primary && e.verified)?.email ||
      ghEmails.find((e) => e.verified)?.email ||
      (ghUser.email && ghUser.email.includes('@') ? ghUser.email : '');

    if (!primaryVerifiedEmail) {
      res.status(400).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GITHUB_AUTH_ERROR',
            error:
              'Akaunti yako ya GitHub haina barua pepe iliyothibitishwa. Tafadhali thibitisha barua pepe yako kwenye GitHub kisha ujaribu tena.',
          },
          'Email Required',
          parsedState.origin
        )
      );
      return;
    }

    const email = primaryVerifiedEmail.trim().toLowerCase();
    const fullName = (ghUser.name || ghUser.login || email.split('@')[0]).trim();
    const candidateUid = `gh_${ghUser.id}`;

    const sessionResult = await syncAndIssueGitHubStyleSession({
      req,
      res,
      candidateUid,
      email,
      fullName,
      githubId: String(ghUser.id),
      githubUsername: ghUser.login,
      avatarUrl: ghUser.avatar_url ?? null,
      studioOrigin: parsedState.origin,
    });

    res.send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_SUCCESS',
          token: sessionResult.token,
          user: sessionResult.user,
        },
        'GitHub Sign-In Successful',
        parsedState.origin
      )
    );
  } catch (err) {
    console.error('[GitHub OAuth Callback Error]', err);
    res.status(500).send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_ERROR',
          error:
            err instanceof Error
              ? err.message
              : 'Imeshindwa kukamilisha kuingia kupitia GitHub. Tafadhali jaribu tena.',
        },
        'GitHub Sign-In Error',
        parsedState.origin
      )
    );
  }
}

publicAuthRouter.get(['/github/callback', '/github/callback/'], handleGitHubOAuthCallback);

/**
 * POST /api/auth/register
 * Normal Email & Password account creation backed by PostgreSQL + automatic Welcome Email.
 */
publicAuthRouter.post('/register', registerIpLimiter, registerDailyLimiter, async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    // Silent bot honeypot rejection
    if (
      (typeof body.website === 'string' && body.website.trim().length > 0) ||
      (typeof body.companyUrl === 'string' && body.companyUrl.trim().length > 0)
    ) {
      res.status(400).json({ error: 'Imeshindwa kufungua akaunti. Tafadhali jaribu tena.' });
      return;
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rawWhatsappPhone =
      typeof body.whatsappPhone === 'string' ? body.whatsappPhone.trim() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Weka anwani sahihi ya barua pepe.' });
      return;
    }
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Weka jina lako kamili (angalau herufi 2).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Nenosiri lazima liwe na angalau herufi 6.' });
      return;
    }

    let normalizedPhone: string | null = null;
    let maskedPhone: string | null = null;
    if (rawWhatsappPhone) {
      normalizedPhone = normalizePhoneNumber(rawWhatsappPhone);
      if (!normalizedPhone) {
        res.status(400).json({
          error: 'Weka namba sahihi ya WhatsApp (mfano: 0750012345 au +255750012345).',
        });
        return;
      }
      maskedPhone = maskPhoneNumber(normalizedPhone);
    }

    const rateKey = `reg:${ipAddress}:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Majaribio mengi mno. Jaribu tena baada ya dakika ${Math.ceil(rate.retryAfterSec / 60)}.`,
      });
      return;
    }

    const existingCheck = await withRlsContext('system', 'system_auth', async (tx) => {
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, email));
      const userRows = await tx.select().from(users).where(eq(users.email, email));
      const phoneRows = normalizedPhone
        ? await tx
            .select({ uid: userAuthAccounts.uid })
            .from(userAuthAccounts)
            .where(eq(userAuthAccounts.phoneNormalized, normalizedPhone))
            .limit(1)
        : [];
      return {
        authRow: authRows[0] ?? null,
        userRow: userRows[0] ?? null,
        phoneRow: phoneRows[0] ?? null,
      };
    });

    if (existingCheck.authRow?.passwordHash || existingCheck.userRow) {
      recordLoginFailure(rateKey);
      res.status(409).json({
        error:
          'Hatuwezi kukamilisha usajili kwa barua pepe hii. Ikiwa tayari una akaunti, tafadhali ingia (Log in) au tumia Umesahau nenosiri.',
      });
      return;
    }

    if (existingCheck.phoneRow) {
      recordLoginFailure(rateKey);
      res.status(409).json({
        error:
          'Namba hii ya WhatsApp tayari imeunganishwa na akaunti nyingine. Tafadhali ingia au tumia namba nyingine.',
      });
      return;
    }

    const uid = `svx_${crypto.randomUUID().replace(/-/g, '')}`;
    const passwordHash = hashPassword(password);

    const synced = await syncUserWithDefaultRole({
      uid,
      email,
      fullName,
      workspaceName: `${fullName.split(' ')[0]} Studio`,
      allowOwnerBootstrap: false,
    });

    const initialProviders = normalizedPhone ? ['email', 'whatsapp'] : ['email'];
    const { userRecord, authRow } = await withRlsContext(synced.uid, 'system_auth', async (tx) => {
      const savedAuth = await tx
        .insert(userAuthAccounts)
        .values({
          uid: synced.uid,
          email,
          passwordHash,
          authProvidersJson: initialProviders,
          emailVerified: false,
          phoneNormalized: normalizedPhone,
          phoneMasked: maskedPhone,
          phoneVerified: false,
          whatsappOtpEnabled: Boolean(normalizedPhone),
        })
        .onConflictDoUpdate({
          target: userAuthAccounts.email,
          set: {
            uid: synced.uid,
            passwordHash,
            authProvidersJson: initialProviders,
            ...(normalizedPhone
              ? {
                  phoneNormalized: normalizedPhone,
                  phoneMasked: maskedPhone,
                  whatsappOtpEnabled: true,
                }
              : {}),
            updatedAt: new Date(),
          },
        })
        .returning();
      const rows = await tx.select().from(users).where(eq(users.uid, synced.uid));
      return {
        userRecord: rows[0] ?? null,
        authRow: savedAuth[0] ?? null,
      };
    });

    void ensureWelcomeNotificationForUser({
      uid: synced.uid,
      fullName,
    });

    // Generate a single 6-digit verification OTP code and send to BOTH Email & WhatsApp
    const verifyOtpCode = generateNumericOtp(6);
    const verifyGroupId = generateChallengeGroupId();
    const verifyExpiryMinutes = 10;
    const maskedEmail = maskEmailAddress(email);
    const userAgent = String(req.headers['user-agent'] || '');

    const { challengeId: emailVerifyChallengeId } = await createOtpChallenge({
      challengeGroupId: verifyGroupId,
      userUid: synced.uid,
      purpose: 'user_register',
      channel: 'email',
      destinationNormalized: email,
      destinationMasked: maskedEmail,
      otpCode: verifyOtpCode,
      expiryMinutes: verifyExpiryMinutes,
      maxAttempts: 5,
      metadata: {
        uid: synced.uid,
        hasPhone: Boolean(normalizedPhone),
        phoneNormalized: normalizedPhone,
      },
      ipAddress,
      userAgent,
    });

    let waVerifyChallengeId: string | null = null;
    if (normalizedPhone && maskedPhone) {
      const waCreated = await createOtpChallenge({
        challengeGroupId: verifyGroupId,
        userUid: synced.uid,
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: normalizedPhone,
        destinationMasked: maskedPhone,
        otpCode: verifyOtpCode,
        expiryMinutes: verifyExpiryMinutes,
        maxAttempts: 5,
        metadata: { uid: synced.uid, email },
        ipAddress,
        userAgent,
      });
      waVerifyChallengeId = waCreated.challengeId;
    }

    const emailVerifyPromise = sendSignupVerificationOtpEmail({
      toEmail: email,
      fullName,
      otpCode: verifyOtpCode,
      expiresMinutes: verifyExpiryMinutes,
      whatsappMasked: maskedPhone,
    })
      .then(async (mailRes) => {
        await recordOtpDeliveryLog({
          challengeId: emailVerifyChallengeId,
          provider: 'email',
          destinationMasked: maskedEmail,
          purpose: 'user_register',
          status: mailRes.sent ? 'sent' : 'failed',
          errorSummary: mailRes.sent ? null : 'Email verification dispatch failed.',
        });
        return mailRes;
      })
      .catch(() => ({ sent: false, configured: false, provider: 'none' as const }));

    const waVerifyPromise =
      normalizedPhone && waVerifyChallengeId
        ? sendNextSmsOtp({
            toPhone: normalizedPhone,
            otpCode: verifyOtpCode,
            purpose: 'user_register',
            challengeId: waVerifyChallengeId,
          }).catch(() => ({ ok: false }))
        : Promise.resolve({ ok: false });

    // Send welcome email asynchronously without delaying OTP delivery
    void sendWelcomeEmail({
      toEmail: email,
      fullName,
      loginProvider: 'email',
    })
      .then(async (mailRes) => {
        if (mailRes.sent) {
          await withRlsContext(synced.uid, 'system_auth', async (tx) => {
            await tx
              .update(userAuthAccounts)
              .set({ welcomeEmailSentAt: new Date() })
              .where(eq(userAuthAccounts.email, email));
          }).catch(() => {});
        }
      })
      .catch(() => {});

    const [mailRes, waRes] = await Promise.all([
      Promise.race([
        emailVerifyPromise,
        new Promise<{ sent: boolean; configured: boolean; provider: 'none' }>((resolve) =>
          setTimeout(() => resolve({ sent: true, configured: true, provider: 'none' }), 2500)
        ),
      ]),
      Promise.race([
        waVerifyPromise,
        new Promise<{ ok: boolean }>((resolve) =>
          setTimeout(() => resolve({ ok: false }), 6000)
        ),
      ]),
    ]);

    const token = issuePublicSessionToken({
      uid: synced.uid,
      email,
      role: synced.role,
      provider: 'email',
    });
    setPublicSessionCookie(req, res, token);
    void notifySuperAdminUserLogin({
      uid: synced.uid,
      fullName: typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : email.split('@')[0],
      email,
      role: synced.role,
      authMethod: 'Email Registration',
      ipAddress,
      userAgent: req.headers['user-agent'],
    }).catch(() => undefined);

    res.status(201).json({
      ok: true,
      token,
      emailSent: mailRes.sent,
      emailConfigured: mailRes.configured,
      verification: {
        required: true,
        emailSent: mailRes.sent,
        whatsappSent: Boolean(waRes.ok),
        maskedEmail,
        maskedPhone,
        expiresInMinutes: verifyExpiryMinutes,
        resendCooldownSeconds: 60,
      },
      user: formatPublicUserDto(
        userRecord,
        {
          uid: synced.uid,
          email,
          fullName,
          role: synced.role,
        },
        authRow
      ),
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Public Register', err);
      res.status(503).json({ error: 'Database temporarily unavailable. Please try again later.' });
      return;
    }
    console.error('[Public Register Error]', err);
    res.status(500).json({ error: 'Imeshindwa kufungua akaunti. Tafadhali jaribu tena.' });
  }
});

/**
 * POST /api/auth/register/verify-otp
 * Verifies the 6-digit signup code sent to Email & WhatsApp, marking both verified atomically.
 */
publicAuthRouter.post('/register/verify-otp', otpVerifyIpLimiter, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const otpCode = typeof body.otpCode === 'string' ? body.otpCode.replace(/\D/g, '') : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Weka anwani sahihi ya barua pepe.' });
      return;
    }
    if (!/^\d{6}$/.test(otpCode)) {
      res.status(400).json({ error: 'Weka code sahihi yenye tarakimu 6.' });
      return;
    }

    const result = await verifyAndConsumeOtpChallenge({
      purpose: 'user_register',
      channel: 'email',
      destinationNormalized: email,
      otpCode,
    });

    if (!result.ok) {
      const errorMsg =
        result.reason === 'expired'
          ? 'Code ya OTP imeisha muda wake. Bonyeza Tuma tena.'
          : result.reason === 'locked'
            ? 'Majaribio mengi yamekosewa. Omba OTP mpya.'
            : 'Code ya OTP si sahihi. Hakikisha na ujaribu tena.';
      res.status(400).json({ error: errorMsg });
      return;
    }

    const phoneNormalized =
      typeof result.metadata?.phoneNormalized === 'string' && result.metadata.phoneNormalized
        ? result.metadata.phoneNormalized
        : null;

    if (phoneNormalized) {
      await invalidatePreviousChallengesForDestination({
        purpose: 'user_register',
        channel: 'whatsapp',
        destinationNormalized: phoneNormalized,
      }).catch(() => {});
    }

    const updated = await withRlsContext('system', 'system_auth', async (tx) => {
      const authRows = await tx
        .update(userAuthAccounts)
        .set({
          emailVerified: true,
          ...(phoneNormalized ? { phoneVerified: true, whatsappOtpEnabled: true } : {}),
          updatedAt: new Date(),
        })
        .where(eq(userAuthAccounts.email, email))
        .returning();
      const authRow = authRows[0] ?? null;
      const userRows = authRow
        ? await tx.select().from(users).where(eq(users.uid, authRow.uid)).limit(1)
        : [];
      const userRecord = userRows[0] ?? null;
      const roleRows = userRecord
        ? await tx
            .select({ role: userRoles.role })
            .from(userRoles)
            .where(eq(userRoles.userId, userRecord.id))
            .limit(1)
        : [];
      return {
        authRow,
        userRecord,
        role: roleRows[0]?.role || 'user',
      };
    });

    if (!updated.authRow || !updated.userRecord) {
      res.status(404).json({ error: 'Akaunti haikupatikana.' });
      return;
    }

    const token = issuePublicSessionToken({
      uid: updated.userRecord.uid,
      email: updated.userRecord.email,
      role: updated.role,
      provider: 'email',
    });
    setPublicSessionCookie(req, res, token);
    void notifySuperAdminUserLogin({
      uid: updated.userRecord.uid,
      fullName: updated.userRecord.fullName,
      email: updated.userRecord.email,
      role: updated.role,
      authMethod: 'Email Verification Sign-In',
      ipAddress: extractClientIp(req),
      userAgent: req.headers['user-agent'],
    }).catch(() => undefined);

    res.status(200).json({
      ok: true,
      token,
      user: formatPublicUserDto(
        updated.userRecord,
        {
          uid: updated.userRecord.uid,
          email: updated.userRecord.email,
          fullName: updated.userRecord.fullName,
          role: updated.role,
        },
        updated.authRow
      ),
    });
  } catch (err) {
    console.error('[Register Verify OTP Error]', err);
    res.status(500).json({ error: 'Imeshindikana kuthibitisha code. Jaribu tena.' });
  }
});

/**
 * POST /api/auth/register/resend-otp
 * Re-sends a fresh 6-digit verification code to both Email & saved WhatsApp number with cooldown.
 */
publicAuthRouter.post(
  '/register/resend-otp',
  otpRequestIpLimiter,
  otpRequestEmailLimiter,
  async (req, res) => {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '');
    try {
      const email =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Weka anwani sahihi ya barua pepe.' });
        return;
      }

      const cooldown = await checkResendCooldown({
        purpose: 'user_register',
        channel: 'email',
        destinationNormalized: email,
        cooldownSec: 60,
      });
      if (!cooldown.allowed) {
        res.status(429).json({
          error: `Subiri sekunde ${cooldown.retryAfterSec} kabla ya kutuma tena OTP.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
        return;
      }

      const account = await withRlsContext('system', 'system_auth', async (tx) => {
        const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, email)).limit(1);
        const userRows = await tx.select().from(users).where(eq(users.email, email)).limit(1);
        return { authRow: authRows[0] ?? null, userRow: userRows[0] ?? null };
      });

      if (!account.authRow || !account.userRow || account.authRow.emailVerified) {
        res.json({
          ok: true,
          emailSent: true,
          whatsappSent: false,
          resendCooldownSeconds: 60,
          message: 'Kama akaunti inasubiri uthibitisho, code mpya imetumwa kwenye Email na WhatsApp.',
        });
        return;
      }

      await invalidatePreviousChallengesForDestination({
        purpose: 'user_register',
        channel: 'email',
        destinationNormalized: email,
      });
      if (account.authRow.phoneNormalized) {
        await invalidatePreviousChallengesForDestination({
          purpose: 'user_register',
          channel: 'whatsapp',
          destinationNormalized: account.authRow.phoneNormalized,
        });
      }

      const otpCode = generateNumericOtp(6);
      const groupId = generateChallengeGroupId();
      const maskedEmail = maskEmailAddress(email);
      const maskedPhone = account.authRow.phoneMasked || (account.authRow.phoneNormalized ? maskPhoneNumber(account.authRow.phoneNormalized) : null);

      const { challengeId: emailChId } = await createOtpChallenge({
        challengeGroupId: groupId,
        userUid: account.userRow.uid,
        purpose: 'user_register',
        channel: 'email',
        destinationNormalized: email,
        destinationMasked: maskedEmail,
        otpCode,
        expiryMinutes: 10,
        metadata: {
          uid: account.userRow.uid,
          phoneNormalized: account.authRow.phoneNormalized || null,
        },
        ipAddress,
        userAgent,
      });

      const mailRes = await sendSignupVerificationOtpEmail({
        toEmail: email,
        fullName: account.userRow.fullName,
        otpCode,
        expiresMinutes: 10,
        whatsappMasked: maskedPhone,
      }).catch(() => ({ sent: false }));

      await recordOtpDeliveryLog({
        challengeId: emailChId,
        provider: 'email',
        destinationMasked: maskedEmail,
        purpose: 'user_register_resend',
        status: mailRes.sent ? 'sent' : 'failed',
      });

      let whatsappSent = false;
      if (account.authRow.phoneNormalized) {
        const { challengeId: waChId } = await createOtpChallenge({
          challengeGroupId: groupId,
          userUid: account.userRow.uid,
          purpose: 'user_register',
          channel: 'whatsapp',
          destinationNormalized: account.authRow.phoneNormalized,
          destinationMasked: maskedPhone || '***',
          otpCode,
          expiryMinutes: 10,
          metadata: { uid: account.userRow.uid, email },
          ipAddress,
          userAgent,
        });
        const waRes = await sendNextSmsOtp({
          toPhone: account.authRow.phoneNormalized,
          otpCode,
          purpose: 'user_register_resend',
          challengeId: waChId,
        }).catch(() => ({ ok: false }));
        whatsappSent = Boolean(waRes.ok);
      }

      res.json({
        ok: true,
        emailSent: Boolean(mailRes.sent),
        whatsappSent,
        maskedEmail,
        maskedPhone,
        resendCooldownSeconds: 60,
        message: 'Code mpya imetumwa kwenye Email na WhatsApp yako (kama imeunganishwa).',
      });
    } catch (err) {
      console.error('[Register Resend OTP Error]', err);
      res.status(500).json({ error: 'Imeshindikana kutuma tena OTP.' });
    }
  }
);

/**
 * POST /api/auth/login
 * Verifies email & password against PostgreSQL user_auth_accounts (with Firebase legacy fallback signal).
 */
publicAuthRouter.post('/login', loginIpLimiter, async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Weka barua pepe na nenosiri.' });
      return;
    }

    const rateKey = `pub:${ipAddress}:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      void recordSecurityEvent({
        email,
        eventType: 'rate_limit',
        ipAddress,
        userAgent: req.headers['user-agent'],
      });
      void notifySuperAdminSuspiciousLogin({
        email,
        reason: 'Repeated failed public login attempts triggered rate limit.',
        authMethod: 'Email & Password Login',
        ipAddress,
        userAgent: req.headers['user-agent'],
        severity: 'high',
      }).catch(() => undefined);
      res.status(429).json({
        error: `Majaribio mengi yameshindikana. Jaribu tena baada ya dakika ${Math.ceil(rate.retryAfterSec / 60)}.`,
      });
      return;
    }

    const authRow = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(userAuthAccounts)
        .where(eq(userAuthAccounts.email, email));
      return rows[0] ?? null;
    });

    if (!authRow || !authRow.passwordHash) {
      // Allow seamless fallback for legacy Firebase-only email/password accounts
      try {
        const fbUser = await adminAuth.getUserByEmail(email);
        if (fbUser && fbUser.providerData.some((p) => p.providerId === 'password')) {
          res.status(404).json({
            code: 'USE_FIREBASE_FALLBACK',
            error: 'Use legacy Firebase credential check.',
          });
          return;
        }
      } catch {
        // Not in Firebase either
      }
      recordLoginFailure(rateKey);
      res.status(401).json({
        error: 'Barua pepe au nenosiri si sahihi. Hakikisha taarifa zako na ujaribu tena.',
      });
      return;
    }

    if (!verifyPassword(password, authRow.passwordHash)) {
      recordLoginFailure(rateKey);
      void recordSecurityEvent({
        userUid: authRow.uid,
        email,
        eventType: 'login_failed',
        ipAddress,
        userAgent: req.headers['user-agent'],
      });
      res.status(401).json({
        error: 'Barua pepe au nenosiri si sahihi. Hakikisha taarifa zako na ujaribu tena.',
      });
      return;
    }

    resetLoginFailures(rateKey);

    const userRow = await withRlsContext(authRow.uid, 'system_auth', async (tx) => {
      const rows = await tx.select().from(users).where(eq(users.email, email));
      return rows[0] ?? null;
    });

    if (userRow?.status === 'suspended') {
      res.status(403).json({
        error: 'Akaunti yako imesitishwa kwa muda. Wasiliana na msaada wa Selvix.',
      });
      return;
    }

    const synced = await syncUserWithDefaultRole({
      uid: userRow?.uid ?? authRow.uid,
      email,
      fullName: userRow?.fullName ?? email.split('@')[0],
      allowOwnerBootstrap: false,
    });

    const token = issuePublicSessionToken({
      uid: synced.uid,
      email,
      role: synced.role,
      provider: 'email',
    });
    setPublicSessionCookie(req, res, token);
    void recordSecurityEvent({
      userUid: synced.uid,
      email,
      eventType: 'login_success',
      ipAddress,
      userAgent: req.headers['user-agent'],
      details: { authMethod: 'email_password' },
    });
    void notifySuperAdminUserLogin({
      uid: synced.uid,
      fullName: userRow?.fullName ?? email.split('@')[0],
      email,
      role: synced.role,
      authMethod: 'Email & Password',
      ipAddress,
      userAgent: req.headers['user-agent'],
    }).catch(() => undefined);

    res.json({
      ok: true,
      token,
      user: formatPublicUserDto(
        userRow,
        {
          uid: synced.uid,
          email,
          fullName: userRow?.fullName ?? email.split('@')[0],
          role: synced.role,
        },
        authRow
      ),
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Public Login', err);
      res.status(503).json({ error: 'Database temporarily unavailable. Please try again later.' });
      return;
    }
    console.error('[Public Login Error]', err);
    res.status(500).json({ error: 'Hitilafu ya kuingia. Tafadhali jaribu tena.' });
  }
});

/**
 * POST /api/auth/forgot-password/request-otp
 * Generates a 6-digit numeric OTP, stores its SHA-256 hash + 15-min expiry in PostgreSQL,
 * and sends it to the user's email.
 */
publicAuthRouter.post(
  '/forgot-password/request-otp',
  otpRequestIpLimiter,
  otpRequestEmailLimiter,
  async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Weka anwani sahihi ya barua pepe.' });
      return;
    }

    const rateKey = `otp-req:${ipAddress}:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Umeomba OTP mara nyingi mno. Subiri dakika ${Math.ceil(rate.retryAfterSec / 60)}.`,
      });
      return;
    }

    let userRecord = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx.select().from(users).where(eq(users.email, email));
      return rows[0] ?? null;
    });

    // Sync Firebase-only user into PostgreSQL so they can reset via OTP too
    if (!userRecord) {
      try {
        const fbUser = await adminAuth.getUserByEmail(email);
        if (fbUser) {
          await syncUserWithDefaultRole({
            uid: fbUser.uid,
            email,
            fullName: fbUser.displayName || email.split('@')[0],
            allowOwnerBootstrap: false,
          });
          userRecord = await withRlsContext(fbUser.uid, 'system_auth', async (tx) => {
            const rows = await tx.select().from(users).where(eq(users.email, email));
            return rows[0] ?? null;
          });
        }
      } catch {
        // User does not exist in Firebase either
      }
    }

    if (!userRecord) {
      // Do not reveal account absence; return the exact same response shape & wording
      res.json({
        ok: true,
        emailSent: true,
        emailConfigured: true,
        expiresInMinutes: 15,
        message:
          'Kama barua pepe hii imesajiliwa, namba ya OTP yenye tarakimu 6 imetumwa. Angalia Inbox au Spam.',
      });
      return;
    }

    const authAccount = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select({
          phoneNormalized: userAuthAccounts.phoneNormalized,
          phoneMasked: userAuthAccounts.phoneMasked,
        })
        .from(userAuthAccounts)
        .where(eq(userAuthAccounts.email, email))
        .limit(1);
      return rows[0] ?? null;
    });

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashSessionToken(`svx-otp:${email}:${otpCode}`);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await withRlsContext('system', 'system_auth', async (tx) => {
      // Invalidate previous active OTPs for this email
      await tx
        .update(passwordResetOtps)
        .set({ usedAt: new Date() })
        .where(and(eq(passwordResetOtps.email, email), isNull(passwordResetOtps.usedAt)));

      await tx.insert(passwordResetOtps).values({
        email,
        otpHash,
        attempts: 0,
        expiresAt,
      });
    });

    const mailPromise = sendPasswordResetOtpEmail({
      toEmail: email,
      fullName: userRecord.fullName,
      otpCode,
      expiresMinutes: 15,
    });

    // Also deliver the same 6-digit reset OTP via active NextSMS channel (SMS or WhatsApp)
    const waPromise = authAccount?.phoneNormalized
      ? sendNextSmsOtp({
          toPhone: authAccount.phoneNormalized,
          otpCode,
          purpose: 'user_reset',
        }).catch(() => ({ ok: false }))
      : Promise.resolve({ ok: false });

    const [mailRes] = await Promise.all([mailPromise, waPromise]);

    const genericOtpResponse = {
      ok: true,
      emailSent: true,
      emailConfigured: true,
      expiresInMinutes: 15,
      message:
        'Kama barua pepe hii imesajiliwa, code ya OTP yenye tarakimu 6 imetumwa kwenye Email (na WhatsApp ikiwa imeunganishwa).',
    };

    if (!mailRes.configured) {
      console.warn('[Request OTP] Email provider not configured on server.');
      res.json(genericOtpResponse);
      return;
    }

    if (!mailRes.sent) {
      console.warn('[Request OTP] Email delivery failed (details hidden from client).');
      res.json(genericOtpResponse);
      return;
    }

    res.json(genericOtpResponse);
  } catch (err) {
    console.error('[Request OTP Error]', err);
    res.status(500).json({ error: 'Imeshindwa kuandaa namba ya OTP. Jaribu tena.' });
  }
});

/**
 * POST /api/auth/forgot-password/verify-otp
 * Verifies 6-digit numeric OTP and resets user's password in PostgreSQL (+ Firebase if present).
 */
publicAuthRouter.post(
  '/forgot-password/verify-otp',
  otpVerifyIpLimiter,
  otpVerifyEmailLimiter,
  async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otpCode =
      typeof req.body?.otpCode === 'string' ? req.body.otpCode.replace(/\s+/g, '') : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Weka barua pepe sahihi.' });
      return;
    }
    if (!/^\d{6}$/.test(otpCode)) {
      res.status(400).json({ error: 'Weka namba halali ya OTP yenye tarakimu 6.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Nenosiri jipya lazima liwe na angalau herufi 6.' });
      return;
    }

    const rateKey = `otp-ver:${ipAddress}:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Majaribio mengi mno. Subiri dakika ${Math.ceil(rate.retryAfterSec / 60)}.`,
      });
      return;
    }

    const latestOtp = await withRlsContext('system', 'system_auth', async (tx) => {
      const now = new Date();
      const rows = await tx
        .select()
        .from(passwordResetOtps)
        .where(
          and(
            eq(passwordResetOtps.email, email),
            isNull(passwordResetOtps.usedAt),
            gt(passwordResetOtps.expiresAt, now)
          )
        )
        .orderBy(desc(passwordResetOtps.createdAt))
        .limit(1);
      return rows[0] ?? null;
    });

    if (!latestOtp) {
      recordLoginFailure(rateKey);
      res.status(400).json({
        error: 'Namba ya OTP haipo au muda wake umeisha. Omba OTP mpya.',
      });
      return;
    }

    if (latestOtp.attempts >= 5) {
      res.status(429).json({
        error: 'Umekosea OTP mara 5. Tafadhali omba namba mpya ya OTP.',
      });
      return;
    }

    const candidateHash = hashSessionToken(`svx-otp:${email}:${otpCode}`);
    // Atomic increment BEFORE checking hash so parallel requests cannot bypass the 5-attempt cap
    const attemptReservation = await withRlsContext('system', 'system_auth', async (tx) => {
      const updated = await tx
        .update(passwordResetOtps)
        .set({ attempts: sql`${passwordResetOtps.attempts} + 1` })
        .where(
          and(
            eq(passwordResetOtps.id, latestOtp.id),
            isNull(passwordResetOtps.usedAt),
            lt(passwordResetOtps.attempts, 5)
          )
        )
        .returning({ attempts: passwordResetOtps.attempts, otpHash: passwordResetOtps.otpHash });
      return updated[0] ?? null;
    });

    if (!attemptReservation) {
      recordLoginFailure(rateKey);
      res.status(429).json({
        error: 'Umekosea OTP mara 5. Tafadhali omba namba mpya ya OTP.',
      });
      return;
    }

    if (!constantTimeCompare(candidateHash, attemptReservation.otpHash)) {
      recordLoginFailure(rateKey);
      res.status(400).json({ error: 'Namba ya OTP si sahihi. Hakikisha na ujaribu tena.' });
      return;
    }

    resetLoginFailures(rateKey);
    const nextHash = hashPassword(newPassword);

    const result = await withRlsContext('system', 'system_auth', async (tx) => {
      await tx
        .update(passwordResetOtps)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetOtps.id, latestOtp.id));

      const userRows = await tx.select().from(users).where(eq(users.email, email));
      const userRow = userRows[0];
      if (!userRow) return null;

      const existingAuthRows = await tx
        .select()
        .from(userAuthAccounts)
        .where(eq(userAuthAccounts.email, email));
      const existingAuth = existingAuthRows[0];
      const providers = new Set<string>(existingAuth?.authProvidersJson ?? []);
      providers.add('email');

      let savedAuthRow: typeof userAuthAccounts.$inferSelect | null = existingAuth ?? null;
      if (existingAuth) {
        const updatedAuth = await tx
          .update(userAuthAccounts)
          .set({
            uid: userRow.uid,
            passwordHash: nextHash,
            authProvidersJson: Array.from(providers),
            emailVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(userAuthAccounts.id, existingAuth.id))
          .returning();
        savedAuthRow = updatedAuth[0] ?? existingAuth;
      } else {
        const insertedAuth = await tx
          .insert(userAuthAccounts)
          .values({
            uid: userRow.uid,
            email,
            passwordHash: nextHash,
            authProvidersJson: Array.from(providers),
            emailVerified: true,
          })
          .returning();
        savedAuthRow = insertedAuth[0] ?? null;
      }

      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, userRow.id));
      return {
        userRow,
        authRow: savedAuthRow,
        role: roleRows[0]?.role ?? 'user',
      };
    });

    if (!result) {
      res.status(404).json({ error: 'Akaunti haijapatikana.' });
      return;
    }

    // Keep Firebase password in sync if a Firebase Auth user exists for this email
    adminAuth
      .getUserByEmail(email)
      .then((fbUser) => adminAuth.updateUser(fbUser.uid, { password: newPassword }))
      .catch(() => {});

    void sendPasswordChangedEmail({
      toEmail: email,
      fullName: result.userRow.fullName,
    }).catch(() => {});

    const token = issuePublicSessionToken({
      uid: result.userRow.uid,
      email,
      role: result.role,
      provider: 'email',
    });
    setPublicSessionCookie(req, res, token);

    res.json({
      ok: true,
      token,
      user: formatPublicUserDto(
        result.userRow,
        {
          uid: result.userRow.uid,
          email,
          fullName: result.userRow.fullName,
          role: result.role,
        },
        result.authRow
      ),
    });
  } catch (err) {
    console.error('[Verify OTP Error]', err);
    res.status(500).json({ error: 'Imeshindwa kubadilisha nenosiri. Jaribu tena.' });
  }
});

/**
 * GET /api/auth/profile
 * Returns the authenticated user's complete profile, avatar, auth providers, credits, and project count.
 */
publicAuthRouter.get('/profile', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Ingia kwanza ili kuona taarifa za akaunti yako.' });
      return;
    }

    const details = await withRlsContext(identity.uid, 'system_auth', async (tx) => {
      let userRows = await tx.select().from(users).where(eq(users.uid, identity.uid));
      if (!userRows[0] && identity.email) {
        userRows = await tx.select().from(users).where(eq(users.email, identity.email));
      }
      const userRow = userRows[0] ?? null;
      if (!userRow) return null;

      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, userRow.id));
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, userRow.email));
      const projectRows = await tx.select({ id: userProjects.projectId }).from(userProjects).where(eq(userProjects.ownerUid, userRow.uid));

      return {
        userRow,
        role: roleRows[0]?.role ?? 'user',
        authRow: authRows[0] ?? null,
        projectsCount: projectRows.length,
      };
    });

    if (!details) {
      res.status(404).json({ error: 'Taarifa za akaunti hazijapatikana.' });
      return;
    }

    res.json({
      ok: true,
      projectsCount: details.projectsCount,
      user: formatPublicUserDto(
        details.userRow,
        {
          uid: details.userRow.uid,
          email: details.userRow.email,
          fullName: details.userRow.fullName,
          role: details.role,
        },
        details.authRow
      ),
    });
  } catch (err) {
    console.error('[Get Public Profile Error]', err);
    res.status(500).json({ error: 'Imeshindwa kupakia taarifa za akaunti.' });
  }
});

/**
 * PATCH /api/auth/profile
 * Updates authenticated user's fullName, workspaceName, region, and avatar (preset or uploaded photo).
 */
publicAuthRouter.patch('/profile', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Ingia kwanza ili kuhifadhi taarifa za akaunti.' });
      return;
    }
    if (!isTrustedCookieMutation(req, identity.authSource)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : undefined;
    const workspaceName =
      typeof body.workspaceName === 'string'
        ? body.workspaceName.trim().slice(0, 100)
        : undefined;
    const region = typeof body.region === 'string' ? body.region.trim().slice(0, 80) : undefined;

    if (fullName !== undefined && fullName.length < 2) {
      res.status(400).json({ error: 'Jina kamili lazima liwe na angalau herufi 2.' });
      return;
    }
    if (workspaceName !== undefined && workspaceName.length < 2) {
      res.status(400).json({ error: 'Jina la workspace lazima liwe na angalau herufi 2.' });
      return;
    }

    let validatedAvatar: string | null | undefined = undefined;
    if ('avatarUrl' in body) {
      const check = validateAvatarInput(body.avatarUrl);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      validatedAvatar = check.value;
    }

    const updated = await withRlsContext(identity.uid, 'system_auth', async (tx) => {
      let existingRows = await tx.select().from(users).where(eq(users.uid, identity.uid));
      if (!existingRows[0] && identity.email) {
        existingRows = await tx.select().from(users).where(eq(users.email, identity.email));
      }
      const existing = existingRows[0];
      if (!existing) return null;

      const nextUserRows = await tx
        .update(users)
        .set({
          ...(fullName !== undefined ? { fullName } : {}),
          ...(workspaceName !== undefined ? { workspaceName } : {}),
          ...(region !== undefined ? { region: region || 'Africa / Global' } : {}),
          lastActiveAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();

      const nextUser = nextUserRows[0] ?? existing;

      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, nextUser.id));
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, nextUser.email));

      let savedAuth = authRows[0] ?? null;
      if (validatedAvatar !== undefined) {
        if (savedAuth) {
          const updatedAuthRows = await tx
            .update(userAuthAccounts)
            .set({
              uid: nextUser.uid,
              avatarUrl: validatedAvatar,
              updatedAt: new Date(),
            })
            .where(eq(userAuthAccounts.id, savedAuth.id))
            .returning();
          savedAuth = updatedAuthRows[0] ?? savedAuth;
        } else {
          const insertedAuthRows = await tx
            .insert(userAuthAccounts)
            .values({
              uid: nextUser.uid,
              email: nextUser.email,
              authProvidersJson: [],
              avatarUrl: validatedAvatar,
              emailVerified: false,
            })
            .returning();
          savedAuth = insertedAuthRows[0] ?? null;
        }
      }

      return {
        userRow: nextUser,
        role: roleRows[0]?.role ?? 'user',
        authRow: savedAuth,
      };
    });

    if (!updated) {
      res.status(404).json({ error: 'Akaunti haijapatikana.' });
      return;
    }

    res.json({
      ok: true,
      user: formatPublicUserDto(
        updated.userRow,
        {
          uid: updated.userRow.uid,
          email: updated.userRow.email,
          fullName: updated.userRow.fullName,
          role: updated.role,
        },
        updated.authRow
      ),
    });
  } catch (err) {
    console.error('[Update Public Profile Error]', err);
    res.status(500).json({ error: 'Imeshindwa kuhifadhi mabadiliko ya akaunti.' });
  }
});

/**
 * POST /api/auth/change-password
 * Allows signed-in users to change their existing password (verifying currentPassword)
 * or set an initial email password if they registered via Google/GitHub.
 */
publicAuthRouter.post('/change-password', async (req, res) => {
  try {
    const identity = await resolveAuthenticatedPublicUser(req);
    if (!identity) {
      res.status(401).json({ error: 'Ingia kwanza ili kubadili nenosiri lako.' });
      return;
    }
    if (!isTrustedCookieMutation(req, identity.authSource)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword =
      typeof body.confirmPassword === 'string' ? body.confirmPassword : newPassword;

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Nenosiri jipya lazima liwe na angalau herufi 6.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Nenosiri jipya na uthibitisho havilingani.' });
      return;
    }

    const accountState = await withRlsContext(identity.uid, 'system_auth', async (tx) => {
      let userRows = await tx.select().from(users).where(eq(users.uid, identity.uid));
      if (!userRows[0] && identity.email) {
        userRows = await tx.select().from(users).where(eq(users.email, identity.email));
      }
      const userRow = userRows[0] ?? null;
      if (!userRow) return null;
      const authRows = await tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, userRow.email));
      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, userRow.id));
      return {
        userRow,
        authRow: authRows[0] ?? null,
        role: roleRows[0]?.role ?? 'user',
      };
    });

    if (!accountState) {
      res.status(404).json({ error: 'Akaunti haijapatikana.' });
      return;
    }

    if (accountState.authRow?.passwordHash) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Weka nenosiri lako la sasa kwanza.' });
        return;
      }
      if (!verifyPassword(currentPassword, accountState.authRow.passwordHash)) {
        res.status(401).json({ error: 'Nenosiri la sasa uliloweka si sahihi.' });
        return;
      }
    }

    const nextHash = hashPassword(newPassword);
    const providers = new Set<string>(accountState.authRow?.authProvidersJson ?? []);
    providers.add('email');

    const savedAuth = await withRlsContext(
      accountState.userRow.uid,
      'system_auth',
      async (tx) => {
        if (accountState.authRow) {
          const rows = await tx
            .update(userAuthAccounts)
            .set({
              uid: accountState.userRow.uid,
              passwordHash: nextHash,
              authProvidersJson: Array.from(providers),
              updatedAt: new Date(),
            })
            .where(eq(userAuthAccounts.id, accountState.authRow.id))
            .returning();
          return rows[0] ?? accountState.authRow;
        }
        const rows = await tx
          .insert(userAuthAccounts)
          .values({
            uid: accountState.userRow.uid,
            email: accountState.userRow.email,
            passwordHash: nextHash,
            authProvidersJson: Array.from(providers),
            emailVerified: identity.authSource === 'firebase_bearer',
          })
          .returning();
        return rows[0] ?? null;
      }
    );

    // Sync Firebase email/password user if present in Firebase Auth
    adminAuth
      .getUserByEmail(accountState.userRow.email)
      .then((fbUser) => adminAuth.updateUser(fbUser.uid, { password: newPassword }))
      .catch(() => {});

    void sendPasswordChangedEmail({
      toEmail: accountState.userRow.email,
      fullName: accountState.userRow.fullName,
    }).catch(() => {});

    res.json({
      ok: true,
      message: accountState.authRow?.passwordHash
        ? 'Nenosiri limebadilishwa kikamilifu.'
        : 'Nenosiri la akaunti limewekwa kikamilifu.',
      user: formatPublicUserDto(
        accountState.userRow,
        {
          uid: accountState.userRow.uid,
          email: accountState.userRow.email,
          fullName: accountState.userRow.fullName,
          role: accountState.role,
        },
        savedAuth
      ),
    });
  } catch (err) {
    console.error('[Change Public Password Error]', err);
    res.status(500).json({ error: 'Imeshindwa kubadilisha nenosiri. Tafadhali jaribu tena.' });
  }
});

/**
 * GET /api/auth/unsubscribe
 * One-click HMAC-signed unsubscribe landing page for Selvix AI Builder emails.
 */
publicAuthRouter.get('/unsubscribe', async (req, res) => {
  try {
    const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig.trim() : '';
    const domainCfg = await getEffectiveDomainConfig().catch(() => ({
      studioUrl: 'https://builder.selvixtech.online',
      supportEmail: 'support@selvixtech.online',
    }));
    const studioUrl = domainCfg.studioUrl || 'https://builder.selvixtech.online';

    if (!email || !sig || !verifyUnsubscribeToken(email, sig)) {
      res.status(400).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>Invalid Unsubscribe Link — Selvix AI Builder</title>
  </head>
  <body style="margin:0;min-height:100vh;background:#090B10;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;">
    <div style="max-width:440px;width:100%;background:#12151E;border:1px solid #262A36;border-radius:18px;padding:32px;text-align:center;">
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;">Kiungo cha Unsubscribe Si Sahihi</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#94A3B8;">Kiungo hiki hakilingani au kimeharibika. Wasiliana nasi kupitia ${domainCfg.supportEmail}.</p>
      <a href="${studioUrl}" style="display:inline-block;padding:11px 22px;border-radius:10px;background:#2563EB;color:#FFFFFF;font-size:13px;font-weight:600;text-decoration:none;">Rudi Selvix AI Builder</a>
    </div>
  </body>
</html>`);
      return;
    }

    await addUnsubscribedEmail(email);

    const safeEmail = email
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    res.status(200).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>Unsubscribed — Selvix AI Builder</title>
  </head>
  <body style="margin:0;min-height:100vh;background:#090B10;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;">
    <div style="max-width:460px;width:100%;background:#12151E;border:1px solid #262A36;border-radius:18px;padding:32px;text-align:center;">
      <div style="display:inline-flex;align-items:center;gap:8px;margin-bottom:16px;padding:6px 12px;border-radius:999px;background:#1E293B;color:#93C5FD;font-size:12px;font-weight:600;">
        Selvix AI Builder · Verified
      </div>
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:800;">Umeondolewa Kwenye Matangazo ya Email</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#CBD5E1;">Barua pepe <strong>${safeEmail}</strong> haitapokea tena matangazo ya jumla kutoka Selvix AI Builder. Ujumbe muhimu wa usalama (kama OTP za nenosiri na mialiko ya miradi) utaendelea kufika pale unapoomba.</p>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        <a href="${studioUrl}" style="display:inline-block;padding:11px 22px;border-radius:10px;background:#2563EB;color:#FFFFFF;font-size:13px;font-weight:600;text-decoration:none;">Fungua Selvix AI Builder</a>
        <a href="${studioUrl}/privacy" style="display:inline-block;padding:11px 22px;border-radius:10px;border:1px solid #334155;color:#E2E8F0;font-size:13px;font-weight:600;text-decoration:none;">Privacy Policy</a>
      </div>
    </div>
  </body>
</html>`);
  } catch (err) {
    console.error('[Unsubscribe Error]', err);
    res.status(500).send('Unable to process unsubscribe request.');
  }
});

/**
 * GET /api/admin/auth/status
 * Reports whether first-run owner admin bootstrap is needed and whether 2FA is active.
 */
adminAuthRouter.get('/status', async (_req, res) => {
  try {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const credRow = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx.select().from(adminCredentials);
      return rows[0] ?? null;
    });

    const mfaSettings = await getAdminMfaSettings();
    res.json({
      needsBootstrap: !envPasscodeConfigured && !credRow,
      twoFactorEnabled: Boolean(credRow?.twoFactorEnabled),
      mfaConfigured: Boolean(mfaSettings.whatsappOtpEnabled || mfaSettings.emailOtpEnabled),
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Admin Auth Status', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Admin Auth Status Error]', err);
    res.status(500).json({ error: 'Unable to check admin authentication status.' });
  }
});

/**
 * POST /api/admin/auth/bootstrap
 * One-time secure Super Admin bootstrap for the original platform owner.
 * Permanently locks itself once an admin credential exists or ADMIN_PASSCODE env is set.
 */
adminAuthRouter.post('/bootstrap', async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(403).json({
        error: 'Bootstrap locked: server admin passcode is already managed via environment secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const username =
      typeof body.username === 'string' && body.username.trim()
        ? body.username.trim().toLowerCase()
        : 'admin';
    const password = typeof body.password === 'string' ? body.password : '';
    const ownerEmail =
      typeof body.ownerEmail === 'string' && body.ownerEmail.trim()
        ? body.ownerEmail.trim().toLowerCase()
        : DEFAULT_OWNER_EMAIL;

    if (username.length < 3 || password.length < 10) {
      res.status(400).json({
        error: 'Username must be at least 3 characters and password at least 10 characters.',
      });
      return;
    }

    if (ownerEmail !== DEFAULT_OWNER_EMAIL) {
      await recordAuditLog(
        { uid: 'anonymous', email: ownerEmail, role: 'system_auth' },
        'OWNER_BOOTSTRAP_DENIED',
        'auth',
        ownerEmail,
        { reason: 'Email does not match original platform owner' },
        ipAddress
      );
      res.status(403).json({
        error: 'Forbidden: Initial Super Admin bootstrap is restricted to the authorized platform owner.',
      });
      return;
    }

    const existingCreds = await withRlsContext('system', 'system_auth', async (tx) => {
      return tx.select().from(adminCredentials);
    });

    if (existingCreds.length > 0) {
      res.status(403).json({
        error: 'Bootstrap already completed. Sign in with your Super Admin credentials.',
      });
      return;
    }

    const ownerUid = `owner-${DEFAULT_OWNER_EMAIL}`;
    const passwordHash = hashPassword(password);

    await withRlsContext(ownerUid, 'owner_bootstrap', async (tx) => {
      const existingUsers = await tx
        .select()
        .from(users)
        .where(eq(users.email, DEFAULT_OWNER_EMAIL));

      let ownerUserId: number;
      if (existingUsers[0]) {
        ownerUserId = existingUsers[0].id;
      } else {
        const inserted = await tx
          .insert(users)
          .values({
            uid: ownerUid,
            email: DEFAULT_OWNER_EMAIL,
            fullName: 'Selvix Platform Owner',
            workspaceName: 'Selvix HQ',
            region: 'Africa / Global',
            planTier: 'Enterprise',
            creditsBalance: 15000,
            monthlyCreditsLimit: 15000,
            topUpCredits: 0,
            status: 'active',
          })
          .returning();
        ownerUserId = inserted[0].id;
      }

      await tx
        .insert(userRoles)
        .values({
          userId: ownerUserId,
          role: 'super_admin',
          assignedByUid: ownerUid,
        })
        .onConflictDoUpdate({
          target: userRoles.userId,
          set: {
            role: 'super_admin',
            assignedByUid: ownerUid,
            updatedAt: new Date(),
          },
        });

      await tx.insert(adminCredentials).values({
        username,
        ownerUid,
        ownerEmail: DEFAULT_OWNER_EMAIL,
        passwordHash,
        twoFactorEnabled: false,
      });
    });

    const token = await issueAdminSession({
      uid: ownerUid,
      role: 'super_admin',
      authMethod: 'admin_password',
      ipAddress,
    });

    invalidateSuperAdminRecipientCache();
    await recordAuditLog(
      { uid: ownerUid, email: DEFAULT_OWNER_EMAIL, role: 'super_admin' },
      'OWNER_BOOTSTRAP',
      'auth',
      username,
      { username, ownerEmail: DEFAULT_OWNER_EMAIL },
      ipAddress
    );
    void notifySuperAdminUserLogin({
      uid: ownerUid,
      fullName: 'Selvix Platform Owner',
      email: DEFAULT_OWNER_EMAIL,
      role: 'super_admin',
      authMethod: 'Owner Bootstrap Sign-In',
      ipAddress,
      userAgent: req.headers['user-agent'],
      isAdminRoute: true,
    }).catch(() => undefined);

    res.status(201).json({
      token,
      user: {
        uid: ownerUid,
        email: DEFAULT_OWNER_EMAIL,
        fullName: 'Selvix Platform Owner',
        role: 'super_admin',
        authMethod: 'admin_password',
        twoFactorEnabled: false,
      },
    });
  } catch (err) {
    console.error('[Admin Bootstrap Error]', err);
    res.status(500).json({ error: 'Failed to initialize Super Admin account.' });
  }
});

/**
 * POST /api/admin/auth/login
 * Private Admin username/password login (+ optional TOTP 2FA verification) with brute-force lockout.
 */
adminAuthRouter.post('/login', async (req, res) => {
  const ipAddress = extractClientIp(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const username =
    typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const totpCode = typeof body.totpCode === 'string' ? body.totpCode.trim() : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const rateKey = `${ipAddress}:${username}`;
  const rate = checkLoginRateLimit(rateKey);
  if (!rate.allowed) {
    void notifySuperAdminSuspiciousLogin({
      email: username,
      reason: 'Repeated failed Admin Console login attempts triggered rate limit.',
      authMethod: 'Admin Console Password',
      ipAddress,
      userAgent: req.headers['user-agent'],
      severity: 'critical',
    }).catch(() => undefined);
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${Math.ceil(
        rate.retryAfterSec / 60
      )} minute(s).`,
    });
    return;
  }

  try {
    const envUsername = (process.env.ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    const credRow = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.username, username));
      return rows[0] ?? null;
    });

    let validPassword = false;
    if (envPasscode && username === envUsername) {
      validPassword = constantTimeCompare(password, envPasscode);
    } else if (credRow) {
      validPassword = verifyPassword(password, credRow.passwordHash);
    } else if (!envPasscode) {
      res.status(400).json({
        error: 'No admin account has been initialized yet. Complete the initial owner setup first.',
        needsBootstrap: true,
      });
      return;
    }

    if (!validPassword) {
      recordLoginFailure(rateKey);
      await recordAuditLog(
        { uid: 'anonymous', email: username, role: 'system_auth' },
        'ADMIN_LOGIN_FAILED',
        'auth',
        username,
        { reason: 'Invalid credentials' },
        ipAddress
      );
      void notifySuperAdminSuspiciousLogin({
        email: username,
        reason: 'Failed Admin Console login attempt (invalid password).',
        authMethod: 'Admin Console Password',
        ipAddress,
        userAgent: req.headers['user-agent'],
        severity: 'high',
      }).catch(() => undefined);
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    // Optional 2FA enforcement when enabled on admin_credentials
    if (credRow?.twoFactorEnabled && credRow.twoFactorSecret) {
      const plainSecret = decryptSecret(credRow.twoFactorSecret);
      if (!totpCode) {
        res.status(200).json({
          requiresTwoFactor: true,
          message: 'Enter your 6-digit authenticator 2FA code to complete sign-in.',
        });
        return;
      }
      if (!plainSecret || !verifyTotpCode(plainSecret, totpCode)) {
        recordLoginFailure(rateKey);
        await recordAuditLog(
          { uid: credRow.ownerUid, email: credRow.ownerEmail, role: 'super_admin' },
          'ADMIN_2FA_FAILED',
          'auth',
          username,
          { reason: 'Invalid 2FA code' },
          ipAddress
        );
        res.status(401).json({ error: 'Invalid 2FA verification code.' });
        return;
      }
    }

    resetLoginFailures(rateKey);

    // Ensure owner record exists in users + user_roles as super_admin
    const synced = await syncUserWithDefaultRole({
      uid: credRow?.ownerUid ?? `owner-${DEFAULT_OWNER_EMAIL}`,
      email: credRow?.ownerEmail ?? DEFAULT_OWNER_EMAIL,
      fullName: 'Selvix Platform Owner',
      workspaceName: 'Selvix HQ',
      allowOwnerBootstrap: true,
    });

    if (synced.role !== 'super_admin' && synced.role !== 'admin' && synced.role !== 'support') {
      res.status(403).json({ error: 'Forbidden: Account does not hold administrative privileges.' });
      return;
    }

    const ownerUid = synced.uid;
    const ownerEmail = credRow?.ownerEmail ?? DEFAULT_OWNER_EMAIL;
    const userAgent = String(req.headers['user-agent'] || '');

    // Dual-channel OTP MFA (WhatsApp via NextSMS + Email OTP simultaneously with distinct codes)
    const mfaSettings = await getAdminMfaSettings();
    const mfaDest = await getAdminMfaDestinationsDecrypted();
    const waActive = Boolean(mfaSettings.whatsappOtpEnabled && mfaDest.primaryWhatsapp);
    const emailActive = Boolean(mfaSettings.emailOtpEnabled);

    if (waActive || emailActive) {
      const challengeGroupId = generateChallengeGroupId();
      const expiryMinutes = mfaSettings.otpExpiryMinutes;
      const resendCooldownSec = mfaSettings.resendCooldownSec;
      const requireBoth = Boolean(waActive && emailActive && mfaSettings.requireBothChannels);
      const pair = generateDistinctOtpPair(6);
      const targetEmail = (ownerEmail || mfaDest.backupEmail || '').trim().toLowerCase();
      const targetWa = mfaDest.primaryWhatsapp;

      const meta = {
        uid: ownerUid,
        email: ownerEmail,
        role: synced.role,
        username,
        twoFactorVerified: Boolean(credRow?.twoFactorEnabled),
        requireBoth,
        waActive,
        emailActive,
      };

      const dispatchTasks: Array<Promise<void>> = [];
      let waSent = false;
      let waMasked: string | null = null;
      let emailSent = false;
      let emailMasked: string | null = null;

      if (waActive && targetWa) {
        waMasked = maskPhoneNumber(targetWa);
        const { challengeId: waChallengeId } = await createOtpChallenge({
          challengeGroupId,
          userUid: ownerUid,
          purpose: 'admin_login',
          channel: 'whatsapp',
          destinationNormalized: targetWa,
          destinationMasked: waMasked,
          otpCode: pair.whatsappCode,
          expiryMinutes,
          maxAttempts: 5,
          metadata: meta,
          ipAddress,
          userAgent,
        });
        dispatchTasks.push(
          sendNextSmsOtp({
            toPhone: targetWa,
            otpCode: pair.whatsappCode,
            purpose: 'admin_login',
            challengeId: waChallengeId,
          }).then(async (result) => {
            waSent = result.ok;
            // Fallback to backup phone if configured and primary failed
            if (!result.ok && mfaDest.backupWhatsapp && mfaDest.backupWhatsapp !== targetWa) {
              const backupRes = await sendNextSmsOtp({
                toPhone: mfaDest.backupWhatsapp,
                otpCode: pair.whatsappCode,
                purpose: 'admin_login_backup',
                challengeId: waChallengeId,
              });
              if (backupRes.ok) {
                waSent = true;
                waMasked = maskPhoneNumber(mfaDest.backupWhatsapp);
              }
            }
          })
        );
      }

      if (emailActive && targetEmail) {
        emailMasked = maskEmailAddress(targetEmail);
        const { challengeId: emailChallengeId } = await createOtpChallenge({
          challengeGroupId,
          userUid: ownerUid,
          purpose: 'admin_login',
          channel: 'email',
          destinationNormalized: targetEmail,
          destinationMasked: emailMasked,
          otpCode: pair.emailCode,
          expiryMinutes,
          maxAttempts: 5,
          metadata: meta,
          ipAddress,
          userAgent,
        });
        dispatchTasks.push(
          sendAdminMfaOtpEmail({
            toEmail: targetEmail,
            otpCode: pair.emailCode,
            expiresMinutes: expiryMinutes,
            ipAddress,
            dualChannel: Boolean(waActive && emailActive),
          }).then(async (result) => {
            emailSent = result.sent;
            await recordOtpDeliveryLog({
              challengeId: emailChallengeId,
              provider: 'email',
              providerMessageId: null,
              destinationMasked: emailMasked!,
              purpose: 'admin_login',
              status: result.sent ? 'sent' : 'failed',
              errorSummary: result.error ?? null,
            });
            // Fallback to backup email if configured and primary failed
            if (!result.sent && mfaDest.backupEmail && mfaDest.backupEmail !== targetEmail) {
              const backupRes = await sendAdminMfaOtpEmail({
                toEmail: mfaDest.backupEmail,
                otpCode: pair.emailCode,
                expiresMinutes: expiryMinutes,
                ipAddress,
                dualChannel: Boolean(waActive && emailActive),
              });
              if (backupRes.sent) {
                emailSent = true;
                emailMasked = maskEmailAddress(mfaDest.backupEmail);
              }
            }
          })
        );
      }

      await Promise.allSettled(dispatchTasks);

      await recordAuditLog(
        { uid: ownerUid, email: ownerEmail, role: synced.role },
        'ADMIN_MFA_CHALLENGE_SENT',
        'auth',
        challengeGroupId,
        {
          waActive,
          waSent,
          emailActive,
          emailSent,
          requireBoth,
        },
        ipAddress
      );

      res.status(200).json({
        requiresMfa: true,
        challengeId: challengeGroupId,
        requireBoth,
        expiresInSeconds: expiryMinutes * 60,
        resendCooldownSeconds: resendCooldownSec,
        channels: {
          whatsapp: {
            required: waActive,
            maskedDestination: waMasked,
            sent: waSent,
            hasBackup: Boolean(mfaDest.backupWhatsapp),
          },
          email: {
            required: emailActive,
            maskedDestination: emailMasked,
            sent: emailSent,
            hasBackup: Boolean(mfaDest.backupEmail),
          },
        },
        message:
          waActive && emailActive
            ? 'Code mbili tofauti zimetumwa kwa wakati mmoja kwenye WhatsApp na Email.'
            : waActive
              ? `Code ya usalama imetumwa kwenye WhatsApp (${waMasked}).`
              : `Code ya usalama imetumwa kwenye Email (${emailMasked}).`,
      });
      return;
    }

    const token = await issueAdminSession({
      uid: ownerUid,
      role: synced.role,
      authMethod: 'admin_password',
      ipAddress,
    });

    await recordAuditLog(
      { uid: ownerUid, email: ownerEmail, role: synced.role },
      'ADMIN_LOGIN_SUCCESS',
      'auth',
      username,
      { authMethod: 'admin_password', twoFactorVerified: Boolean(credRow?.twoFactorEnabled) },
      ipAddress
    );

    const deviceInfo = parseUserAgent(userAgent);
    await recordSecurityEvent({
      userUid: ownerUid,
      email: ownerEmail,
      eventType: 'login_success',
      severity: 'medium',
      ipAddress,
      userAgent,
      details: { authMethod: 'admin_password', mfaUsed: Boolean(credRow?.twoFactorEnabled) },
    });

    if (mfaSettings.loginAlertEmailEnabled && ownerEmail) {
      void notifySuperAdminUserLogin({
        uid: ownerUid,
        fullName: 'Selvix Platform Owner',
        email: ownerEmail,
        role: synced.role,
        authMethod: credRow?.twoFactorEnabled ? 'Admin Password + 2FA' : 'Admin Password Login',
        ipAddress,
        userAgent,
        isAdminRoute: true,
      }).catch(() => undefined);
    }

    res.json({
      token,
      user: {
        uid: ownerUid,
        email: ownerEmail,
        fullName: 'Selvix Platform Owner',
        role: synced.role,
        authMethod: 'admin_password',
        twoFactorEnabled: Boolean(credRow?.twoFactorEnabled),
      },
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Admin Login', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Admin Login Error]', err);
    res.status(500).json({ error: 'Authentication service error.' });
  }
});

/**
 * POST /api/admin/auth/firebase-login
 * Verifies Google/Firebase ID Token on the server, checks `user_roles` in PostgreSQL,
 * bootstraps original owner email (selvixtechnology@gmail.com) as super_admin once,
 * and blocks non-admin users with 403 Forbidden.
 */
adminAuthRouter.post('/firebase-login', async (req, res) => {
  const ipAddress = extractClientIp(req);
  const authHeader = req.headers.authorization;
  const idToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : typeof req.body?.idToken === 'string'
      ? req.body.idToken.trim()
      : '';

  if (!idToken) {
    res.status(401).json({ error: 'Missing Firebase ID token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      res.status(401).json({ error: 'Authenticated account has no verified email.' });
      return;
    }

    const synced = await syncUserWithDefaultRole({
      uid: decoded.uid,
      email,
      fullName: decoded.name || email.split('@')[0],
      allowOwnerBootstrap: true,
    });

    if (synced.bootstrappedOwner) {
      await recordAuditLog(
        { uid: decoded.uid, email, role: synced.role },
        'OWNER_BOOTSTRAP',
        'auth',
        decoded.uid,
        { method: 'firebase_oauth', email },
        ipAddress
      );
    }

    if (synced.role === 'user') {
      await recordAuditLog(
        { uid: decoded.uid, email, role: 'user' },
        'ADMIN_LOGIN_DENIED',
        'auth',
        decoded.uid,
        { reason: 'Standard user attempted admin login' },
        ipAddress
      );
      void notifySuperAdminSuspiciousLogin({
        email,
        reason: 'Standard user account attempted to sign in to Admin Console.',
        authMethod: 'Firebase OAuth (Admin Console)',
        ipAddress,
        userAgent: req.headers['user-agent'],
        severity: 'medium',
      }).catch(() => undefined);
      res.status(403).json({
        error: 'Access Denied: Your account does not have an Admin, Support, or Super Admin role.',
      });
      return;
    }

    const token = await issueAdminSession({
      uid: synced.uid,
      role: synced.role,
      authMethod: 'firebase_oauth',
      ipAddress,
    });

    await recordAuditLog(
      { uid: synced.uid, email, role: synced.role },
      'ADMIN_LOGIN_SUCCESS',
      'auth',
      synced.uid,
      { authMethod: 'firebase_oauth' },
      ipAddress
    );
    void notifySuperAdminUserLogin({
      uid: synced.uid,
      fullName: decoded.name || email.split('@')[0],
      email,
      role: synced.role,
      authMethod: 'Firebase OAuth (Admin Console)',
      ipAddress,
      userAgent: req.headers['user-agent'],
      isAdminRoute: true,
    }).catch(() => undefined);

    res.json({
      token,
      user: {
        uid: synced.uid,
        email,
        fullName: decoded.name || email.split('@')[0],
        role: synced.role,
        authMethod: 'firebase_oauth',
        twoFactorEnabled: false,
      },
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Firebase Admin Login', err);
      res.status(503).json({ error: 'Database temporarily unavailable. Please try again once PostgreSQL is reachable.' });
      return;
    }
    console.error('[Firebase Admin Login Error]', err);
    res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
  }
});

/**
 * POST /api/admin/auth/google-login
 * Verifies a Google OAuth 2.0 access token directly against Google tokeninfo/userinfo,
 * checks `user_roles` in PostgreSQL, and issues an admin session.
 */
adminAuthRouter.post('/google-login', async (req, res) => {
  const ipAddress = extractClientIp(req);
  const authHeader = req.headers.authorization;
  const accessToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : typeof req.body?.accessToken === 'string'
      ? req.body.accessToken.trim()
      : '';

  if (!accessToken) {
    res.status(401).json({ error: 'Missing Google authentication token.' });
    return;
  }

  try {
    const verified = await verifyGoogleOAuthAccessToken(accessToken);

    const synced = await syncUserWithDefaultRole({
      uid: verified.uid,
      email: verified.email,
      fullName: verified.fullName,
      allowOwnerBootstrap: true,
    });

    if (synced.bootstrappedOwner) {
      await recordAuditLog(
        { uid: synced.uid, email: verified.email, role: synced.role },
        'OWNER_BOOTSTRAP',
        'auth',
        synced.uid,
        { method: 'google_oauth', email: verified.email },
        ipAddress
      );
    }

    if (synced.role === 'user') {
      await recordAuditLog(
        { uid: synced.uid, email: verified.email, role: 'user' },
        'ADMIN_LOGIN_DENIED',
        'auth',
        synced.uid,
        { reason: 'Standard user attempted admin login' },
        ipAddress
      );
      void notifySuperAdminSuspiciousLogin({
        email: verified.email,
        reason: 'Standard user account attempted to sign in to Admin Console.',
        authMethod: 'Google OAuth (Admin Console)',
        ipAddress,
        userAgent: req.headers['user-agent'],
        severity: 'medium',
      }).catch(() => undefined);
      res.status(403).json({
        error: 'Access Denied: Your account does not have an Admin, Support, or Super Admin role.',
      });
      return;
    }

    const token = await issueAdminSession({
      uid: synced.uid,
      role: synced.role,
      authMethod: 'firebase_oauth',
      ipAddress,
    });

    await recordAuditLog(
      { uid: synced.uid, email: verified.email, role: synced.role },
      'ADMIN_LOGIN_SUCCESS',
      'auth',
      synced.uid,
      { authMethod: 'google_oauth' },
      ipAddress
    );
    void notifySuperAdminUserLogin({
      uid: synced.uid,
      fullName: verified.fullName,
      email: verified.email,
      role: synced.role,
      authMethod: 'Google OAuth (Admin Console)',
      ipAddress,
      userAgent: req.headers['user-agent'],
      isAdminRoute: true,
    }).catch(() => undefined);

    res.json({
      token,
      user: {
        uid: synced.uid,
        email: verified.email,
        fullName: verified.fullName,
        role: synced.role,
        authMethod: 'firebase_oauth',
        twoFactorEnabled: false,
      },
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Google Admin Login', err);
      res.status(503).json({ error: 'Database temporarily unavailable. Please try again once PostgreSQL is reachable.' });
      return;
    }
    console.error('[Google Admin Login Error]', err);
    res.status(401).json({
      error:
        err instanceof Error
          ? err.message
          : 'Invalid or expired Google authentication token.',
    });
  }
});

/**
 * GET /api/admin/auth/me
 * Always queries PostgreSQL via requireAdminAuth + requireAdminRole (never trusts frontend).
 */
adminAuthRouter.get(
  '/me',
  requireAdminAuth,
  requireAdminRole(['super_admin', 'admin', 'support']),
  async (req: AdminRequest, res) => {
    const adminUser = req.adminUser!;
    const credRow = await withRlsContext(adminUser.uid, adminUser.role, async (tx) => {
      const rows = await tx.select().from(adminCredentials);
      return rows[0] ?? null;
    });

    res.json({
      user: {
        uid: adminUser.uid,
        email: adminUser.email,
        fullName: adminUser.fullName,
        role: adminUser.role,
        authMethod: adminUser.authMethod,
        twoFactorEnabled: Boolean(credRow?.twoFactorEnabled),
      },
    });
  }
);

adminAuthRouter.post('/logout', requireAdminAuth, async (req: AdminRequest, res) => {
  const token = req.headers.authorization?.slice('Bearer '.length).trim() ?? '';
  if (token) {
    await revokeAdminSession(token);
  }
  if (req.adminUser) {
    await recordAuditLog(
      req.adminUser,
      'ADMIN_LOGOUT',
      'auth',
      req.adminUser.uid,
      {},
      req.adminUser.ipAddress
    );
  }
  res.json({ ok: true });
});

/**
 * 2FA Setup, Enable & Disable (Super Admin only)
 */
adminAuthRouter.post(
  '/2fa/setup',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const adminUser = req.adminUser!;
      const secret = generateTotpSecret();
      const otpauthUri = buildOtpAuthUri(adminUser.email || 'admin', secret);
      const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });
      const encryptedSecret = encryptSecret(secret);

      await withRlsContext(adminUser.uid, 'super_admin', async (tx) => {
        const existing = await tx.select().from(adminCredentials);
        if (existing[0]) {
          await tx
            .update(adminCredentials)
            .set({
              twoFactorSecret: encryptedSecret,
              updatedAt: new Date(),
            })
            .where(eq(adminCredentials.id, existing[0].id));
        } else {
          await tx.insert(adminCredentials).values({
            username: process.env.ADMIN_USERNAME?.trim() || 'admin',
            ownerUid: adminUser.uid,
            ownerEmail: adminUser.email,
            passwordHash: hashPassword(process.env.ADMIN_PASSCODE?.trim() || 'pending-setup'),
            twoFactorEnabled: false,
            twoFactorSecret: encryptedSecret,
          });
        }
      });

      res.json({
        secret,
        otpauthUri,
        qrDataUrl,
      });
    } catch (err) {
      console.error('[2FA Setup Error]', err);
      res.status(500).json({ error: 'Failed to generate 2FA authenticator setup.' });
    }
  }
);

adminAuthRouter.post(
  '/2fa/verify',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const adminUser = req.adminUser!;
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const credRow = await withRlsContext(adminUser.uid, 'super_admin', async (tx) => {
        const rows = await tx.select().from(adminCredentials);
        return rows[0] ?? null;
      });

      if (!credRow?.twoFactorSecret) {
        res.status(400).json({ error: 'Generate a 2FA secret first.' });
        return;
      }

      const plainSecret = decryptSecret(credRow.twoFactorSecret);
      if (!plainSecret || !verifyTotpCode(plainSecret, code)) {
        res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
        return;
      }

      await withRlsContext(adminUser.uid, 'super_admin', async (tx) => {
        await tx
          .update(adminCredentials)
          .set({ twoFactorEnabled: true, updatedAt: new Date() })
          .where(eq(adminCredentials.id, credRow.id));
      });

      await recordAuditLog(
        adminUser,
        'ADMIN_2FA_ENABLED',
        'auth',
        credRow.username,
        { enabled: true },
        adminUser.ipAddress
      );

      res.json({ ok: true, twoFactorEnabled: true });
    } catch (err) {
      console.error('[2FA Verify Error]', err);
      res.status(500).json({ error: 'Failed to verify 2FA code.' });
    }
  }
);

adminAuthRouter.post(
  '/2fa/disable',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const adminUser = req.adminUser!;
      await withRlsContext(adminUser.uid, 'super_admin', async (tx) => {
        const rows = await tx.select().from(adminCredentials);
        if (rows[0]) {
          await tx
            .update(adminCredentials)
            .set({ twoFactorEnabled: false, twoFactorSecret: null, updatedAt: new Date() })
            .where(eq(adminCredentials.id, rows[0].id));
        }
      });

      await recordAuditLog(
        adminUser,
        'ADMIN_2FA_DISABLED',
        'auth',
        adminUser.uid,
        { enabled: false },
        adminUser.ipAddress
      );

      res.json({ ok: true, twoFactorEnabled: false });
    } catch (err) {
      console.error('[2FA Disable Error]', err);
      res.status(500).json({ error: 'Failed to disable 2FA.' });
    }
  }
);

adminAuthRouter.post(
  '/change-password',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const adminUser = req.adminUser!;
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 5) {
        res.status(400).json({ error: 'New password must be at least 5 characters.' });
        return;
      }

      const nextHash = hashPassword(newPassword);
      await withRlsContext(adminUser.uid, 'super_admin', async (tx) => {
        const rows = await tx.select().from(adminCredentials);
        if (rows[0]) {
          await tx
            .update(adminCredentials)
            .set({ passwordHash: nextHash, updatedAt: new Date() })
            .where(eq(adminCredentials.id, rows[0].id));
        }
      });

      await recordAuditLog(
        adminUser,
        'ADMIN_PASSWORD_ROTATED',
        'auth',
        adminUser.uid,
        {},
        adminUser.ipAddress
      );

      res.json({ ok: true });
    } catch (err) {
      console.error('[Change Password Error]', err);
      res.status(500).json({ error: 'Failed to update admin password.' });
    }
  }
);

// =========================================================================
// ADMIN DUAL-CHANNEL MFA (WHATSAPP + EMAIL OTP) & NEXTSMS v2 MANAGEMENT
// =========================================================================

const adminMfaVerifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 12,
  message: 'Majaribio mengi mno ya kuthibitisha OTP ya admin. Subiri dakika 15.',
});

const adminMfaResendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message: 'Maombi mengi mno ya kutuma tena OTP. Subiri dakika 15.',
});

/**
 * POST /api/admin/auth/mfa/verify
 * Verifies one or both distinct OTP codes for an active admin login challenge group.
 */
adminAuthRouter.post('/mfa/verify', adminMfaVerifyLimiter, async (req: Request, res: Response) => {
  const ipAddress = extractClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
  const whatsappCode = typeof body.whatsappCode === 'string' ? body.whatsappCode.trim() : '';
  const emailCode = typeof body.emailCode === 'string' ? body.emailCode.trim() : '';

  if (!challengeId || (!whatsappCode && !emailCode)) {
    res.status(400).json({ error: 'Weka challenge ID na code za uthibitisho.' });
    return;
  }

  try {
    const mfaSettings = await getAdminMfaSettings();
    const activeRows = await getChallengeGroupRows(challengeId);
    const meta = (activeRows[0]?.metadataJson ?? {}) as Record<string, unknown>;
    const requireBoth =
      typeof meta.requireBoth === 'boolean'
        ? meta.requireBoth
        : Boolean(mfaSettings.requireBothChannels);

    const verification = await verifyAdminMfaChallengeGroup({
      challengeGroupId: challengeId,
      whatsappCode,
      emailCode,
      requireBoth,
    });

    if (!verification.ok) {
      const uidForAudit = typeof meta.uid === 'string' ? meta.uid : 'anonymous';
      const emailForAudit = typeof meta.email === 'string' ? meta.email : 'unknown';
      await recordAuditLog(
        { uid: uidForAudit, email: emailForAudit, role: 'system_auth' },
        'ADMIN_MFA_FAILED',
        'auth',
        challengeId,
        { reason: verification.reason },
        ipAddress
      );
      await recordSecurityEvent({
        userUid: uidForAudit === 'anonymous' ? null : uidForAudit,
        email: emailForAudit === 'unknown' ? null : emailForAudit,
        eventType: 'login_failed',
        severity: verification.reason === 'locked' ? 'critical' : 'high',
        ipAddress,
        userAgent,
        details: { authMethod: 'admin_dual_mfa', reason: verification.reason },
      });

      const msg =
        verification.reason === 'expired'
          ? 'Code za OTP zimeisha muda wake. Omba code mpya.'
          : verification.reason === 'locked'
            ? 'Majaribio mengi yamekosewa. Anza kuingia upya.'
            : requireBoth
              ? 'Code ya WhatsApp na/au Email si sahihi. Zote mbili zinahitajika.'
              : 'Code ya uthibitisho si sahihi.';
      res.status(401).json({ error: msg });
      return;
    }

    const vMeta = (verification.metadata ?? {}) as Record<string, unknown>;
    const ownerUid = typeof vMeta.uid === 'string' ? vMeta.uid : `owner-${DEFAULT_OWNER_EMAIL}`;
    const ownerEmail = typeof vMeta.email === 'string' ? vMeta.email : DEFAULT_OWNER_EMAIL;
    const role =
      vMeta.role === 'super_admin' || vMeta.role === 'admin' || vMeta.role === 'support'
        ? vMeta.role
        : 'super_admin';

    const token = await issueAdminSession({
      uid: ownerUid,
      role,
      authMethod: 'admin_password',
      ipAddress,
    });

    await recordAuditLog(
      { uid: ownerUid, email: ownerEmail, role },
      'ADMIN_MFA_LOGIN_SUCCESS',
      'auth',
      challengeId,
      { matchedChannels: verification.matchedChannels ?? [] },
      ipAddress
    );

    const deviceInfo = parseUserAgent(userAgent);
    await recordSecurityEvent({
      userUid: ownerUid,
      email: ownerEmail,
      eventType: 'login_success',
      severity: 'low',
      ipAddress,
      userAgent,
      details: {
        authMethod: 'admin_dual_mfa',
        channels: verification.matchedChannels ?? [],
      },
    });

    const mfaDest = await getAdminMfaDestinationsDecrypted();
    if (mfaSettings.loginAlertEmailEnabled && ownerEmail) {
      void notifySuperAdminUserLogin({
        uid: ownerUid,
        fullName: 'Selvix Platform Owner',
        email: ownerEmail,
        role,
        authMethod: `Admin MFA (${(verification.matchedChannels ?? []).join(' + ')})`,
        ipAddress,
        userAgent,
        isAdminRoute: true,
      }).catch(() => undefined);
    }
    if (mfaSettings.loginAlertWhatsappEnabled && mfaDest.primaryWhatsapp) {
      void sendNextSmsSecurityAlert({
        toPhone: mfaDest.primaryWhatsapp,
        purpose: 'admin_login_alert',
        messageText: `Selvix Admin Alert: Umeingia kwenye Admin Console (${deviceInfo.browser}/${deviceInfo.os}). IP: ${ipAddress}. Kama si wewe, badilisha nenosiri mara moja.`,
      }).catch(() => undefined);
    }

    res.status(200).json({
      token,
      user: {
        uid: ownerUid,
        email: ownerEmail,
        fullName: 'Selvix Platform Owner',
        role,
        authMethod: 'admin_password',
        twoFactorEnabled: Boolean(vMeta.twoFactorVerified),
      },
    });
  } catch (err) {
    console.error('[Admin MFA Verify Error]', err);
    res.status(500).json({ error: 'Imeshindikana kuthibitisha MFA kwa sasa.' });
  }
});

/**
 * POST /api/admin/auth/mfa/resend
 * Invalidates the previous challenge group and dispatches fresh distinct OTP codes respecting cooldown.
 */
adminAuthRouter.post('/mfa/resend', adminMfaResendLimiter, async (req: Request, res: Response) => {
  const ipAddress = extractClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '');
  const challengeId =
    typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';

  if (!challengeId) {
    res.status(400).json({ error: 'Challenge ID inahitajika.' });
    return;
  }

  try {
    const existingRows = await getChallengeGroupRows(challengeId);
    if (existingRows.length === 0) {
      res.status(404).json({ error: 'Kipindi cha OTP kimeisha. Tafadhali ingia upya.' });
      return;
    }

    const mfaSettings = await getAdminMfaSettings();
    const lastCreated = existingRows.reduce(
      (max, r) => (r.createdAt.getTime() > max ? r.createdAt.getTime() : max),
      0
    );
    const elapsedSec = Math.floor((Date.now() - lastCreated) / 1000);
    if (elapsedSec < mfaSettings.resendCooldownSec) {
      res.status(429).json({
        error: `Subiri sekunde ${mfaSettings.resendCooldownSec - elapsedSec} kabla ya kutuma tena OTP.`,
        retryAfterSec: mfaSettings.resendCooldownSec - elapsedSec,
      });
      return;
    }

    const meta = (existingRows[0].metadataJson ?? {}) as Record<string, unknown>;
    const ownerUid = typeof meta.uid === 'string' ? meta.uid : `owner-${DEFAULT_OWNER_EMAIL}`;
    const ownerEmail = typeof meta.email === 'string' ? meta.email : DEFAULT_OWNER_EMAIL;
    const waActive = Boolean(meta.waActive);
    const emailActive = Boolean(meta.emailActive);
    const requireBoth = Boolean(meta.requireBoth);
    const mfaDest = await getAdminMfaDestinationsDecrypted();

    await invalidateChallengeGroup(challengeId);

    const nextGroupId = generateChallengeGroupId();
    const pair = generateDistinctOtpPair(6);
    const tasks: Array<Promise<void>> = [];
    let waSent = false;
    let waMasked: string | null = null;
    let emailSent = false;
    let emailMasked: string | null = null;

    if (waActive && mfaDest.primaryWhatsapp) {
      waMasked = maskPhoneNumber(mfaDest.primaryWhatsapp);
      const { challengeId: waChallengeId } = await createOtpChallenge({
        challengeGroupId: nextGroupId,
        userUid: ownerUid,
        purpose: 'admin_login',
        channel: 'whatsapp',
        destinationNormalized: mfaDest.primaryWhatsapp,
        destinationMasked: waMasked,
        otpCode: pair.whatsappCode,
        expiryMinutes: mfaSettings.otpExpiryMinutes,
        maxAttempts: 5,
        metadata: meta,
        ipAddress,
        userAgent,
      });
      tasks.push(
        sendNextSmsOtp({
          toPhone: mfaDest.primaryWhatsapp,
          otpCode: pair.whatsappCode,
          purpose: 'admin_login_resend',
          challengeId: waChallengeId,
        }).then((r) => {
          waSent = r.ok;
        })
      );
    }

    if (emailActive && ownerEmail) {
      emailMasked = maskEmailAddress(ownerEmail);
      const { challengeId: emailChallengeId } = await createOtpChallenge({
        challengeGroupId: nextGroupId,
        userUid: ownerUid,
        purpose: 'admin_login',
        channel: 'email',
        destinationNormalized: ownerEmail,
        destinationMasked: emailMasked,
        otpCode: pair.emailCode,
        expiryMinutes: mfaSettings.otpExpiryMinutes,
        maxAttempts: 5,
        metadata: meta,
        ipAddress,
        userAgent,
      });
      tasks.push(
        sendAdminMfaOtpEmail({
          toEmail: ownerEmail,
          otpCode: pair.emailCode,
          expiresMinutes: mfaSettings.otpExpiryMinutes,
          ipAddress,
          dualChannel: Boolean(waActive && emailActive),
        }).then(async (r) => {
          emailSent = r.sent;
          await recordOtpDeliveryLog({
            challengeId: emailChallengeId,
            provider: 'email',
            providerMessageId: null,
            destinationMasked: emailMasked!,
            purpose: 'admin_login_resend',
            status: r.sent ? 'sent' : 'failed',
            errorSummary: r.error ?? null,
          });
        })
      );
    }

    await Promise.allSettled(tasks);

    res.status(200).json({
      requiresMfa: true,
      challengeId: nextGroupId,
      requireBoth,
      expiresInSeconds: mfaSettings.otpExpiryMinutes * 60,
      resendCooldownSeconds: mfaSettings.resendCooldownSec,
      channels: {
        whatsapp: {
          required: waActive,
          maskedDestination: waMasked,
          sent: waSent,
          hasBackup: Boolean(mfaDest.backupWhatsapp),
        },
        email: {
          required: emailActive,
          maskedDestination: emailMasked,
          sent: emailSent,
          hasBackup: Boolean(mfaDest.backupEmail),
        },
      },
      message: 'Code mpya za OTP zimetumwa.',
    });
  } catch (err) {
    console.error('[Admin MFA Resend Error]', err);
    res.status(500).json({ error: 'Imeshindikana kutuma tena OTP.' });
  }
});

/**
 * GET /api/admin/auth/mfa/settings
 * Super Admin only: returns masked MFA settings and non-sensitive NextSMS readiness status.
 */
adminAuthRouter.get(
  '/mfa/settings',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (_req: AdminRequest, res: Response) => {
    try {
      const settings = await getAdminMfaSettings();
      const nextsms = await getNextSmsConfigStatus();
      res.status(200).json({ settings, nextsms });
    } catch (err) {
      console.error('[Admin MFA Settings Get Error]', err);
      res.status(500).json({ error: 'Failed to load MFA settings.' });
    }
  }
);

/**
 * PUT /api/admin/auth/mfa/settings
 * Super Admin only: updates dual-channel toggles and encrypted backup destinations.
 */
adminAuthRouter.put(
  '/mfa/settings',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const adminUser = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const updated = await updateAdminMfaSettings({
        actorUid: adminUser.uid,
        whatsappOtpEnabled:
          typeof body.whatsappOtpEnabled === 'boolean' ? body.whatsappOtpEnabled : undefined,
        emailOtpEnabled:
          typeof body.emailOtpEnabled === 'boolean' ? body.emailOtpEnabled : undefined,
        requireBothChannels:
          typeof body.requireBothChannels === 'boolean' ? body.requireBothChannels : undefined,
        otpExpiryMinutes:
          typeof body.otpExpiryMinutes === 'number' ? body.otpExpiryMinutes : undefined,
        resendCooldownSec:
          typeof body.resendCooldownSec === 'number' ? body.resendCooldownSec : undefined,
        primaryWhatsapp:
          body.primaryWhatsapp === null || typeof body.primaryWhatsapp === 'string'
            ? body.primaryWhatsapp
            : undefined,
        backupWhatsapp:
          body.backupWhatsapp === null || typeof body.backupWhatsapp === 'string'
            ? body.backupWhatsapp
            : undefined,
        backupEmail:
          body.backupEmail === null || typeof body.backupEmail === 'string'
            ? body.backupEmail
            : undefined,
        loginAlertWhatsappEnabled:
          typeof body.loginAlertWhatsappEnabled === 'boolean'
            ? body.loginAlertWhatsappEnabled
            : undefined,
        loginAlertEmailEnabled:
          typeof body.loginAlertEmailEnabled === 'boolean'
            ? body.loginAlertEmailEnabled
            : undefined,
      });

      await recordAuditLog(
        adminUser,
        'ADMIN_MFA_SETTINGS_UPDATED',
        'auth',
        'default',
        {
          whatsappOtpEnabled: updated.whatsappOtpEnabled,
          emailOtpEnabled: updated.emailOtpEnabled,
          requireBothChannels: updated.requireBothChannels,
          otpExpiryMinutes: updated.otpExpiryMinutes,
          primaryWhatsappConfigured: updated.primaryWhatsappConfigured,
          backupWhatsappConfigured: updated.backupWhatsappConfigured,
          backupEmailConfigured: updated.backupEmailConfigured,
        },
        adminUser.ipAddress
      );
      void notifySuperAdminSecuritySettingChanged({
        actorUid: adminUser.uid,
        actorEmail: adminUser.email,
        actorRole: adminUser.role,
        settingArea: 'Admin MFA & Login Security Settings',
        summary: `Updated MFA settings (Email OTP: ${updated.emailOtpEnabled ? 'ON' : 'OFF'}, WhatsApp OTP: ${updated.whatsappOtpEnabled ? 'ON' : 'OFF'}, Dual-channel: ${updated.requireBothChannels ? 'ON' : 'OFF'}, Login Alert Email: ${updated.loginAlertEmailEnabled ? 'ON' : 'OFF'}).`,
        ipAddress: adminUser.ipAddress,
        userAgent: req.headers['user-agent'],
      }).catch(() => undefined);

      res.status(200).json({ settings: updated, nextsms: await getNextSmsConfigStatus() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save MFA settings.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * PUT /api/admin/auth/mfa/nextsms-config
 * Super Admin only: saves NextSMS API v2 credentials encrypted with AES-256-GCM in PostgreSQL.
 * Never logs or returns secret values.
 */
adminAuthRouter.put(
  '/mfa/nextsms-config',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const adminUser = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const strOrNullOrUndef = (v: unknown): string | null | undefined =>
        v === null || typeof v === 'string' ? v : undefined;

      const { status, updatedFields } = await saveNextSmsCredentials(adminUser.uid, {
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
        allowCustomHost:
          typeof body.allowCustomHost === 'boolean' ? body.allowCustomHost : undefined,
        apiToken: strOrNullOrUndef(body.apiToken),
        username: strOrNullOrUndef(body.username),
        password: strOrNullOrUndef(body.password),
        smsOtpEnabled:
          typeof body.smsOtpEnabled === 'boolean' ? body.smsOtpEnabled : undefined,
        smsSenderId: strOrNullOrUndef(body.smsSenderId),
        smsLivePath: strOrNullOrUndef(body.smsLivePath),
        smsTestPath: strOrNullOrUndef(body.smsTestPath),
        smsMessageTemplate: strOrNullOrUndef(body.smsMessageTemplate),
        whatsappFrom: strOrNullOrUndef(body.whatsappFrom),
        waAuthTemplate: strOrNullOrUndef(body.waAuthTemplate),
        waTemplateLang: strOrNullOrUndef(body.waTemplateLang),
        waIncludeButtonParam:
          typeof body.waIncludeButtonParam === 'boolean' ? body.waIncludeButtonParam : undefined,
        callbackToken: strOrNullOrUndef(body.callbackToken),
        testPath: strOrNullOrUndef(body.testPath),
        testMode: typeof body.testMode === 'boolean' ? body.testMode : undefined,
      });

      await recordAuditLog(
        adminUser,
        'NEXTSMS_CREDENTIALS_UPDATED',
        'auth',
        'default',
        {
          updatedFields,
          configured: status.configured,
          smsConfigured: status.smsConfigured,
          smsOtpEnabled: status.smsOtpEnabled,
          hasSmsSenderId: status.hasSmsSenderId,
          activeOtpChannel: status.activeOtpChannel,
          authMode: status.authMode,
          hasSender: status.hasSender,
          hasAuthTemplate: status.hasAuthTemplate,
          callbackTokenConfigured: status.callbackTokenConfigured,
          testMode: status.testMode,
          source: status.source,
        },
        adminUser.ipAddress
      );
      void notifySuperAdminSecuritySettingChanged({
        actorUid: adminUser.uid,
        actorEmail: adminUser.email,
        actorRole: adminUser.role,
        settingArea: 'NextSMS OTP Provider Configuration',
        summary: `Updated NextSMS configuration (Active channel: ${status.activeOtpChannel}, Test mode: ${status.testMode ? 'ON' : 'OFF'}).`,
        changedFields: updatedFields,
        ipAddress: adminUser.ipAddress,
        userAgent: req.headers['user-agent'],
      }).catch(() => undefined);

      res.status(200).json({ nextsms: status, updatedFields });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Imeshindikana kuhifadhi mipangilio ya NextSMS.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/auth/mfa/test-nextsms
 * Super Admin only: sends a test WhatsApp Authentication OTP via NextSMS test endpoint.
 */
adminAuthRouter.post(
  '/mfa/test-nextsms',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const adminUser = req.adminUser!;
      const rawPhone =
        typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const mfaDest = await getAdminMfaDestinationsDecrypted();
      const targetPhone = rawPhone ? normalizePhoneNumber(rawPhone) : mfaDest.primaryWhatsapp;

      if (!targetPhone) {
        res.status(400).json({
          error: 'Weka namba ya simu ya majaribio (SMS / WhatsApp) au hifadhi namba kuu kwanza.',
        });
        return;
      }

      const bodyChannel =
        typeof req.body?.channel === 'string' ? req.body.channel.trim().toLowerCase() : '';
      const rawChannel =
        bodyChannel === 'sms' || bodyChannel === 'whatsapp' ? bodyChannel : 'auto';
      const useTestEndpoint =
        typeof req.body?.useTestEndpoint === 'boolean' ? req.body.useTestEndpoint : undefined;

      const testOtp = generateNumericOtp(6);
      const result =
        rawChannel === 'sms'
          ? await sendSmsOtpMessage({
              toPhone: targetPhone,
              otpCode: testOtp,
              purpose: 'admin_test_nextsms_sms',
              useTestEndpoint,
            })
          : rawChannel === 'whatsapp'
            ? {
                ...(await sendWhatsAppAuthTemplate({
                  toPhone: targetPhone,
                  otpCode: testOtp,
                  purpose: 'admin_test_nextsms_wa',
                  useTestEndpoint: useTestEndpoint ?? true,
                })),
                channel: 'whatsapp' as const,
              }
            : await sendNextSmsOtp({
                toPhone: targetPhone,
                otpCode: testOtp,
                purpose: 'admin_test_nextsms',
                useTestEndpoint,
              });

      await recordAuditLog(
        adminUser,
        'NEXTSMS_TEST_DISPATCH',
        'auth',
        maskPhoneNumber(targetPhone),
        { ok: result.ok, status: result.status, channel: result.channel || rawChannel, errorCode: result.errorCode },
        adminUser.ipAddress
      );

      res.status(result.ok ? 200 : 502).json({
        ok: result.ok,
        status: result.status,
        channel: result.channel || rawChannel,
        maskedPhone: maskPhoneNumber(targetPhone),
        providerMessageId: result.providerMessageId,
        smsCount: result.smsCount ?? 0,
        errorCode: result.errorCode,
        errorSummary: result.errorSummary,
        isTest: result.isTest,
      });
    } catch (err) {
      console.error('[NextSMS Test Dispatch Error]', err);
      res.status(500).json({ error: 'NextSMS test dispatch failed.' });
    }
  }
);

/**
 * GET /api/admin/auth/mfa/nextsms-balance
 * Super Admin only: quick live credit balance fetch from NextSMS API.
 */
adminAuthRouter.get(
  '/mfa/nextsms-balance',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (_req: AdminRequest, res: Response) => {
    try {
      const balance = await fetchNextSmsBalance();
      res.status(200).json({ balance });
    } catch (err) {
      console.error('[NextSMS Balance Error]', err);
      res.status(500).json({ error: 'Imeshindikana kusoma salio la NextSMS.' });
    }
  }
);

/**
 * GET /api/admin/auth/mfa/nextsms-dashboard
 * Super Admin only: live NextSMS balance, remote SMS history, credits used, and local OTP metrics.
 */
adminAuthRouter.get(
  '/mfa/nextsms-dashboard',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const limit = Number(req.query?.limit || 50);
      const from = typeof req.query?.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query?.to === 'string' ? req.query.to : undefined;
      const sentSince = typeof req.query?.sentSince === 'string' ? req.query.sentSince : undefined;
      const sentUntil = typeof req.query?.sentUntil === 'string' ? req.query.sentUntil : undefined;

      const dashboard = await fetchNextSmsDashboardSnapshot({
        limit,
        from,
        to,
        sentSince,
        sentUntil,
      });
      res.status(200).json({ dashboard });
    } catch (err) {
      console.error('[NextSMS Dashboard Error]', err);
      res.status(500).json({ error: 'Imeshindikana kupakia takwimu za NextSMS.' });
    }
  }
);

/**
 * GET /api/admin/auth/mfa/delivery-logs
 * Super Admin only: returns recent masked OTP delivery and callback status logs.
 */
adminAuthRouter.get(
  '/mfa/delivery-logs',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const limit = Number(req.query?.limit || 30);
      const logs = await listRecentOtpDeliveryLogs(limit);
      res.status(200).json({ logs });
    } catch (err) {
      console.error('[OTP Delivery Logs Error]', err);
      res.status(500).json({ error: 'Failed to load OTP delivery logs.' });
    }
  }
);

/**
 * POST /api/admin/auth/mfa/test-security-alert
 * Super Admin only: dispatches a real test login security email to the verified
 * Super Admin email address using Resend and returns delivery status (never secrets).
 */
adminAuthRouter.post(
  '/mfa/test-security-alert',
  requireAdminAuth,
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res: Response) => {
    try {
      const adminUser = req.adminUser!;
      const recipients = await getSuperAdminAlertRecipients();
      const result = await notifySuperAdminUserLogin({
        uid: adminUser.uid,
        fullName: 'Selvix Platform Owner (Test)',
        email: adminUser.email,
        role: adminUser.role,
        authMethod: 'Test Login Alert Verification',
        ipAddress: adminUser.ipAddress,
        userAgent: req.headers['user-agent'],
        isTest: true,
      });

      res.status(result.loginAlert.sent ? 200 : 503).json({
        ok: result.loginAlert.sent,
        provider: result.loginAlert.provider,
        recipientMasked: recipients[0] ? maskEmailForLog(recipients[0]) : null,
        messageId: result.loginAlert.messageId ?? null,
        error: result.loginAlert.error ?? null,
      });
    } catch (err) {
      console.error('[Test Security Alert Email Error]', err);
      res.status(500).json({ error: 'Failed to run security alert email test.' });
    }
  }
);
