import fs from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool, type PoolClient, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _dbSchemaVerified: boolean | undefined;
  var _dbSchemaPromise: Promise<void> | undefined;
  var _dbSchemaRetryAfter: number | undefined;
  var _usingBuiltInCloudSqlFallback: boolean | undefined;
}

const trackedPoolClients = new WeakSet<PoolClient>();

const TRANSIENT_PG_ERROR_CODES = new Set([
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (Cloud SQL waking up)
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
]);

function isIpv6ConnectionRefusedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  const msg = typeof record.message === 'string' ? record.message : '';
  if (
    (code === 'ECONNREFUSED' || code === 'ENETUNREACH' || code === 'EHOSTUNREACH') &&
    /:[0-9a-f]{0,4}:/i.test(msg)
  ) {
    return true;
  }
  return record.cause ? isIpv6ConnectionRefusedError(record.cause) : false;
}

function isAuthFailedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  if (code === '28P01' || code === '28000' || msg.includes('password authentication failed')) {
    return true;
  }
  return record.cause ? isAuthFailedError(record.cause) : false;
}

let lastDbOutageLogAt = 0;

export function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (isAuthFailedError(err) || isIpv6ConnectionRefusedError(err)) return true;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENETUNREACH' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === '57P03'
  ) {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  if (msg.includes('postgresql is not configured')) {
    return true;
  }
  return record.cause ? isDatabaseUnavailableError(record.cause) : false;
}

export function formatPostgresConnectionError(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : 'Unable to connect to PostgreSQL.';
  if (isAuthFailedError(err)) {
    return `${rawMessage} — Verify the PostgreSQL password in DATABASE_URL (URL-encode special characters like @ # : % / ? &; for Supabase pooler use username postgres.<project-ref>), or remove DATABASE_URL to use the built-in Cloud SQL variables.`;
  }
  if (isIpv6ConnectionRefusedError(err)) {
    return `${rawMessage} — Direct IPv6 PostgreSQL host is unreachable from this network. Use the IPv4 Session Pooler URL (e.g. aws-0-<region>.pooler.supabase.com:5432 with user postgres.<project-ref> and ?sslmode=require).`;
  }
  return rawMessage;
}

export function logDatabaseUnavailableOnce(context: string, err: unknown): void {
  const now = Date.now();
  if (now - lastDbOutageLogAt < 60_000) return;
  lastDbOutageLogAt = now;
  console.warn(`[${context}] ${formatPostgresConnectionError(err)}`);
}

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (isAuthFailedError(err) || isIpv6ConnectionRefusedError(err)) return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  if (typeof record.code === 'string' && TRANSIENT_PG_ERROR_CODES.has(record.code)) {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  if (
    msg.includes('connection terminated') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('socket hang up') ||
    msg.includes('econnreset') ||
    msg.includes('terminating connection due to administrator command')
  ) {
    return true;
  }
  return record.cause ? isTransientConnectionError(record.cause) : false;
}

function attachClientErrorGuard(client: PoolClient) {
  if (trackedPoolClients.has(client)) return;
  trackedPoolClients.add(client);

  // pg-pool detaches its idleListener while a client is checked out; keeping a
  // persistent error handler on the client prevents unhandled 'error' crashes if
  // Cloud SQL closes a socket mid-checkout or during scale-to-zero.
  client.on('error', (err) => {
    if (isTransientConnectionError(err)) {
      console.warn('[PostgreSQL Client] Transient connection closed:', err.message);
      return;
    }
    console.error('[PostgreSQL Client] Unexpected client error:', err.message);
  });
}

function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

interface ParsedPgPoolConfig {
  host: string;
  port: number;
  user?: string;
  password?: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean };
}

