import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import QRCode from 'qrcode';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { withRlsContext } from '../../db/index.ts';
import {
  adminCredentials,
  passwordResetOtps,
  platformIntegrations,
  userAuthAccounts,
  userRoles,
  users,
} from '../../db/schema.ts';
import {
  sendPasswordResetOtpEmail,
  sendWelcomeEmail,
} from '../services/emailService.ts';
import {
  issueGitHubStateToken,
  issuePublicSessionToken,
  resolveAuthenticatedPublicUser,
  verifyGitHubStateToken,
} from '../services/publicSessionService.ts';
import {
  AdminRequest,
  DEFAULT_OWNER_EMAIL,
  checkLoginRateLimit,
  extractClientIp,
  issueAdminSession,
  recordLoginFailure,
  requireAdminAuth,
  requireAdminRole,
  resetLoginFailures,
  revokeAdminSession,
  syncUserWithDefaultRole,
} from '../middleware/adminAuth.ts';
import { recordAuditLog } from '../services/admin/auditService.ts';
import {
  getWatermarkEntitlements,
  syncUserProjectsMetadata,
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
  fallback: { uid: string; email: string; fullName: string; role: string }
) {
  return {
    uid: fallback.uid,
    email: userRow?.email ?? fallback.email,
    fullName: userRow?.fullName ?? fallback.fullName,
    workspaceName: userRow?.workspaceName ?? `${(fallback.fullName || 'Selvix').split(' ')[0]} Studio`,
    region: userRow?.region ?? 'Africa / Global',
    planTier: userRow?.planTier ?? 'Free',
    monthlyCreditsLimit: userRow?.monthlyCreditsLimit ?? 30,
    topUpCredits: userRow?.topUpCredits ?? 0,
    templatesEnabled: Boolean(userRow?.templatesEnabled),
    role: fallback.role,
  };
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

function isAllowedOriginUrl(rawOrigin: string): boolean {
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host === 'selvixtech.online' ||
      host.endsWith('.selvixtech.online')
    );
  } catch {
    return false;
  }
}

function resolveGitHubCallbackUri(req: Request): { origin: string; redirectUri: string } {
  const explicitCallback = process.env.GITHUB_REDIRECT_URI?.trim();
  if (explicitCallback) {
    try {
      const parsed = new URL(explicitCallback);
      return {
        origin: parsed.origin,
        redirectUri: explicitCallback,
      };
    } catch {
      // ignore invalid override
    }
  }

  const envAppUrl = process.env.APP_URL?.trim();
  if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envAppUrl);
      const normalizedOrigin = parsed.origin;
      return {
        origin: normalizedOrigin,
        redirectUri: `${normalizedOrigin}/api/auth/github/callback`,
      };
    } catch {
      // ignore invalid APP_URL
    }
  }

  const queryOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
  if (queryOrigin && isAllowedOriginUrl(queryOrigin)) {
    const normalized = new URL(queryOrigin).origin;
    return {
      origin: normalized,
      redirectUri: `${normalized}/api/auth/github/callback`,
    };
  }

  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  const origin = hostHeader ? `${protoHeader}://${hostHeader}` : 'http://localhost:3000';
  return {
    origin,
    redirectUri: `${origin}/api/auth/github/callback`,
  };
}

async function resolveGitHubOAuthCredentials(): Promise<{
  clientId: string;
  clientSecret: string;
}> {
  const envClientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
  const envSecret = process.env.GITHUB_OAUTH_SECRET?.trim() || '';

  if (envClientId && envSecret) {
    return { clientId: envClientId, clientSecret: envSecret };
  }

  const dbSecret = await withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    return rows[0]?.githubOauthEncrypted ? decryptSecret(rows[0].githubOauthEncrypted) ?? '' : '';
  }).catch(() => '');

  return {
    clientId: envClientId,
    clientSecret: envSecret || dbSecret,
  };
}

