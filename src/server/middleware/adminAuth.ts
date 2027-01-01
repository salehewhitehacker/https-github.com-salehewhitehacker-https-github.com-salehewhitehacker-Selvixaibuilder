import { NextFunction, Request, Response } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { withRlsContext } from '../../db/index.ts';
import { adminSessions, userRoles, users } from '../../db/schema.ts';
import type { PlatformRole } from '../../shared/types/models.ts';
import { generateSessionToken, hashSessionToken } from '../services/admin/cryptoSecurity.ts';
import {
  getSecurityLockdownState,
  recordSecurityAlert,
} from '../services/admin/securityControlService.ts';

export const DEFAULT_OWNER_EMAIL = (
  process.env.PLATFORM_OWNER_EMAIL?.trim() || 'selvixtechnology@gmail.com'
).toLowerCase();

export interface AuthenticatedAdminContext {
  uid: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  authMethod: 'firebase_oauth' | 'admin_password';
  ipAddress: string;
}

export interface AdminRequest extends Request {
  adminUser?: AuthenticatedAdminContext;
}

const VALID_ROLES: PlatformRole[] = ['super_admin', 'admin', 'support', 'user'];
export function isValidPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && VALID_ROLES.includes(value as PlatformRole);
}

export function extractClientIp(req: Request): string {
  // Rely exclusively on Express req.ip, which respects `app.set('trust proxy', 1)`
  // so client-supplied X-Forwarded-For headers cannot bypass rate limits.
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').trim() || 'unknown';
}

export async function isUserAdminRole(uid: string): Promise<boolean> {
  if (!uid) return false;
  try {
    return await withRlsContext(uid, 'system_auth', async (tx) => {
      const userRows = await tx
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);
      if (!userRows[0] || userRows[0].status === 'suspended') return false;
      const roleRows = await tx
        .select({ role: userRoles.role })
        .from(userRoles)
        .where(eq(userRoles.userId, userRows[0].id))
        .limit(1);
      const role = roleRows[0]?.role;
      return role === 'super_admin' || role === 'admin' || role === 'support';
    });
  } catch {
    return false;
  }
}

// Strict Login Brute-Force Rate Limiter (5 failed attempts -> 15 min lockout)
interface LoginAttemptState {
  failedCount: number;
  windowStart: number;
  lockedUntil: number;
}
const loginAttempts = new Map<string, LoginAttemptState>();
const MAX_LOGIN_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }
  if (now - entry.windowStart > LOCKOUT_MS) {
    loginAttempts.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.windowStart > LOCKOUT_MS) {
    loginAttempts.set(key, { failedCount: 1, windowStart: now, lockedUntil: 0 });
    return;
  }
  const nextCount = entry.failedCount + 1;
  loginAttempts.set(key, {
    failedCount: nextCount,
    windowStart: entry.windowStart,
    lockedUntil: nextCount >= MAX_LOGIN_FAILURES ? now + LOCKOUT_MS : 0,
  });
}

export function resetLoginFailures(key: string): void {
  loginAttempts.delete(key);
}

/**
 * Ensures a user exists in PostgreSQL `users` and `user_roles`.
 * Public syncs ALWAYS enforce role `'user'` — never accepting a client-supplied role.
 */
