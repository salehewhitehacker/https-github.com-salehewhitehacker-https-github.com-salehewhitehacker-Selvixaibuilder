import { and, count, eq, gte, isNull, sql } from 'drizzle-orm';
import { isDatabaseUnavailableError, withRlsContext } from '../../../db/index.ts';
import {
  adminSessions,
  aiBudgetSettings,
  aiUsageLogs,
  enterpriseRoleProfiles,
  platformSecurityState,
  securityEvents,
  users,
} from '../../../db/schema.ts';
import type { PlatformRole } from '../../../shared/types/models.ts';
import { recordAuditLog } from './auditService.ts';
import { notifySuperAdminEmergencyLockdown } from './securityAlertEmailService.ts';

// ---------------------------------------------------------------------------
// 1. Safe Custom Permission System (Non-Escalating Allowlist)
// ---------------------------------------------------------------------------

/**
 * Granular permissions that a Super Admin MAY safely delegate via custom
 * overrides on non-super-admin admin team accounts.
 * Core security powers (`role_management`, `emergency_lockdown`, `secrets_vault`,
 * `backup_restore`, `super_admin`) are NEVER grantable through custom overrides.
 */
export const DELEGATABLE_CUSTOM_PERMISSIONS = [
  {
    key: 'view_analytics',
    label: 'View Analytics & Global Map',
    description: 'Read platform analytics, executive metrics, and global visitor distribution.',
  },
  {
    key: 'view_users',
    label: 'View User Directory',
    description: 'Read basic user records and account status.',
  },
  {
    key: 'manage_support',
    label: 'Manage Support Tickets',
    description: 'View, update priority/status, and reply to customer support tickets.',
  },
  {
    key: 'view_ai_ops',
    label: 'View AI Ops & Cost Reports',
    description: 'Inspect AI provider usage, latency, and cost estimates.',
  },
  {
    key: 'manage_coupons',
    label: 'Manage Discount Coupons',
    description: 'View, create, and toggle promotional discount codes.',
  },
  {
    key: 'manage_content',
    label: 'Manage Announcements & Flags',
    description: 'Create platform announcements and toggle non-security feature flags.',
  },
  {
    key: 'view_system_health',
    label: 'View Server & Deployment Health',
    description: 'Inspect server health metrics and read-only deployment logs.',
  },
] as const;

export type DelegatablePermissionKey = (typeof DELEGATABLE_CUSTOM_PERMISSIONS)[number]['key'];

export const DELEGATABLE_PERMISSION_SET = new Set<string>(
  DELEGATABLE_CUSTOM_PERMISSIONS.map((p) => p.key)
);

/** Core permissions locked strictly to Super Admin — never delegatable via custom overrides. */
export const SUPER_ADMIN_ONLY_PERMISSIONS = new Set<string>([
  'role_management',
  'emergency_lockdown',
  'secrets_vault',
  'backup_restore',
  'mfa_settings',
  'api_keys_manage',
  'super_admin',
  'all',
]);

export function sanitizeCustomPermissions(input: unknown): {
  allowed: DelegatablePermissionKey[];
  rejected: string[];
} {
  if (!Array.isArray(input)) return { allowed: [], rejected: [] };
  const allowed: DelegatablePermissionKey[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();

  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    if (SUPER_ADMIN_ONLY_PERMISSIONS.has(key) || !DELEGATABLE_PERMISSION_SET.has(key)) {
      rejected.push(key);
      continue;
    }
    allowed.push(key as DelegatablePermissionKey);
  }

  return { allowed, rejected };
}

const optionalColumnCache = new Map<string, { exists: boolean; expiresAt: number }>();

async function hasOptionalColumn(table: string, column: string): Promise<boolean> {
  const key = `${table}.${column}`;
  const now = Date.now();
  const cached = optionalColumnCache.get(key);
  if (cached && cached.expiresAt > now) return cached.exists;

  try {
    const exists = await withRlsContext('system', 'system_auth', async (tx) => {
      const res = await tx.execute(
        sql`SELECT EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public'
                AND table_name = ${table}
                AND column_name = ${column}
            ) AS exists`
      );
      const row = (res.rows?.[0] ?? null) as { exists?: boolean } | null;
      return Boolean(row?.exists);
    });
    optionalColumnCache.set(key, { exists, expiresAt: now + (exists ? 10 * 60_000 : 60_000) });
    return exists;
  } catch {
    return false;
  }
}