function renderOAuthPopupHtml(messagePayload: Record<string, unknown>, title: string): string {
  const safeJson = JSON.stringify(messagePayload).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #070B14; color: #F8FAFC; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { padding: 24px 28px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.12); background: #0D1322; max-width: 380px; text-align: center; }
    p { font-size: 14px; color: #CBD5E1; margin: 8px 0 0; }
  </style>
</head>
<body>
  <div class="card">
    <strong>${title}</strong>
    <p>Inakamilisha kuingia... Dirisha hili litajifunga kiotomatiki.</p>
  </div>
  <script>
    (function() {
      var payload = ${safeJson};
      try {
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
          return;
        }
      } catch (e) {}
      window.location.href = '/';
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
    if ('role' in body && body.role !== undefined && body.role !== 'user') {
      const ipAddress = extractClientIp(req);
      await recordAuditLog(
        {
          uid: typeof body.uid === 'string' ? body.uid : 'unknown',
          email: typeof body.email === 'string' ? body.email : 'unknown',
          role: 'system_auth',
        },
        'PRIVILEGE_ESCALATION_BLOCKED',
        'auth',
        String(body.email ?? 'public_sync'),
        { attemptedRole: body.role },
        ipAddress
      );
      res.status(403).json({
        error: 'Forbidden: Public registration cannot assign administrative roles.',
      });
      return;
    }

    const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const workspaceName =
      typeof body.workspaceName === 'string' ? body.workspaceName.trim() : undefined;
    const region = typeof body.region === 'string' ? body.region.trim() : undefined;

    if (!uid || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid uid and email are required.' });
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

    res.json({
      ok: true,
      role: synced.role,
    });
  } catch (err) {
    console.error('[Auth Sync Error]', err);
    res.status(500).json({ error: 'Failed to synchronize user workspace record.' });
  }
});

/**
 * POST /api/auth/firebase-verify
 * Verifies a signed-in user's Firebase ID token on the server, syncs their PostgreSQL workspace
 * account strictly with `'user'` default role, and returns the authoritative user record.
 */
publicAuthRouter.post('/firebase-verify', async (req, res) => {
  try {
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

    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Authenticated account must have an email address.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const requestedName =
      typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : '';
    const fullName = requestedName || decoded.name || email.split('@')[0];

    const synced = await syncUserWithDefaultRole({
      uid: decoded.uid,
      email,
      fullName,
      allowOwnerBootstrap: false,
    });

    const userRecord = await withRlsContext(synced.uid, 'system_auth', async (tx) => {
      const rows = await tx.select().from(users).where(eq(users.uid, synced.uid));
      return rows[0] ?? null;
    });

    res.json({
      ok: true,
      user: {
        uid: synced.uid,
        email: userRecord?.email ?? email,
        fullName: userRecord?.fullName ?? fullName,
        workspaceName: userRecord?.workspaceName ?? `${fullName.split(' ')[0]} Studio`,
        region: userRecord?.region ?? 'Africa / Global',
        planTier: userRecord?.planTier ?? 'Free',
        monthlyCreditsLimit: userRecord?.monthlyCreditsLimit ?? 30,
        topUpCredits: userRecord?.topUpCredits ?? 0,
        templatesEnabled: Boolean(userRecord?.templatesEnabled),
        role: synced.role,
      },
    });
  } catch (err) {
    console.error('[Firebase Public Verify Error]', err);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
});

/**
 * GET /api/auth/entitlements?uid=...&projectId=...
 * Server-authoritative plan tier, credits balance, and watermark enforcement status.
 * Client UI, preview, ZIP export, and live deploy all respect this PostgreSQL truth.
 */
publicAuthRouter.get('/entitlements', async (req, res) => {
  try {
    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : undefined;
    const entitlements = await getWatermarkEntitlements(uid, projectId);
    res.json({ ok: true, entitlements });
  } catch (err) {
    console.error('[Auth Entitlements Error]', err);
    res.status(500).json({ error: 'Failed to load workspace entitlements.' });
  }
});

/**
 * POST /api/auth/projects/sync
 * Syncs workspace project metadata to PostgreSQL user_projects so Admin can view
 * every user project and toggle watermark visibility per project.
 * NEVER allows client to set watermarkOverride.
 */
publicAuthRouter.post('/projects/sync', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      ownerUid?: string;
      ownerEmail?: string;
      projects?: Array<{
        id: string;
        name: string;
        subdomainSlug?: string;
        filesCount?: number;
      }>;
    };
    const ownerUid = typeof body.ownerUid === 'string' ? body.ownerUid.trim() : '';
    if (!ownerUid) {
      res.status(400).json({ error: 'ownerUid is required.' });
      return;
    }
    await syncUserProjectsMetadata({
      ownerUid,
      ownerEmail: typeof body.ownerEmail === 'string' ? body.ownerEmail : '',
      projects: Array.isArray(body.projects) ? body.projects : [],
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[Projects Sync Error]', err);
    res.status(500).json({ error: 'Failed to sync workspace projects.' });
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
      return { userRow, role: roleRows[0]?.role ?? 'user' };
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
      user: formatPublicUserDto(data.userRow, {
        uid: data.userRow.uid,
        email: data.userRow.email,
        fullName: data.userRow.fullName,
        role: data.role,
      }),
    });
  } catch (err) {
    console.error('[Public Session Error]', err);
    res.status(500).json({ error: 'Unable to verify session.' });
  }
});