export async function syncUserWithDefaultRole(params: {
  uid: string;
  email: string;
  fullName: string;
  workspaceName?: string;
  region?: string;
  allowOwnerBootstrap?: boolean;
}): Promise<{ userId: number; uid: string; role: PlatformRole; bootstrappedOwner: boolean }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  return withRlsContext(params.uid, 'system_auth', async (tx) => {
    const existingRows = await tx
      .select()
      .from(users)
      .where(eq(users.uid, params.uid));

    let userRow = existingRows[0];
    if (!userRow) {
      const byEmail = await tx
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail));
      if (byEmail[0]) {
        // Only link a real Firebase UID onto an existing placeholder row during verified auth/bootstrap
        if (params.allowOwnerBootstrap && !params.uid.startsWith('owner-')) {
          const updated = await tx
            .update(users)
            .set({
              uid: params.uid,
              fullName: params.fullName || byEmail[0].fullName,
              lastActiveAt: new Date(),
            })
            .where(eq(users.id, byEmail[0].id))
            .returning();
          userRow = updated[0];
        } else {
          const updated = await tx
            .update(users)
            .set({ lastActiveAt: new Date() })
            .where(eq(users.id, byEmail[0].id))
            .returning();
          userRow = updated[0];
        }
      } else {
        const inserted = await tx
          .insert(users)
          .values({
            uid: params.uid,
            email: normalizedEmail,
            fullName: params.fullName || normalizedEmail.split('@')[0],
            workspaceName: params.workspaceName || 'Selvix Workspace',
            region: params.region || 'Africa / Global',
            planTier: 'Free',
            creditsBalance: 30,
            monthlyCreditsLimit: 30,
            topUpCredits: 0,
            status: 'active',
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              email: normalizedEmail,
              lastActiveAt: new Date(),
            },
          })
          .returning();
        userRow = inserted[0];
      }
    } else {
      await tx
        .update(users)
        .set({ lastActiveAt: new Date() })
        .where(eq(users.id, userRow.id));
    }

    const roleRows = await tx
      .select()
      .from(userRoles)
      .where(eq(userRoles.userId, userRow.id));

    if (roleRows[0]) {
      const currentRole = isValidPlatformRole(roleRows[0].role) ? roleRows[0].role : 'user';
      // If public workspace sync pre-created a default 'user' row for the platform owner
      // before the owner ever signed in or bootstrapped, perform the one-time owner promotion
      // strictly when zero super_admin rows exist yet.
      if (
        params.allowOwnerBootstrap &&
        normalizedEmail === DEFAULT_OWNER_EMAIL &&
        currentRole === 'user' &&
        roleRows[0].assignedByUid === 'system_public_signup'
      ) {
        const existingSuperAdmins = await tx
          .select()
          .from(userRoles)
          .where(eq(userRoles.role, 'super_admin'));
        if (existingSuperAdmins.length === 0) {
          await withRlsContext(params.uid, 'owner_bootstrap', async (bootTx) => {
            await bootTx
              .update(userRoles)
              .set({
                role: 'super_admin',
                assignedByUid: params.uid,
                updatedAt: new Date(),
              })
              .where(eq(userRoles.userId, userRow.id));
          });
          return {
            userId: userRow.id,
            uid: userRow.uid,
            role: 'super_admin',
            bootstrappedOwner: true,
          };
        }
      }

      return {
        userId: userRow.id,
        uid: userRow.uid,
        role: currentRole,
        bootstrappedOwner: false,
      };
    }

    // Check if strict server-side owner bootstrap applies:
    // ONLY when allowOwnerBootstrap=true AND email matches PLATFORM_OWNER_EMAIL
    // AND zero super_admin rows currently exist in user_roles.
    let assignRole: PlatformRole = 'user';
    let bootstrappedOwner = false;
    if (params.allowOwnerBootstrap && normalizedEmail === DEFAULT_OWNER_EMAIL) {
      const existingSuperAdmins = await tx
        .select()
        .from(userRoles)
        .where(eq(userRoles.role, 'super_admin'));
      if (existingSuperAdmins.length === 0) {
        assignRole = 'super_admin';
        bootstrappedOwner = true;
      }
    }

    if (bootstrappedOwner) {
      await withRlsContext(params.uid, 'owner_bootstrap', async (bootTx) => {
        await bootTx
          .insert(userRoles)
          .values({
            userId: userRow.id,
            role: 'super_admin',
            assignedByUid: params.uid,
          })
          .onConflictDoNothing({ target: userRoles.userId });
      });
    } else {
      await tx
        .insert(userRoles)
        .values({
          userId: userRow.id,
          role: 'user',
          assignedByUid: 'system_public_signup',
        })
        .onConflictDoNothing({ target: userRoles.userId });
    }

    return {
      userId: userRow.id,
      uid: userRow.uid,
      role: assignRole,
      bootstrappedOwner,
    };
  });
}

export async function issueAdminSession(params: {
  uid: string;
  role: PlatformRole;
  authMethod: 'firebase_oauth' | 'admin_password';
  ipAddress: string;
}): Promise<string> {
  const { rawToken, tokenHash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8h secure expiry

  await withRlsContext(params.uid, 'system_auth', async (tx) => {
    await tx.insert(adminSessions).values({
      tokenHash,
      userUid: params.uid,
      role: params.role,
      authMethod: params.authMethod,
      ipAddress: params.ipAddress,
      expiresAt,
    });
  });

  return rawToken;
}

export async function revokeAdminSession(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(eq(adminSessions.tokenHash, tokenHash));
  });
}

/**
 * Middleware: Verifies Bearer token (either opaque server-issued admin session token
 * OR Firebase ID Token), then looks up authoritative user & role from PostgreSQL `user_roles`.
 * Never trusts any role sent from the frontend.
 */