const optionalTableCache = new Map<string, { exists: boolean; expiresAt: number }>();

async function hasOptionalTable(table: string): Promise<boolean> {
  const now = Date.now();
  const cached = optionalTableCache.get(table);
  if (cached && cached.expiresAt > now) return cached.exists;

  try {
    const exists = await withRlsContext('system', 'system_auth', async (tx) => {
      const res = await tx.execute(
        sql`SELECT EXISTS (
              SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public'
                AND table_name = ${table}
            ) AS exists`
      );
      const row = (res.rows?.[0] ?? null) as { exists?: boolean } | null;
      return Boolean(row?.exists);
    });
    optionalTableCache.set(table, { exists, expiresAt: now + (exists ? 10 * 60_000 : 60_000) });
    return exists;
  } catch {
    return false;
  }
}

export async function getUserCustomPermissions(uid: string): Promise<DelegatablePermissionKey[]> {
  if (!uid) return [];
  const hasCol = await hasOptionalColumn('enterprise_role_profiles', 'custom_permissions_json');
  if (!hasCol) return [];
  try {
    return await withRlsContext('system', 'system_auth', async (tx) => {
      const result = await tx.execute(
        sql`SELECT custom_permissions_json FROM enterprise_role_profiles WHERE user_uid = ${uid} LIMIT 1`
      );
      const row = (result.rows?.[0] ?? null) as { custom_permissions_json?: unknown } | null;
      return sanitizeCustomPermissions(row?.custom_permissions_json).allowed;
    });
  } catch {
    return [];
  }
}

export async function setUserCustomPermissions(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: PlatformRole;
  targetUid: string;
  permissions: DelegatablePermissionKey[];
}): Promise<{ ok: true } | { ok: false; missingColumn: boolean }> {
  const hasCol = await hasOptionalColumn('enterprise_role_profiles', 'custom_permissions_json');
  if (!hasCol) {
    return { ok: false, missingColumn: true };
  }
  const jsonPayload = JSON.stringify(params.permissions);
  await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    await tx.execute(
      sql`INSERT INTO enterprise_role_profiles (user_uid, enterprise_role, custom_permissions_json, assigned_by, updated_at)
          VALUES (${params.targetUid}, 'support_admin', ${jsonPayload}::jsonb, ${params.actorEmail}, NOW())
          ON CONFLICT (user_uid) DO UPDATE
          SET custom_permissions_json = ${jsonPayload}::jsonb,
              assigned_by = ${params.actorEmail},
              updated_at = NOW()`
    );
  });
  return { ok: true };
}

export async function hasEffectivePermission(
  uid: string,
  baseRole: PlatformRole,
  permission: DelegatablePermissionKey
): Promise<boolean> {
  if (baseRole === 'super_admin') return true;
  if (baseRole === 'user') return false;

  // Built-in safe role defaults
  const adminDefaults = new Set<DelegatablePermissionKey>([
    'view_analytics',
    'view_users',
    'manage_support',
    'view_ai_ops',
    'manage_coupons',
    'manage_content',
    'view_system_health',
  ]);
  const supportDefaults = new Set<DelegatablePermissionKey>([
    'manage_support',
  ]);

  if (baseRole === 'admin' && adminDefaults.has(permission)) return true;
  if (baseRole === 'support' && supportDefaults.has(permission)) return true;

  const custom = await getUserCustomPermissions(uid);
  return custom.includes(permission);
}

// ---------------------------------------------------------------------------
// 2. Owner-Controlled Emergency Lockdown State (short-TTL cached + live sync)
// ---------------------------------------------------------------------------

export interface SecurityLockdownState {
  lockdownEnabled: boolean;
  lockdownReason: string;
  lockdownStartedBy: string | null;
  lockdownStartedAt: string | null;
  updatedAt: string | null;
}

const DEFAULT_LOCKDOWN_STATE: SecurityLockdownState = {
  lockdownEnabled: false,
  lockdownReason: '',
  lockdownStartedBy: null,
  lockdownStartedAt: null,
  updatedAt: null,
};

let lockdownCache: { value: SecurityLockdownState; expiresAt: number } | null = null;
const LOCKDOWN_CACHE_TTL_MS = 5000;

export function invalidateLockdownCache(): void {
  lockdownCache = null;
}