publicAuthRouter.post('/logout', (_req, res) => {
  res.clearCookie('svx_pub_sess', { path: '/' });
  res.json({ ok: true });
});

/**
 * GET /api/auth/github/url
 * Returns the direct GitHub OAuth authorize URL for popup login (oauth-integration skill).
 */
publicAuthRouter.get('/github/url', async (req, res) => {
  try {
    const { clientId, clientSecret } = await resolveGitHubOAuthCredentials();
    if (!clientId || !clientSecret) {
      res.status(400).json({
        error:
          'GitHub OAuth haijawashwa bado: weka GITHUB_CLIENT_ID na GITHUB_OAUTH_SECRET kwenye Secrets / .env za seva.',
      });
      return;
    }

    const { origin, redirectUri } = resolveGitHubCallbackUri(req);
    const state = issueGitHubStateToken({ origin, redirectUri });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
    });

    res.json({
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
      redirectUri,
    });
  } catch (err) {
    console.error('[GitHub OAuth URL Error]', err);
    res.status(500).json({ error: 'Failed to prepare GitHub sign-in URL.' });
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
    const { clientId, clientSecret } = await resolveGitHubOAuthCredentials();
    if (!clientId || !clientSecret) {
      res.status(500).send(
        renderOAuthPopupHtml(
          {
            type: 'SELVIX_GITHUB_AUTH_ERROR',
            error: 'GitHub OAuth credentials are not configured on the server.',
          },
          'GitHub Sign-In Failed'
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
        client_id: clientId,
        client_secret: clientSecret,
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
          'GitHub Sign-In Failed'
        )
      );
      return;
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'SELVIX-AI-STUDIO',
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
          'GitHub Sign-In Failed'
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
          'Email Required'
        )
      );
      return;
    }

    const email = primaryVerifiedEmail.trim().toLowerCase();
    const fullName = (ghUser.name || ghUser.login || email.split('@')[0]).trim();
    const candidateUid = `gh_${ghUser.id}`;

    const synced = await syncUserWithDefaultRole({
      uid: candidateUid,
      email,
      fullName,
      workspaceName: `${fullName.split(' ')[0]} Studio`,
      allowOwnerBootstrap: false,
    });

    const { userRecord, isFirstSignup } = await withRlsContext(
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

        if (existingAuth) {
          await tx
            .update(userAuthAccounts)
            .set({
              uid: synced.uid,
              authProvidersJson: Array.from(providers),
              githubId: String(ghUser.id),
              githubUsername: ghUser.login,
              avatarUrl: ghUser.avatar_url ?? existingAuth.avatarUrl,
              emailVerified: true,
              updatedAt: new Date(),
            })
            .where(eq(userAuthAccounts.id, existingAuth.id));
        } else {
          await tx.insert(userAuthAccounts).values({
            uid: synced.uid,
            email,
            authProvidersJson: Array.from(providers),
            githubId: String(ghUser.id),
            githubUsername: ghUser.login,
            avatarUrl: ghUser.avatar_url ?? null,
            emailVerified: true,
          });
        }

        return {
          userRecord: uRows[0] ?? null,
          isFirstSignup: !existingAuth?.welcomeEmailSentAt,
        };
      }
    );

    if (isFirstSignup) {
      sendWelcomeEmail({
        toEmail: email,
        fullName,
        loginProvider: 'github',
        studioUrl: parsedState.origin,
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
    setPublicSessionCookie(req, res, sessionToken);

    res.send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_SUCCESS',
          token: sessionToken,
          user: formatPublicUserDto(userRecord, {
            uid: synced.uid,
            email,
            fullName,
            role: synced.role,
          }),
        },
        'GitHub Sign-In Successful'
      )
    );
  } catch (err) {
    console.error('[GitHub OAuth Callback Error]', err);
    res.status(500).send(
      renderOAuthPopupHtml(
        {
          type: 'SELVIX_GITHUB_AUTH_ERROR',
          error: 'Imeshindwa kukamilisha kuingia kupitia GitHub. Tafadhali jaribu tena.',
        },
        'GitHub Sign-In Error'
      )
    );
  }
}