function parsePostgresConnectionUrl(rawInput: string): ParsedPgPoolConfig | null {
  let cleaned = rawInput.trim();
  // Strip accidental "DATABASE_URL=" prefix from pasted env entries
  cleaned = cleaned.replace(/^DATABASE_URL\s*=\s*/i, '').trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) return null;

  const schemeMatch = cleaned.match(/^(postgres(?:ql)?):\/\//i);
  if (!schemeMatch) {
    return null;
  }

  const afterScheme = cleaned.slice(schemeMatch[0].length);
  const lastAtIdx = afterScheme.lastIndexOf('@');

  let user: string | undefined;
  let password: string | undefined;
  let hostAndRest = afterScheme;

  if (lastAtIdx !== -1) {
    const authPart = afterScheme.slice(0, lastAtIdx);
    hostAndRest = afterScheme.slice(lastAtIdx + 1);
    const firstColonIdx = authPart.indexOf(':');
    if (firstColonIdx !== -1) {
      user = safeDecodeUriComponent(authPart.slice(0, firstColonIdx));
      password = safeDecodeUriComponent(authPart.slice(firstColonIdx + 1));
    } else {
      user = safeDecodeUriComponent(authPart);
    }
  }

  let parsedHostUrl: URL;
  try {
    parsedHostUrl = new URL(`postgresql://${hostAndRest}`);
  } catch {
    return null;
  }

  const host = parsedHostUrl.hostname.replace(/^\[|\]$/g, '');
  if (!host) return null;

  const parsedPort = parsedHostUrl.port ? Number(parsedHostUrl.port) : 5432;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5432;
  const dbPath = parsedHostUrl.pathname.replace(/^\/+/, '');
  const database = dbPath ? safeDecodeUriComponent(dbPath) : 'postgres';

  const sslMode = parsedHostUrl.searchParams.get('sslmode')?.toLowerCase();
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const useSsl =
    sslMode === 'disable'
      ? false
      : process.env.SQL_SSL === 'true' || Boolean(sslMode) || !isLocalHost;

  return {
    host,
    port,
    ...(user !== undefined ? { user } : {}),
    ...(password !== undefined ? { password } : {}),
    database,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

function isPrivateOrLocalDbHost(host?: string): boolean {
  if (!host) return true;
  const h = host.trim().toLowerCase();
  if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.startsWith('/')) {
    return true;
  }
  const parts = h.split('.');
  if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
    const [a, b] = parts.map(Number);
    if (a === 10 || a === 127) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function buildBuiltInCloudSqlPoolConfig() {
  const sqlHost = process.env.SQL_HOST?.trim();
  const sqlSslEnv = process.env.SQL_SSL?.trim().toLowerCase();
  const enableHostSsl =
    sqlSslEnv === 'require' || (sqlSslEnv === 'true' && !isPrivateOrLocalDbHost(sqlHost));
  return {
    host: sqlHost,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ...(enableHostSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

function hasBuiltInCloudSqlFallback(): boolean {
  const sqlHost = process.env.SQL_HOST?.trim() || '';
  return Boolean(
    sqlHost.startsWith('/app/cloudsql/') &&
      process.env.SQL_USER?.trim() &&
      process.env.SQL_DB_NAME?.trim()
  );
}

function isUsingCustomDatabaseUrl(): boolean {
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
  return Boolean(rawDatabaseUrl && parsePostgresConnectionUrl(rawDatabaseUrl));
}

function instantiatePgPool(poolConfig: PoolConfig): Pool {
  const instance = new Pool({
    ...poolConfig,
    max: 10,
    min: 0,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    maxLifetimeSeconds: 1800,
  });

  instance.on('connect', (client) => {
    attachClientErrorGuard(client);
  });

  instance.on('acquire', (client) => {
    attachClientErrorGuard(client);
  });

  instance.on('error', (err) => {
    if (isTransientConnectionError(err)) {
      console.warn('[PostgreSQL Pool] Idle connection recycled:', err.message);
      return;
    }
    console.error('Unexpected error on idle SQL pool client:', err.message);
  });

  return instance;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
    const parsedUrlConfig = rawDatabaseUrl ? parsePostgresConnectionUrl(rawDatabaseUrl) : null;

    if (rawDatabaseUrl && !parsedUrlConfig) {
      console.warn(
        '[PostgreSQL Config] Ignoring invalid DATABASE_URL; falling back to SQL_HOST settings.'
      );
    }

    const useFallback = Boolean(global._usingBuiltInCloudSqlFallback) && hasBuiltInCloudSqlFallback();
    const poolConfig =
      !useFallback && parsedUrlConfig ? parsedUrlConfig : buildBuiltInCloudSqlPoolConfig();

    global._postgresPool = instantiatePgPool(poolConfig);
  }
  return global._postgresPool;
};

let activePool = createPool();
export let db = drizzle(activePool, { schema });

export type DbInstance = typeof db;
export type DbTransaction = Parameters<Parameters<DbInstance['transaction']>[0]>[0];

function tryFallbackToBuiltInCloudSql(err: unknown): boolean {
  if (global._usingBuiltInCloudSqlFallback) return false;
  if (!isUsingCustomDatabaseUrl()) return false;
  if (!hasBuiltInCloudSqlFallback()) return false;
  if (!isDatabaseUnavailableError(err)) return false;

  global._usingBuiltInCloudSqlFallback = true;
  const oldPool = activePool;
  const nextPool = instantiatePgPool(buildBuiltInCloudSqlPoolConfig());
  global._postgresPool = nextPool;
  activePool = nextPool;
  db = drizzle(nextPool, { schema });
  global._dbSchemaVerified = false;
  global._dbSchemaRetryAfter = undefined;
  global._dbSchemaPromise = undefined;

  const fallbackReason = isAuthFailedError(err)
    ? 'external DATABASE_URL rejected login credentials'
    : 'external DATABASE_URL host was unreachable from preview';
  console.info(
    `[Database] Preview active on built-in Cloud SQL (${fallbackReason}; update DATABASE_URL in Settings > Secrets for production).`
  );
  oldPool.end().catch(() => {});
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isDatabaseConfigured(): boolean {
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
  if (rawDatabaseUrl && parsePostgresConnectionUrl(rawDatabaseUrl)) {
    return true;
  }
  return Boolean(
    process.env.SQL_HOST?.trim() &&
      process.env.SQL_USER?.trim() &&
      process.env.SQL_DB_NAME?.trim()
  );
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      error: 'PostgreSQL is not configured. Set DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME.',
    };
  }

  const runSelectOne = async (pool: Pool) => {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Database health check timed out.')), 5000)
      ),
    ]);
  };

  const poolAtStart = activePool;
  try {
    await runSelectOne(poolAtStart);
    return { configured: true, connected: true };
  } catch (err) {
    const swapped = poolAtStart !== activePool || tryFallbackToBuiltInCloudSql(err);
    if (swapped) {
      try {
        await runSelectOne(activePool);
        return { configured: true, connected: true };
      } catch (fallbackErr) {
        return {
          configured: true,
          connected: false,
          error: formatPostgresConnectionError(fallbackErr),
        };
      }
    }
    return {
      configured: true,
      connected: false,
      error: formatPostgresConnectionError(err),
    };
  }
}