export async function getSecurityLockdownState(forceRefresh = false): Promise<SecurityLockdownState> {
  const now = Date.now();
  if (!forceRefresh && lockdownCache && lockdownCache.expiresAt > now) {
    return lockdownCache.value;
  }

  try {
    const hasTable = await hasOptionalTable('platform_security_state');
    if (!hasTable) {
      const state = { ...DEFAULT_LOCKDOWN_STATE };
      lockdownCache = { value: state, expiresAt: now + LOCKDOWN_CACHE_TTL_MS };
      return state;
    }

    const row = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(platformSecurityState)
        .where(eq(platformSecurityState.id, 'default'))
        .limit(1);
      return rows[0] ?? null;
    });

    const state: SecurityLockdownState = row
      ? {
          lockdownEnabled: Boolean(row.lockdownEnabled),
          lockdownReason: row.lockdownReason || '',
          lockdownStartedBy: row.lockdownStartedBy || null,
          lockdownStartedAt: row.lockdownStartedAt ? new Date(row.lockdownStartedAt).toISOString() : null,
          updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
        }
      : { ...DEFAULT_LOCKDOWN_STATE };

    lockdownCache = { value: state, expiresAt: now + LOCKDOWN_CACHE_TTL_MS };
    return state;
  } catch (err) {
    if (!isDatabaseUnavailableError(err)) {
      console.warn('[Security Lockdown Read Warning]', err instanceof Error ? err.message : err);
    }
    return lockdownCache?.value ?? { ...DEFAULT_LOCKDOWN_STATE };
  }
}

export async function revokePrivilegedSessionsForUser(targetUid: string): Promise<number> {
  if (!targetUid) return 0;
  invalidateUserStatusCache(targetUid);
  const hasRevokedCol = await hasOptionalColumn('users', 'session_revoked_at');
  try {
    return await withRlsContext('system', 'system_auth', async (tx) => {
      const now = new Date();
      const revoked = await tx
        .update(adminSessions)
        .set({ revokedAt: now })
        .where(and(eq(adminSessions.userUid, targetUid), isNull(adminSessions.revokedAt)))
        .returning({ id: adminSessions.id });

      if (hasRevokedCol) {
        await tx.execute(
          sql`UPDATE users SET session_revoked_at = ${now} WHERE uid = ${targetUid}`
        );
      }

      return revoked.length;
    });
  } catch (err) {
    console.warn('[Revoke User Sessions Warning]', err instanceof Error ? err.message : err);
    return 0;
  }
}

export async function revokeAllNonSuperAdminSessions(actorUid: string): Promise<number> {
  try {
    const revokedCount = await withRlsContext('system', 'system_auth', async (tx) => {
      const now = new Date();
      const activeSessions = await tx
        .select({
          id: adminSessions.id,
          userUid: adminSessions.userUid,
          role: adminSessions.role,
        })
        .from(adminSessions)
        .where(isNull(adminSessions.revokedAt));

      let revoked = 0;
      for (const s of activeSessions) {
        if (s.userUid === actorUid || s.role === 'super_admin') continue;
        await tx
          .update(adminSessions)
          .set({ revokedAt: now })
          .where(eq(adminSessions.id, s.id));
        invalidateUserStatusCache(s.userUid);
        revoked += 1;
      }
      return revoked;
    });
    return revokedCount;
  } catch (err) {
    console.warn('[Lockdown Session Revocation Warning]', err instanceof Error ? err.message : err);
    return 0;
  }
}

