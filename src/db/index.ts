import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export type DbInstance = typeof db;
export type DbTransaction = Parameters<Parameters<DbInstance['transaction']>[0]>[0];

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
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.current_uid', ${uid}, true)`);
    await tx.execute(sql`SELECT set_config('app.current_role', ${role}, true)`);
    return fn(tx);
  });
}