async function ensureDatabaseSchemaOnce(): Promise<void> {
  if (global._dbSchemaVerified) return;
  if (!isDatabaseConfigured()) return;
  if (global._dbSchemaRetryAfter && Date.now() < global._dbSchemaRetryAfter) {
    return;
  }
  if (global._dbSchemaPromise) {
    return global._dbSchemaPromise;
  }

  const poolAtStart = activePool;
  let schemaPromise: Promise<void> | undefined;
  schemaPromise = (async () => {
    try {
      const checkRes = await poolAtStart.query<{
        tbl_cnt: number;
        col_cnt: number;
        can_create_public: boolean;
        owns_user_projects: boolean | null;
      }>(
        `SELECT
           (SELECT count(*)::int FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_name IN (
                'users',
                'selvix_user_roles',
                'referral_settings',
                'customer_stories',
                'workspace_integrations_catalog',
                'user_integration_connections',
                'user_auth_accounts',
                'password_reset_otps',
                'project_invitations',
                'ai_usage_logs',
                'ai_budget_settings',
                'security_events',
                'support_tickets',
                'support_ticket_messages',
                'discount_coupons',
                'platform_announcements',
                'platform_feature_flags',
                'database_backup_logs',
                'admin_alert_states',
                'enterprise_role_profiles',
                'project_memories',
                'project_checkpoints',
                'otp_challenges',
                'otp_delivery_logs',
                'admin_mfa_settings',
                'platform_security_state'
              )) AS tbl_cnt,
           (SELECT count(*)::int FROM information_schema.columns
            WHERE table_schema = 'public'
              AND (
                (table_name = 'user_projects' AND column_name = 'files_json') OR
                (table_name = 'user_projects' AND column_name = 'messages_json') OR
                (table_name = 'user_projects' AND column_name = 'versions_json') OR
                (table_name = 'selvix_user_roles' AND column_name = 'id') OR
                (table_name = 'platform_integrations' AND column_name = 'palmpesa_enabled') OR
                (table_name = 'platform_integrations' AND column_name = 'palmpesa_signing_secret_encrypted') OR
                (table_name = 'ai_system_settings' AND column_name = 'watermark_target_url') OR
                (table_name = 'payment_transactions' AND column_name = 'external_order_id') OR
                (table_name = 'payment_transactions' AND column_name = 'processed_event_ids_json') OR
                (table_name = 'payment_transactions' AND column_name = 'fulfilled_at') OR
                (table_name = 'in_app_notifications' AND column_name = 'id') OR
                (table_name = 'user_notification_states' AND column_name = 'id') OR
                (table_name = 'notification_settings' AND column_name = 'sound_enabled') OR
                (table_name = 'notification_media_assets' AND column_name = 'base64_data') OR
                (table_name = 'workspace_integrations_catalog' AND column_name = 'docs_url') OR
                (table_name = 'workspace_integrations_catalog' AND column_name = 'terms_url') OR
                (table_name = 'workspace_integrations_catalog' AND column_name = 'pricing_url') OR
                (table_name = 'workspace_integrations_catalog' AND column_name = 'provider_rules_url') OR
                (table_name = 'workspace_integrations_catalog' AND column_name = 'credentials_url') OR
                (table_name = 'user_auth_accounts' AND column_name = 'phone_normalized') OR
                (table_name = 'user_auth_accounts' AND column_name = 'phone_verified') OR
                (table_name = 'admin_mfa_settings' AND column_name = 'nextsms_config_encrypted') OR
                (table_name = 'users' AND column_name = 'session_revoked_at') OR
                (table_name = 'enterprise_role_profiles' AND column_name = 'custom_permissions_json')
              )) AS col_cnt,
           has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_public,
           (SELECT tableowner = current_user
              FROM pg_tables
             WHERE schemaname = 'public'
               AND tablename = 'user_projects'
             LIMIT 1) AS owns_user_projects`
      );
      const tblCount = checkRes.rows[0]?.tbl_cnt ?? 0;
      const colCount = checkRes.rows[0]?.col_cnt ?? 0;
      const canCreatePublic = Boolean(checkRes.rows[0]?.can_create_public);
      const ownsUserProjects = checkRes.rows[0]?.owns_user_projects ?? null;
      if (tblCount >= 26 && colCount >= 24) {
        global._dbSchemaVerified = true;
        return;
      }

      if (!canCreatePublic || ownsUserProjects === false) {
        // Non-owner runtime roles cannot execute DDL on schema public or alter owner-owned tables.
        // Skip automatic DDL so startup stays clean; optional migrations (e.g. 0004) are applied by the DB owner.
        global._dbSchemaVerified = true;
        console.info(
          '[PostgreSQL] Running with non-owner app role; skipping automatic DDL. Apply pending SQL migrations as database owner if needed.'
        );
        return;
      }

      // Ensure chat/history & additive PalmPesa payment columns exist even on incremental updates
      await poolAtStart.query(`
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS link_access TEXT NOT NULL DEFAULT 'view';
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS files_json JSONB;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS messages_json JSONB;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS versions_json JSONB;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS last_prompt TEXT;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS template_id TEXT;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS preview_image TEXT;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS starred BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE IF EXISTS user_projects ADD COLUMN IF NOT EXISTS published_at TIMESTAMP;

        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS docs_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS terms_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS pricing_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS provider_rules_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS credentials_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS created_by_label TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS created_by_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS limitations_text TEXT NOT NULL DEFAULT '';
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS uses_credits BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE IF EXISTS workspace_integrations_catalog ADD COLUMN IF NOT EXISTS supports_environment BOOLEAN NOT NULL DEFAULT false;

        ALTER TABLE IF EXISTS ai_system_settings ADD COLUMN IF NOT EXISTS watermark_target_url TEXT;

        ALTER TABLE IF EXISTS platform_integrations ADD COLUMN IF NOT EXISTS palmpesa_enabled BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE IF EXISTS platform_integrations ADD COLUMN IF NOT EXISTS palmpesa_key_encrypted TEXT;
        ALTER TABLE IF EXISTS platform_integrations ADD COLUMN IF NOT EXISTS palmpesa_signing_secret_encrypted TEXT;

        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS customer_name TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS external_order_id TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS provider_reference TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS provider_channel TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS provider_status TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS failure_reason TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS last_event_id TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS processed_event_ids_json JSONB;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS status_url TEXT;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS fulfilled_at TIMESTAMP;
        ALTER TABLE IF EXISTS payment_transactions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;

        CREATE INDEX IF NOT EXISTS idx_payment_transactions_external_order_id ON payment_transactions (external_order_id);

        CREATE TABLE IF NOT EXISTS in_app_notifications (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          image_url TEXT,
          cta_label TEXT,
          cta_url TEXT,
          kind TEXT NOT NULL DEFAULT 'announcement',
          target_mode TEXT NOT NULL DEFAULT 'all',
          target_uids_json JSONB,
          created_by TEXT NOT NULL DEFAULT 'system',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_in_app_notifications_created_at ON in_app_notifications (created_at DESC);

        CREATE TABLE IF NOT EXISTS user_notification_states (
          id TEXT PRIMARY KEY,
          notification_id TEXT NOT NULL,
          user_uid TEXT NOT NULL,
          read_at TIMESTAMP,
          deleted_at TIMESTAMP,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_user_notification_states_user_uid ON user_notification_states (user_uid);
        CREATE INDEX IF NOT EXISTS idx_user_notification_states_notif_id ON user_notification_states (notification_id);

        CREATE TABLE IF NOT EXISTS notification_settings (
          id TEXT PRIMARY KEY,
          sound_enabled BOOLEAN NOT NULL DEFAULT true,
          ringtone_asset_id TEXT,
          ringtone_name TEXT,
          ringtone_mime_type TEXT,
          updated_by TEXT,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS notification_media_assets (
          id TEXT PRIMARY KEY,
          asset_kind TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          original_name TEXT NOT NULL DEFAULT '',
          base64_data TEXT NOT NULL,
          byte_size INTEGER NOT NULL DEFAULT 0,
          uploaded_by TEXT NOT NULL DEFAULT 'admin',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS ai_usage_logs (
          id SERIAL PRIMARY KEY,
          provider TEXT NOT NULL,
          model TEXT NOT NULL,
          agent_role TEXT NOT NULL DEFAULT 'coder',
          user_uid TEXT,
          project_id TEXT,
          request_type TEXT NOT NULL DEFAULT 'build',
          status TEXT NOT NULL DEFAULT 'success',
          latency_ms INTEGER NOT NULL DEFAULT 0,
          input_tokens INTEGER NOT NULL DEFAULT 0,
          output_tokens INTEGER NOT NULL DEFAULT 0,
          total_tokens INTEGER NOT NULL DEFAULT 0,
          estimated_cost_micro_usd INTEGER NOT NULL DEFAULT 0,
          error_message TEXT,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at ON ai_usage_logs (created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_provider ON ai_usage_logs (provider);
        CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_uid ON ai_usage_logs (user_uid);

        CREATE TABLE IF NOT EXISTS ai_budget_settings (
          id TEXT PRIMARY KEY,
          monthly_budget_usd INTEGER NOT NULL DEFAULT 200,
          alert_threshold_pct INTEGER NOT NULL DEFAULT 80,
          per_user_daily_limit INTEGER NOT NULL DEFAULT 100,
          request_timeout_ms INTEGER NOT NULL DEFAULT 60000,
          disabled_models_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          fallback_order_json JSONB NOT NULL DEFAULT '["gemini","openrouter","deepseek","groq"]'::jsonb,
          provider_pricing_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_by TEXT,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS security_events (
          id SERIAL PRIMARY KEY,
          user_uid TEXT,
          email TEXT,
          event_type TEXT NOT NULL,
          severity TEXT NOT NULL DEFAULT 'low',
          risk_score INTEGER NOT NULL DEFAULT 0,
          ip_address TEXT,
          country_code TEXT,
          country_name TEXT,
          region TEXT,
          city TEXT,
          device_category TEXT,
          os TEXT,
          browser TEXT,
          user_agent TEXT,
          status TEXT NOT NULL DEFAULT 'recorded',
          details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events (created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_security_events_user_uid ON security_events (user_uid);

        CREATE TABLE IF NOT EXISTS support_tickets (
          id TEXT PRIMARY KEY,
          user_uid TEXT NOT NULL,
          user_email TEXT NOT NULL,
          user_name TEXT NOT NULL DEFAULT 'User',
          category TEXT NOT NULL DEFAULT 'support',
          priority TEXT NOT NULL DEFAULT 'medium',
          status TEXT NOT NULL DEFAULT 'open',
          subject TEXT NOT NULL,
          description TEXT NOT NULL,
          assigned_to TEXT,
          rating INTEGER,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets (created_at DESC);

        CREATE TABLE IF NOT EXISTS support_ticket_messages (
          id TEXT PRIMARY KEY,
          ticket_id TEXT NOT NULL,
          sender_uid TEXT NOT NULL,
          sender_email TEXT NOT NULL,
          sender_role TEXT NOT NULL DEFAULT 'user',
          message TEXT NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages (ticket_id);

        CREATE TABLE IF NOT EXISTS discount_coupons (
          id SERIAL PRIMARY KEY,
          code TEXT NOT NULL UNIQUE,
          description TEXT NOT NULL DEFAULT '',
          discount_type TEXT NOT NULL DEFAULT 'percent',
          discount_value INTEGER NOT NULL DEFAULT 10,
          max_uses INTEGER NOT NULL DEFAULT 100,
          used_count INTEGER NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT true,
          expires_at TIMESTAMP,
          created_by TEXT NOT NULL DEFAULT 'admin',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS platform_announcements (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          severity TEXT NOT NULL DEFAULT 'info',
          is_active BOOLEAN NOT NULL DEFAULT true,
          show_banner BOOLEAN NOT NULL DEFAULT false,
          created_by TEXT NOT NULL DEFAULT 'admin',
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS platform_feature_flags (
          key TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'platform',
          enabled BOOLEAN NOT NULL DEFAULT true,
          updated_by TEXT,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS database_backup_logs (
          id TEXT PRIMARY KEY,
          backup_type TEXT NOT NULL DEFAULT 'metadata_snapshot',
          status TEXT NOT NULL DEFAULT 'completed',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          retention_days INTEGER NOT NULL DEFAULT 30,
          notes TEXT NOT NULL DEFAULT '',
          initiated_by TEXT NOT NULL DEFAULT 'system',
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          completed_at TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS admin_alert_states (
          alert_id TEXT PRIMARY KEY,
          acknowledged_by TEXT NOT NULL,
          acknowledged_at TIMESTAMP NOT NULL DEFAULT NOW(),
          resolved_at TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS enterprise_role_profiles (
          user_uid TEXT PRIMARY KEY,
          enterprise_role TEXT NOT NULL DEFAULT 'read_only_analyst',
          assigned_by TEXT NOT NULL DEFAULT 'system',
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );

        ALTER TABLE ai_usage_logs ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS ai_usage_logs_select_policy ON ai_usage_logs;
        CREATE POLICY ai_usage_logs_select_policy ON ai_usage_logs
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics','system_ai_runtime']));
        DROP POLICY IF EXISTS ai_usage_logs_insert_policy ON ai_usage_logs;
        CREATE POLICY ai_usage_logs_insert_policy ON ai_usage_logs
          FOR INSERT TO public
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_ai_runtime','system_analytics']));

        ALTER TABLE ai_budget_settings ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS ai_budget_settings_select_policy ON ai_budget_settings;
        CREATE POLICY ai_budget_settings_select_policy ON ai_budget_settings
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_ai_runtime','system_analytics']));
        DROP POLICY IF EXISTS ai_budget_settings_write_policy ON ai_budget_settings;
        CREATE POLICY ai_budget_settings_write_policy ON ai_budget_settings
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS security_events_select_policy ON security_events;
        CREATE POLICY security_events_select_policy ON security_events
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics']));
        DROP POLICY IF EXISTS security_events_insert_policy ON security_events;
        CREATE POLICY security_events_insert_policy ON security_events
          FOR INSERT TO public
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap','system_analytics']));
        DROP POLICY IF EXISTS security_events_update_policy ON security_events;
        CREATE POLICY security_events_update_policy ON security_events
          FOR UPDATE TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS support_tickets_select_policy ON support_tickets;
        CREATE POLICY support_tickets_select_policy ON support_tickets
          FOR SELECT TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS support_tickets_insert_policy ON support_tickets;
        CREATE POLICY support_tickets_insert_policy ON support_tickets
          FOR INSERT TO public
          WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','user'])) OR (user_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS support_tickets_update_policy ON support_tickets;
        CREATE POLICY support_tickets_update_policy ON support_tickets
          FOR UPDATE TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));

        ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS support_ticket_messages_select_policy ON support_ticket_messages;
        CREATE POLICY support_ticket_messages_select_policy ON support_ticket_messages
          FOR SELECT TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS support_ticket_messages_insert_policy ON support_ticket_messages;
        CREATE POLICY support_ticket_messages_insert_policy ON support_ticket_messages
          FOR INSERT TO public
          WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (sender_uid = current_setting('app.current_uid', true) AND EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true))));

        ALTER TABLE discount_coupons ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS discount_coupons_select_policy ON discount_coupons;
        CREATE POLICY discount_coupons_select_policy ON discount_coupons
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
        DROP POLICY IF EXISTS discount_coupons_write_policy ON discount_coupons;
        CREATE POLICY discount_coupons_write_policy ON discount_coupons
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        ALTER TABLE platform_announcements ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS platform_announcements_select_policy ON platform_announcements;
        CREATE POLICY platform_announcements_select_policy ON platform_announcements
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));
        DROP POLICY IF EXISTS platform_announcements_write_policy ON platform_announcements;
        CREATE POLICY platform_announcements_write_policy ON platform_announcements
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        ALTER TABLE platform_feature_flags ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS platform_feature_flags_select_policy ON platform_feature_flags;
        CREATE POLICY platform_feature_flags_select_policy ON platform_feature_flags
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));
        DROP POLICY IF EXISTS platform_feature_flags_write_policy ON platform_feature_flags;
        CREATE POLICY platform_feature_flags_write_policy ON platform_feature_flags
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        ALTER TABLE database_backup_logs ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS database_backup_logs_select_policy ON database_backup_logs;
        CREATE POLICY database_backup_logs_select_policy ON database_backup_logs
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));
        DROP POLICY IF EXISTS database_backup_logs_write_policy ON database_backup_logs;
        CREATE POLICY database_backup_logs_write_policy ON database_backup_logs
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

        ALTER TABLE admin_alert_states ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS admin_alert_states_select_policy ON admin_alert_states;
        CREATE POLICY admin_alert_states_select_policy ON admin_alert_states
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
        DROP POLICY IF EXISTS admin_alert_states_write_policy ON admin_alert_states;
        CREATE POLICY admin_alert_states_write_policy ON admin_alert_states
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));

        ALTER TABLE enterprise_role_profiles ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS enterprise_role_profiles_select_policy ON enterprise_role_profiles;
        CREATE POLICY enterprise_role_profiles_select_policy ON enterprise_role_profiles
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
        DROP POLICY IF EXISTS enterprise_role_profiles_write_policy ON enterprise_role_profiles;
        CREATE POLICY enterprise_role_profiles_write_policy ON enterprise_role_profiles
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

        CREATE TABLE IF NOT EXISTS project_memories (
          project_id TEXT PRIMARY KEY,
          owner_uid TEXT NOT NULL,
          architecture_summary TEXT NOT NULL DEFAULT '',
          tech_stack TEXT NOT NULL DEFAULT 'react-vite',
          file_structure_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          design_system_json JSONB,
          implementation_decisions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          completed_features_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          pending_features_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          requirements_checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          known_bugs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          user_requirements_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          build_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          resource_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          last_inspected_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_project_memories_owner_uid ON project_memories (owner_uid);

        ALTER TABLE project_memories ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS project_memories_select_policy ON project_memories;
        CREATE POLICY project_memories_select_policy ON project_memories
          FOR SELECT TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS project_memories_write_policy ON project_memories;
        CREATE POLICY project_memories_write_policy ON project_memories
          FOR ALL TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)))
          WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

        CREATE TABLE IF NOT EXISTS project_checkpoints (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          owner_uid TEXT NOT NULL,
          label TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT 'ai',
          summary TEXT NOT NULL DEFAULT '',
          files_count INTEGER NOT NULL DEFAULT 0,
          added_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          modified_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          deleted_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          files_snapshot_json JSONB NOT NULL,
          validation_passed BOOLEAN,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_project_checkpoints_project_id ON project_checkpoints (project_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_project_checkpoints_owner_uid ON project_checkpoints (owner_uid);

        ALTER TABLE project_checkpoints ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS project_checkpoints_select_policy ON project_checkpoints;
        CREATE POLICY project_checkpoints_select_policy ON project_checkpoints
          FOR SELECT TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS project_checkpoints_write_policy ON project_checkpoints;
        CREATE POLICY project_checkpoints_write_policy ON project_checkpoints
          FOR ALL TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)))
          WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

        ALTER TABLE IF EXISTS user_auth_accounts ADD COLUMN IF NOT EXISTS phone_normalized TEXT;
        ALTER TABLE IF EXISTS user_auth_accounts ADD COLUMN IF NOT EXISTS phone_masked TEXT;
        ALTER TABLE IF EXISTS user_auth_accounts ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE IF EXISTS user_auth_accounts ADD COLUMN IF NOT EXISTS whatsapp_otp_enabled BOOLEAN NOT NULL DEFAULT false;
        CREATE INDEX IF NOT EXISTS idx_user_auth_accounts_phone_norm ON user_auth_accounts (phone_normalized);

        CREATE TABLE IF NOT EXISTS otp_challenges (
          id TEXT PRIMARY KEY,
          challenge_group_id TEXT NOT NULL,
          user_uid TEXT,
          purpose TEXT NOT NULL,
          channel TEXT NOT NULL,
          destination_hash TEXT NOT NULL,
          destination_masked TEXT NOT NULL,
          otp_hash TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 5,
          metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          ip_address TEXT,
          user_agent TEXT,
          expires_at TIMESTAMP NOT NULL,
          used_at TIMESTAMP,
          invalidated_at TIMESTAMP,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_otp_challenges_group ON otp_challenges (challenge_group_id);
        CREATE INDEX IF NOT EXISTS idx_otp_challenges_dest ON otp_challenges (destination_hash, purpose, created_at DESC);
        ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS otp_challenges_system_policy ON otp_challenges;
        CREATE POLICY otp_challenges_system_policy ON otp_challenges
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        CREATE TABLE IF NOT EXISTS otp_delivery_logs (
          id SERIAL PRIMARY KEY,
          challenge_id TEXT,
          provider TEXT NOT NULL,
          provider_message_id TEXT,
          destination_masked TEXT NOT NULL,
          purpose TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'queued',
          is_test BOOLEAN NOT NULL DEFAULT false,
          error_code TEXT,
          error_summary TEXT,
          callback_payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_otp_delivery_logs_created ON otp_delivery_logs (created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_otp_delivery_logs_msgid ON otp_delivery_logs (provider_message_id);
        ALTER TABLE otp_delivery_logs ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS otp_delivery_logs_select_policy ON otp_delivery_logs;
        CREATE POLICY otp_delivery_logs_select_policy ON otp_delivery_logs
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));
        DROP POLICY IF EXISTS otp_delivery_logs_write_policy ON otp_delivery_logs;
        CREATE POLICY otp_delivery_logs_write_policy ON otp_delivery_logs
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

        CREATE TABLE IF NOT EXISTS admin_mfa_settings (
          id TEXT PRIMARY KEY,
          whatsapp_otp_enabled BOOLEAN NOT NULL DEFAULT false,
          email_otp_enabled BOOLEAN NOT NULL DEFAULT true,
          require_both_channels BOOLEAN NOT NULL DEFAULT true,
          otp_expiry_minutes INTEGER NOT NULL DEFAULT 5,
          resend_cooldown_sec INTEGER NOT NULL DEFAULT 60,
          primary_whatsapp_encrypted TEXT,
          primary_whatsapp_masked TEXT,
          backup_whatsapp_encrypted TEXT,
          backup_whatsapp_masked TEXT,
          backup_email_encrypted TEXT,
          backup_email_masked TEXT,
          login_alert_whatsapp_enabled BOOLEAN NOT NULL DEFAULT true,
          login_alert_email_enabled BOOLEAN NOT NULL DEFAULT true,
          nextsms_config_encrypted TEXT,
          updated_by TEXT,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        ALTER TABLE admin_mfa_settings ADD COLUMN IF NOT EXISTS nextsms_config_encrypted TEXT;
        ALTER TABLE admin_mfa_settings ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS admin_mfa_settings_select_policy ON admin_mfa_settings;
        CREATE POLICY admin_mfa_settings_select_policy ON admin_mfa_settings
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));
        DROP POLICY IF EXISTS admin_mfa_settings_write_policy ON admin_mfa_settings;
        CREATE POLICY admin_mfa_settings_write_policy ON admin_mfa_settings
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

        -- Security Hardening Additive Migration
        ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS session_revoked_at TIMESTAMP;
        ALTER TABLE IF EXISTS enterprise_role_profiles ADD COLUMN IF NOT EXISTS custom_permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb;

        DROP POLICY IF EXISTS users_update_policy ON users;
        CREATE POLICY users_update_policy ON users
          FOR UPDATE TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap']));

        DROP POLICY IF EXISTS selvix_user_roles_insert_policy ON selvix_user_roles;
        CREATE POLICY selvix_user_roles_insert_policy ON selvix_user_roles
          FOR INSERT TO public
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));
        DROP POLICY IF EXISTS selvix_user_roles_update_policy ON selvix_user_roles;
        CREATE POLICY selvix_user_roles_update_policy ON selvix_user_roles
          FOR UPDATE TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

        DROP POLICY IF EXISTS admin_creds_all_policy ON admin_credentials;
        CREATE POLICY admin_creds_all_policy ON admin_credentials
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

        DROP POLICY IF EXISTS admin_sessions_select_policy ON admin_sessions;
        CREATE POLICY admin_sessions_select_policy ON admin_sessions
          FOR SELECT TO public
          USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])) OR (user_uid = current_setting('app.current_uid', true)));
        DROP POLICY IF EXISTS admin_sessions_all_policy ON admin_sessions;
        CREATE POLICY admin_sessions_all_policy ON admin_sessions
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

        CREATE TABLE IF NOT EXISTS platform_security_state (
          id TEXT PRIMARY KEY,
          lockdown_enabled BOOLEAN NOT NULL DEFAULT false,
          lockdown_reason TEXT NOT NULL DEFAULT '',
          lockdown_started_by TEXT,
          lockdown_started_at TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        ALTER TABLE platform_security_state ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS platform_security_state_select_policy ON platform_security_state;
        CREATE POLICY platform_security_state_select_policy ON platform_security_state
          FOR SELECT TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
        DROP POLICY IF EXISTS platform_security_state_write_policy ON platform_security_state;
        CREATE POLICY platform_security_state_write_policy ON platform_security_state
          FOR ALL TO public
          USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
          WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));
      `).catch((ddlErr: unknown) => {
        const msg = ddlErr instanceof Error ? ddlErr.message : String(ddlErr);
        const code =
          ddlErr && typeof ddlErr === 'object' && 'code' in ddlErr
            ? String((ddlErr as { code?: unknown }).code || '')
            : '';
        if (code === '42501' || /permission denied|must be owner/i.test(msg)) {
          console.info('[PostgreSQL] Skipping additive DDL for non-owner app role.');
          return;
        }
        console.warn('[PostgreSQL Additive Migration]', msg);
      });

      const candidateSchemaPaths = [
        path.resolve(process.cwd(), 'supabase', 'schema.sql'),
        typeof __dirname !== 'undefined'
          ? path.resolve(__dirname, 'supabase', 'schema.sql')
          : '',
      ].filter(Boolean);
      const schemaPath = candidateSchemaPaths.find((p) => fs.existsSync(p));
      if (!schemaPath) {
        global._dbSchemaVerified = true;
        return;
      }
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      if (schemaSql.trim()) {
        await poolAtStart.query(schemaSql);
        if (poolAtStart === activePool) {
          global._dbSchemaVerified = true;
          console.log('[PostgreSQL] Applied supabase/schema.sql to database.');
        }
      }
    } catch (err) {
      // Another request already swapped activePool to the built-in Cloud SQL fallback
      // while this query was in flight on the previous pool; ignore the stale error.
      if (poolAtStart !== activePool) {
        return;
      }
      if (tryFallbackToBuiltInCloudSql(err)) {
        return;
      }
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : 'Unable to verify database schema.';
      if (code === '42501' || /permission denied|must be owner/i.test(rawMsg)) {
        // Non-owner app roles cannot run DDL on schema public; avoid retrying on every request.
        global._dbSchemaVerified = true;
        console.info(
          '[PostgreSQL] Running with non-owner app role; skipping automatic DDL. Apply pending SQL migrations as database owner if needed.'
        );
        return;
      } else if (isAuthFailedError(err) || isIpv6ConnectionRefusedError(err)) {
        // Pause repeated failing schema checks for 60s to prevent log spam while allowing recovery.
        global._dbSchemaRetryAfter = Date.now() + 60_000;
        logDatabaseUnavailableOnce('PostgreSQL Schema Check', err);
        return;
      }
      console.warn('[PostgreSQL Schema Check]', formatPostgresConnectionError(err));
    } finally {
      if (global._dbSchemaPromise === schemaPromise) {
        global._dbSchemaPromise = undefined;
      }
    }
  })();

  global._dbSchemaPromise = schemaPromise;
  return schemaPromise;
}