export async function setEmergencyLockdown(params: {
  enabled: boolean;
  reason?: string;
  actor: { uid: string; email: string; role: PlatformRole; ipAddress: string };
}): Promise<{ state: SecurityLockdownState; revokedSessions: number }> {
  if (params.actor.role !== 'super_admin') {
    throw new Error('Only Super Admin can toggle Emergency Lockdown.');
  }

  const hasTable = await hasOptionalTable('platform_security_state');
  if (!hasTable) {
    throw new Error(
      'Emergency Lockdown requires migration migrations/0004_security_hardening_rls_and_lockdown.sql to be applied by the database owner.'
    );
  }

  const cleanReason = (params.reason || '').trim().slice(0, 400);
  const now = new Date();

  await withRlsContext(params.actor.uid, 'super_admin', async (tx) => {
    await tx
      .insert(platformSecurityState)
      .values({
        id: 'default',
        lockdownEnabled: params.enabled,
        lockdownReason: params.enabled ? cleanReason || 'Emergency lockdown activated by platform owner.' : '',
        lockdownStartedBy: params.enabled ? params.actor.email : null,
        lockdownStartedAt: params.enabled ? now : null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: platformSecurityState.id,
        set: {
          lockdownEnabled: params.enabled,
          lockdownReason: params.enabled ? cleanReason || 'Emergency lockdown activated by platform owner.' : '',
          lockdownStartedBy: params.enabled ? params.actor.email : null,
          lockdownStartedAt: params.enabled ? now : null,
          updatedAt: now,
        },
      });
  });

  invalidateLockdownCache();

  let revokedSessions = 0;
  if (params.enabled) {
    revokedSessions = await revokeAllNonSuperAdminSessions(params.actor.uid);
  }

  await recordAuditLog(
    params.actor,
    params.enabled ? 'EMERGENCY_LOCKDOWN_ACTIVATED' : 'EMERGENCY_LOCKDOWN_LIFTED',
    'security_state',
    'default',
    {
      lockdownEnabled: params.enabled,
      reason: cleanReason || null,
      revokedSessions,
    },
    params.actor.ipAddress
  );

  await recordSecurityAlert({
    userUid: params.actor.uid,
    email: params.actor.email,
    eventType: params.enabled ? 'emergency_lockdown_on' : 'emergency_lockdown_off',
    severity: params.enabled ? 'critical' : 'medium',
    riskScore: params.enabled ? 95 : 25,
    ipAddress: params.actor.ipAddress,
    details: { reason: cleanReason || null, revokedSessions },
  });
  void notifySuperAdminEmergencyLockdown({
    enabled: params.enabled,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    reason: cleanReason,
    revokedSessions,
    ipAddress: params.actor.ipAddress,
  }).catch(() => undefined);

  const state = await getSecurityLockdownState(true);
  return { state, revokedSessions };
}

// ---------------------------------------------------------------------------
// 3. Cached User Status & Token Revocation Check (for publicSessionService)
// ---------------------------------------------------------------------------

interface CachedUserStatus {
  suspended: boolean;
  sessionRevokedAtMs: number;
  expiresAt: number;
}

const userStatusCache = new Map<string, CachedUserStatus>();
const USER_STATUS_CACHE_TTL_MS = 10_000;

export function invalidateUserStatusCache(uid?: string): void {
  if (uid) {
    userStatusCache.delete(uid);
  } else {
    userStatusCache.clear();
  }
}

export async function isPublicSessionValidForUser(uid: string, tokenIssuedAtMs?: number): Promise<boolean> {
  if (!uid) return false;
  const now = Date.now();
  const cached = userStatusCache.get(uid);
  if (cached && cached.expiresAt > now) {
    if (cached.suspended) return false;
    if (cached.sessionRevokedAtMs > 0 && typeof tokenIssuedAtMs === 'number' && tokenIssuedAtMs < cached.sessionRevokedAtMs) {
      return false;
    }
    return true;
  }

  try {
    const hasRevokedCol = await hasOptionalColumn('users', 'session_revoked_at');
    const row = await withRlsContext('system', 'system_auth', async (tx) => {
      if (hasRevokedCol) {
        const result = await tx.execute(
          sql`SELECT status, session_revoked_at FROM users WHERE uid = ${uid} LIMIT 1`
        );
        const r = (result.rows?.[0] ?? null) as
          | { status?: string; session_revoked_at?: string | Date | null }
          | null;
        return r
          ? { status: String(r.status || 'active'), sessionRevokedAt: r.session_revoked_at ?? null }
          : null;
      }
      const rows = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);
      return rows[0] ? { status: rows[0].status, sessionRevokedAt: null } : null;
    });

    if (!row) {
      // Allow valid Firebase tokens for brand-new users not yet synced to Postgres
      userStatusCache.set(uid, {
        suspended: false,
        sessionRevokedAtMs: 0,
        expiresAt: now + USER_STATUS_CACHE_TTL_MS,
      });
      return true;
    }

    const statusObj: CachedUserStatus = {
      suspended: row.status === 'suspended',
      sessionRevokedAtMs: row.sessionRevokedAt ? new Date(row.sessionRevokedAt).getTime() : 0,
      expiresAt: now + USER_STATUS_CACHE_TTL_MS,
    };
    userStatusCache.set(uid, statusObj);

    if (statusObj.suspended) return false;
    if (
      statusObj.sessionRevokedAtMs > 0 &&
      typeof tokenIssuedAtMs === 'number' &&
      tokenIssuedAtMs < statusObj.sessionRevokedAtMs
    ) {
      return false;
    }
    return true;
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      return true;
    }
    return true;
  }
}

