import fs from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool, type PoolClient } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _dbSchemaVerified: boolean | undefined;
  var _dbSchemaPromise: Promise<void> | undefined;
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

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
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

export const createPool = () => {
  if (!global._postgresPool) {
    const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
    const parsedUrlConfig = rawDatabaseUrl ? parsePostgresConnectionUrl(rawDatabaseUrl) : null;

    if (rawDatabaseUrl && !parsedUrlConfig) {
      console.warn(
        '[PostgreSQL Config] Ignoring invalid DATABASE_URL; falling back to SQL_HOST settings.'
      );
    }

    const sqlHost = process.env.SQL_HOST?.trim();
    const sqlSslEnv = process.env.SQL_SSL?.trim().toLowerCase();
    const enableHostSsl =
      sqlSslEnv === 'require' || (sqlSslEnv === 'true' && !isPrivateOrLocalDbHost(sqlHost));

    const poolConfig = parsedUrlConfig
      ? parsedUrlConfig
      : {
          host: sqlHost,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ...(enableHostSsl ? { ssl: { rejectUnauthorized: false } } : {}),
        };

    global._postgresPool = new Pool({
      ...poolConfig,
      max: 10,
      min: 0,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      maxLifetimeSeconds: 1800,
    });

    global._postgresPool.on('connect', (client) => {
      attachClientErrorGuard(client);
    });

    global._postgresPool.on('acquire', (client) => {
      attachClientErrorGuard(client);
    });

    global._postgresPool.on('error', (err) => {
      if (isTransientConnectionError(err)) {
        console.warn('[PostgreSQL Pool] Idle connection recycled:', err.message);
        return;
      }
      console.error('Unexpected error on idle SQL pool client:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export type DbInstance = typeof db;
export type DbTransaction = Parameters<Parameters<DbInstance['transaction']>[0]>[0];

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

  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Database health check timed out.')), 5000)
      ),
    ]);
    return { configured: true, connected: true };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Unable to connect to PostgreSQL.',
    };
  }
}

async function ensureDatabaseSchemaOnce(): Promise<void> {
  if (global._dbSchemaVerified) return;
  if (!isDatabaseConfigured()) return;
  if (global._dbSchemaPromise) {
    return global._dbSchemaPromise;
  }

  global._dbSchemaPromise = (async () => {
    try {
      const checkRes = await pool.query<{ tbl_cnt: number; col_cnt: number }>(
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
                'project_invitations'
              )) AS tbl_cnt,
           (SELECT count(*)::int FROM information_schema.columns
            WHERE table_schema = 'public'
              AND (
                (table_name = 'user_projects' AND column_name = 'files_json') OR
                (table_name = 'user_projects' AND column_name = 'messages_json') OR
                (table_name = 'user_projects' AND column_name = 'versions_json') OR
                (table_name = 'selvix_user_roles' AND column_name = 'id')
              )) AS col_cnt`
      );
      const tblCount = checkRes.rows[0]?.tbl_cnt ?? 0;
      const colCount = checkRes.rows[0]?.col_cnt ?? 0;
      if (tblCount >= 9 && colCount >= 4) {
        global._dbSchemaVerified = true;
        return;
      }

      // Ensure chat/history columns exist even on incremental updates
      await pool.query(`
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
      `).catch(() => {});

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
        await pool.query(schemaSql);
        global._dbSchemaVerified = true;
        console.log('[PostgreSQL] Applied supabase/schema.sql to database.');
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : 'Unable to verify database schema.';
      if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
        // Non-owner app roles cannot run DDL on schema public; avoid retrying on every request.
        global._dbSchemaVerified = true;
      }
      console.warn('[PostgreSQL Schema Check]', msg);
    } finally {
      global._dbSchemaPromise = undefined;
    }
  })();

  return global._dbSchemaPromise;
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
    try {
      return await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_uid', ${uid}, true)`);
        await tx.execute(sql`SELECT set_config('app.current_role', ${role}, true)`);
        return fn(tx);
      });
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientConnectionError(err)) {
        await sleep(350 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