export async function requireAdminAuth(
  req: AdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  const ipAddress = extractClientIp(req);

  try {
    // 1) Check server-issued opaque admin session token first
    const tokenHash = hashSessionToken(token);
    const sessionLookup = await withRlsContext('system', 'system_auth', async (tx) => {
      const now = new Date();
      const rows = await tx
        .select()
        .from(adminSessions)
        .where(
          and(
            eq(adminSessions.tokenHash, tokenHash),
            isNull(adminSessions.revokedAt),
            gt(adminSessions.expiresAt, now)
          )
        );
      if (!rows[0]) return null;

      const userRows = await tx
        .select()
        .from(users)
        .where(eq(users.uid, rows[0].userUid));
      if (!userRows[0] || userRows[0].status === 'suspended') return null;

      const roleRows = await tx
        .select()
        .from(userRoles)
        .where(eq(userRoles.userId, userRows[0].id));
      const authoritativeRole = roleRows[0]?.role;
      if (!isValidPlatformRole(authoritativeRole)) return null;

      return {
        uid: userRows[0].uid,
        email: userRows[0].email,
        fullName: userRows[0].fullName,
        role: authoritativeRole,
        authMethod:
          rows[0].authMethod === 'firebase_oauth' ? 'firebase_oauth' : 'admin_password',
      } as const;
    });

    if (sessionLookup) {
      // Enforce Owner-Controlled Emergency Lockdown for non-super-admin sessions
      if (sessionLookup.role !== 'super_admin') {
        const lockdown = await getSecurityLockdownState();
        if (lockdown.lockdownEnabled) {
          await recordSecurityAlert({
            userUid: sessionLookup.uid,
            email: sessionLookup.email,
            eventType: 'lockdown_blocked_access',
            severity: 'high',
            riskScore: 70,
            ipAddress,
            details: { path: req.originalUrl, method: req.method, role: sessionLookup.role },
          });
          res.status(423).json({
            error: lockdown.lockdownReason
              ? `Platform is in Emergency Lockdown: ${lockdown.lockdownReason}`
              : 'Platform is currently in Emergency Lockdown. Only the Super Admin can access administrative controls.',
            lockdownEnabled: true,
          });
          return;
        }
      }
      req.adminUser = { ...sessionLookup, ipAddress };
      next();
      return;
    }

    // 2) Fallback: Verify Firebase ID Token directly via Firebase Admin SDK
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();
    if (!email) {
      res.status(401).json({ error: 'Unauthorized: Account email missing on token.' });
      return;
    }

    const synced = await syncUserWithDefaultRole({
      uid: decoded.uid,
      email,
      fullName: decoded.name || email.split('@')[0],
      allowOwnerBootstrap: false,
    });

    // Reject suspended accounts even on Firebase bearer auth
    const isActive = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);
      return rows[0]?.status !== 'suspended';
    });
    if (!isActive) {
      res.status(403).json({ error: 'Forbidden: Account is suspended.' });
      return;
    }

    if (synced.role !== 'super_admin') {
      const lockdown = await getSecurityLockdownState();
      if (lockdown.lockdownEnabled) {
        await recordSecurityAlert({
          userUid: decoded.uid,
          email,
          eventType: 'lockdown_blocked_access',
          severity: 'high',
          riskScore: 70,
          ipAddress,
          details: { path: req.originalUrl, method: req.method, role: synced.role },
        });
        res.status(423).json({
          error: lockdown.lockdownReason
            ? `Platform is in Emergency Lockdown: ${lockdown.lockdownReason}`
            : 'Platform is currently in Emergency Lockdown. Only the Super Admin can access administrative controls.',
          lockdownEnabled: true,
        });
        return;
      }
    }

    req.adminUser = {
      uid: decoded.uid,
      email,
      fullName: decoded.name || email.split('@')[0],
      role: synced.role,
      authMethod: 'firebase_oauth',
      ipAddress,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired credentials.' });
  }
}

export function requireAdminRole(allowedRoles: PlatformRole[]) {
  return (req: AdminRequest, res: Response, next: NextFunction): void => {
    if (!req.adminUser) {
      res.status(401).json({ error: 'Unauthorized: Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.adminUser.role)) {
      void recordSecurityAlert({
        userUid: req.adminUser.uid,
        email: req.adminUser.email,
        eventType: 'unauthorized_role_access',
        severity: 'high',
        riskScore: 75,
        ipAddress: req.adminUser.ipAddress,
        details: {
          method: req.method,
          path: req.originalUrl,
          role: req.adminUser.role,
          allowedRoles,
        },
      });
      res.status(403).json({
        error: `Forbidden: Role "${req.adminUser.role}" does not have permission for this administrative resource.`,
      });
      return;
    }

    next();
  };
}