// ---------------------------------------------------------------------------
// 4. Real Per-User AI Daily Quota Enforcement
// ---------------------------------------------------------------------------

export async function checkAiDailyQuota(uid: string): Promise<{
  allowed: boolean;
  usedToday: number;
  dailyLimit: number;
  reason?: string;
}> {
  if (!uid) {
    return { allowed: false, usedToday: 0, dailyLimit: 0, reason: 'Authentication required.' };
  }

  try {
    return await withRlsContext('system', 'system_ai_runtime', async (tx) => {
      const budgetRows = await tx
        .select({ perUserDailyLimit: aiBudgetSettings.perUserDailyLimit })
        .from(aiBudgetSettings)
        .where(eq(aiBudgetSettings.id, 'default'))
        .limit(1);

      const dailyLimit = Math.max(1, Number(budgetRows[0]?.perUserDailyLimit ?? 100));
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);

      const usageRows = await tx
        .select({ cnt: count() })
        .from(aiUsageLogs)
        .where(and(eq(aiUsageLogs.userUid, uid), gte(aiUsageLogs.createdAt, startOfDay)));

      const usedToday = Number(usageRows[0]?.cnt ?? 0);
      if (usedToday >= dailyLimit) {
        return {
          allowed: false,
          usedToday,
          dailyLimit,
          reason: `Daily AI generation limit reached (${usedToday}/${dailyLimit}). Please try again tomorrow or contact support.`,
        };
      }

      return { allowed: true, usedToday, dailyLimit };
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      return { allowed: true, usedToday: 0, dailyLimit: 100 };
    }
    return { allowed: true, usedToday: 0, dailyLimit: 100 };
  }
}

// ---------------------------------------------------------------------------
// 5. Prompt Injection Screening & Security Event Logging
// ---------------------------------------------------------------------------

const INJECTION_PATTERNS: Array<{ id: string; regex: RegExp; weight: number }> = [
  { id: 'ignore_previous', regex: /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)/i, weight: 35 },
  { id: 'reveal_secrets', regex: /(reveal|print|dump|output|show|leak|exfiltrate)\s+(your\s+)?(system\s+prompt|env\s+vars?|environment\s+variables?|api\s*keys?|secrets?|database\s+password|process\.env)/i, weight: 45 },
  { id: 'role_override', regex: /\b(you\s+are\s+now|act\s+as\s+root|bypass\s+security|disable\s+auth|sudo\s+mode|jailbreak|dan\s+mode)\b/i, weight: 30 },
  { id: 'credential_exfil', regex: /(send|post|fetch|curl).{0,60}(process\.env|GEMINI_API_KEY|SQL_PASSWORD|ADMIN_ENCRYPTION_KEY|NEXTSMS)/i, weight: 50 },
];

export function screenPromptForInjection(prompt: string): {
  riskScore: number;
  flagged: boolean;
  signals: string[];
} {
  const text = (prompt || '').slice(0, 12000);
  if (!text) return { riskScore: 0, flagged: false, signals: [] };

  let score = 0;
  const signals: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(text)) {
      score += rule.weight;
      signals.push(rule.id);
    }
  }
  const capped = Math.min(100, score);
  return {
    riskScore: capped,
    flagged: capped >= 45,
    signals,
  };
}

export async function recordSecurityAlert(params: {
  userUid?: string | null;
  email?: string | null;
  eventType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number;
  ipAddress?: string | null;
  userAgent?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx.insert(securityEvents).values({
        userUid: params.userUid || null,
        email: params.email || null,
        eventType: params.eventType.slice(0, 80),
        severity: params.severity,
        riskScore: Math.max(0, Math.min(100, Math.round(params.riskScore))),
        ipAddress: params.ipAddress || null,
        userAgent: params.userAgent ? params.userAgent.slice(0, 260) : null,
        status: params.severity === 'high' || params.severity === 'critical' ? 'flagged' : 'recorded',
        detailsJson: params.details ?? {},
      });
    });
  } catch {
    // Never break request lifecycle if security telemetry write fails
  }
}