publicAuthRouter.get(['/github/callback', '/github/callback/'], handleGitHubOAuthCallback);

/**
 * POST /api/auth/register
 * Normal Email & Password account creation backed by PostgreSQL + automatic Welcome Email.
 */
publicAuthRouter.post('/register', async (req, res) => {
  const ipAddress = extractClientIp(req);
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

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

    const rateKey = `reg:${ipAddress}:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Majaribio mengi mno. Jaribu tena baada ya dakika ${Math.ceil(rate.retryAfterSec / 60)}.`,
      });
      return;
    }

    const existingCheck = await withRlsContext('system', 'system_auth', async (tx) => {
      const [authRows, userRows] = await Promise.all([
        tx.select().from(userAuthAccounts).where(eq(userAuthAccounts.email, email)),
        tx.select().from(users).where(eq(users.email, email)),
      ]);
      return { authRow: authRows[0] ?? null, userRow: userRows[0] ?? null };
    });

    if (existingCheck.authRow?.passwordHash || existingCheck.userRow) {
      res.status(409).json({
        error:
          'Akaunti yenye barua pepe hii tayari ipo. Badili kwenda Ingia (Log in) au tumia Umesahau nenosiri.',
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

    const userRecord = await withRlsContext(synced.uid, 'system_auth', async (tx) => {
      await tx
        .insert(userAuthAccounts)
        .values({
          uid: synced.uid,
          email,
          passwordHash,
          authProvidersJson: ['email'],
          emailVerified: false,
        })
        .onConflictDoUpdate({
          target: userAuthAccounts.email,
          set: {
            uid: synced.uid,
            passwordHash,
            authProvidersJson: ['email'],
            updatedAt: new Date(),
          },
        });
      const rows = await tx.select().from(users).where(eq(users.uid, synced.uid));
      return rows[0] ?? null;
    });

    const mailRes = await sendWelcomeEmail({
      toEmail: email,
      fullName,
      loginProvider: 'email',
    });

    if (mailRes.sent) {
      await withRlsContext(synced.uid, 'system_auth', async (tx) => {
        await tx
          .update(userAuthAccounts)
          .set({ welcomeEmailSentAt: new Date() })
          .where(eq(userAuthAccounts.email, email));
      }).catch(() => {});
    }

    const token = issuePublicSessionToken({
      uid: synced.uid,
      email,
      role: synced.role,
      provider: 'email',
    });
    setPublicSessionCookie(req, res, token);

    res.status(201).json({
      ok: true,
      token,
      emailSent: mailRes.sent,
      emailConfigured: mailRes.configured,
      user: formatPublicUserDto(userRecord, {
        uid: synced.uid,
        email,
        fullName,
        role: synced.role,
      }),
    });
  } catch (err) {
    console.error('[Public Register Error]', err);
    res.status(500).json({ error: 'Imeshindwa kufungua akaunti. Tafadhali jaribu tena.' });
  }
});

/**
 * POST /api/auth/login
 * Verifies email & password against PostgreSQL user_auth_accounts (with Firebase legacy fallback signal).
 */
publicAuthRouter.post('/login', async (req, res) => {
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

    res.json({
      ok: true,
      token,
      user: formatPublicUserDto(userRow, {
        uid: synced.uid,
        email,
        fullName: userRow?.fullName ?? email.split('@')[0],
        role: synced.role,
      }),
    });
  } catch (err) {
    console.error('[Public Login Error]', err);
    res.status(500).json({ error: 'Hitilafu ya kuingia. Tafadhali jaribu tena.' });
  }
});

/**
 * POST /api/auth/forgot-password/request-otp
 * Generates a 6-digit numeric OTP, stores its SHA-256 hash + 15-min expiry in PostgreSQL,
 * and sends it to the user's email.
 */
