import { Router } from 'express';
import { eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { withRlsContext } from '../../db/index.ts';
import { adminCredentials, userRoles, users } from '../../db/schema.ts';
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
  verifyPassword,
  verifyTotpCode,
} from '../services/admin/cryptoSecurity.ts';

export const publicAuthRouter = Router();
export const adminAuthRouter = Router();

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