let nextSmsColumnEnsured = false;
let nextSmsColumnRetryAfter = 0;

/**
 * Ensures the additive `nextsms_config_encrypted` column exists on `public.admin_mfa_settings`.
 * Safe and idempotent; returns false if the database role lacks DDL permission or table is missing.
 */
export async function ensureAdminMfaNextSmsColumn(): Promise<boolean> {
  if (nextSmsColumnEnsured) return true;
  if (!isDatabaseConfigured()) return false;
  if (Date.now() < nextSmsColumnRetryAfter) return false;

  try {
    const check = await activePool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'admin_mfa_settings'
           AND column_name = 'nextsms_config_encrypted'
       ) AS exists`
    );
    if (check.rows[0]?.exists) {
      nextSmsColumnEnsured = true;
      return true;
    }

    await activePool.query(
      `ALTER TABLE IF EXISTS public.admin_mfa_settings ADD COLUMN IF NOT EXISTS nextsms_config_encrypted TEXT;`
    );
    const verify = await activePool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'admin_mfa_settings'
           AND column_name = 'nextsms_config_encrypted'
       ) AS exists`
    );
    if (verify.rows[0]?.exists) {
      nextSmsColumnEnsured = true;
      return true;
    }
    return false;
  } catch (err) {
    // Retry at most once per 60s when DB role cannot run ALTER TABLE
    nextSmsColumnRetryAfter = Date.now() + 60_000;
    const msg = err instanceof Error ? err.message : String(err);
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === '42501' || /permission denied|must be owner/i.test(msg)) {
      console.info('[PostgreSQL NextSMS Column Check] Skipping ALTER TABLE for non-owner app role.');
      return false;
    }
    console.warn(
      '[PostgreSQL NextSMS Column Check]',
      formatPostgresConnectionError(err)
    );
    return false;
  }
}

/**
 * Executes a callback inside a PostgreSQL transaction with session-local RLS claims
 * (`app.current_uid` and `app.current_role`) so Row Level Security policies enforce
 * caller identity and role permissions at the database layer.
 */
export async function withRlsContext<T>(
  uid: string,
  role: string,
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'PostgreSQL is not configured. Set DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME.'
    );
  }

  if (!global._dbSchemaVerified) {
    await ensureDatabaseSchemaOnce();
  }

  const maxRetries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const poolAtStart = activePool;
    try {
      return await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_uid', ${uid}, true)`);
        await tx.execute(sql`SELECT set_config('app.current_role', ${role}, true)`);
        return fn(tx);
      });
    } catch (err) {
      lastError = err;
      const swapped = poolAtStart !== activePool || tryFallbackToBuiltInCloudSql(err);
      if (attempt < maxRetries && swapped) {
        await ensureDatabaseSchemaOnce();
        continue;
      }
      if (attempt < maxRetries && isTransientConnectionError(err)) {
        await sleep(350 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