publicAuthRouter.post('/forgot-password/request-otp', async (req, res) => {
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
      // Do not reveal account absence; respond safely
      res.json({
        ok: true,
        emailSent: false,
        emailConfigured: true,
        expiresInMinutes: 15,
        message: `Kama barua pepe ${email} imesajiliwa, namba ya OTP yenye tarakimu 6 imetumwa.`,
      });
      return;
    }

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

    const mailRes = await sendPasswordResetOtpEmail({
      toEmail: email,
      fullName: userRecord.fullName,
      otpCode,
      expiresMinutes: 15,
    });

    if (!mailRes.configured) {
      res.status(503).json({
        error:
          'Huduma ya barua pepe (SMTP) haijasanidiwa bado kwenye seva. Tafadhali weka mipangilio ya cPanel Email (SMTP_HOST, SMTP_USER, SMTP_PASS) ili OTP zitumwe.',
        emailConfigured: false,
      });
      return;
    }

    if (!mailRes.sent) {
      res.status(502).json({
        error: `Imeshindwa kutuma OTP kwenda ${email}: ${mailRes.error || 'Angalia mipangilio ya SMTP.'}`,
        emailConfigured: true,
      });
      return;
    }

    res.json({
      ok: true,
      emailSent: true,
      emailConfigured: true,
      expiresInMinutes: 15,
      message: `Namba ya OTP yenye tarakimu 6 imetumwa kwenda ${email}. Angalia Inbox au Spam.`,
    });
  } catch (err) {
    console.error('[Request OTP Error]', err);
    res.status(500).json({ error: 'Imeshindwa kuandaa namba ya OTP. Jaribu tena.' });
  }
});

/**
 * POST /api/auth/forgot-password/verify-otp
 * Verifies 6-digit numeric OTP and resets user's password in PostgreSQL (+ Firebase if present).
 */
publicAuthRouter.post('/forgot-password/verify-otp', async (req, res) => {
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
    if (!constantTimeCompare(candidateHash, latestOtp.otpHash)) {
      await withRlsContext('system', 'system_auth', async (tx) => {
        await tx
          .update(passwordResetOtps)
          .set({ attempts: latestOtp.attempts + 1 })
          .where(eq(passwordResetOtps.id, latestOtp.id));
      });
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

      if (existingAuth) {
        await tx
          .update(userAuthAccounts)
          .set({
            uid: userRow.uid,
            passwordHash: nextHash,
            authProvidersJson: Array.from(providers),
            emailVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(userAuthAccounts.id, existingAuth.id));
      } else {
        await tx.insert(userAuthAccounts).values({
          uid: userRow.uid,
          email,
          passwordHash: nextHash,
          authProvidersJson: Array.from(providers),
          emailVerified: true,
        });
      }

      const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, userRow.id));
      return {
        userRow,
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
      user: formatPublicUserDto(result.userRow, {
        uid: result.userRow.uid,
        email,
        fullName: result.userRow.fullName,
        role: result.role,
      }),
    });
  } catch (err) {
    console.error('[Verify OTP Error]', err);
    res.status(500).json({ error: 'Imeshindwa kubadilisha nenosiri. Jaribu tena.' });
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

    res.json({
      needsBootstrap: !envPasscodeConfigured && !credRow,
      twoFactorEnabled: Boolean(credRow?.twoFactorEnabled),
      configuredUsername: process.env.ADMIN_USERNAME?.trim() || credRow?.username || 'admin',
      ownerEmailHint: DEFAULT_OWNER_EMAIL,
    });
  } catch (err) {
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

    if (username.length < 3 || password.length < 5) {
      res.status(400).json({
        error: 'Username must be at least 3 characters and password at least 5 characters.',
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
        error: `Forbidden: Initial Super Admin bootstrap is restricted to platform owner (${DEFAULT_OWNER_EMAIL}).`,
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

    await recordAuditLog(
      { uid: ownerUid, email: DEFAULT_OWNER_EMAIL, role: 'super_admin' },
      'OWNER_BOOTSTRAP',
      'auth',
      username,
      { username, ownerEmail: DEFAULT_OWNER_EMAIL },
      ipAddress
    );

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
    console.error('[Firebase Admin Login Error]', err);
    res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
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
