import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool, type PoolClient } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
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

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      Boolean(databaseUrl && !databaseUrl.includes('localhost') && !databaseUrl.includes('127.0.0.1'));

    const poolConfig = databaseUrl
      ? {
          connectionString: databaseUrl,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        }
      : {
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ...(process.env.SQL_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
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
