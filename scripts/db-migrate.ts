import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { createPool, formatPostgresConnectionError } from '../src/db/index.ts';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');
const REQUIRED_CATALOG_COLUMNS = [
  'docs_url',
  'terms_url',
  'pricing_url',
  'provider_rules_url',
  'credentials_url',
];

const DESTRUCTIVE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'DROP TABLE', regex: /\bDROP\s+TABLE\b/i },
  { label: 'DROP COLUMN', regex: /\bDROP\s+COLUMN\b/i },
  { label: 'TRUNCATE', regex: /\bTRUNCATE\s+(?:TABLE\s+)?/i },
  { label: 'DROP DATABASE', regex: /\bDROP\s+DATABASE\b/i },
  { label: 'DROP SCHEMA', regex: /\bDROP\s+SCHEMA\b/i },
];

interface AppliedMigrationRow {
  id: string;
  checksum: string;
  applied_at: string;
  execution_ms: number;
}

interface MigrationReport {
  timestamp: string;
  status: 'ok' | 'failed';
  mode: 'apply' | 'status';
  applied: string[];
  skipped: string[];
  pending: string[];
  backupCreated: boolean;
  backupPath?: string;
  verifiedCatalogColumns: Array<{
    column_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
  }>;
  missingCatalogColumns: string[];
  catalogColumnCount: number;
  error?: string;
}

function parseArgs(argv: string[]) {
  const args = {
    statusOnly: false,
    backup: false,
    verifyCatalog: false,
    reportPath: '',
    backupDir: process.env.BACKUP_ROOT || path.resolve(process.env.HOME || process.cwd(), 'selvix-backups', 'db'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--status' || a === '--dry-run') args.statusOnly = true;
    else if (a === '--backup') args.backup = true;
    else if (a === '--verify-catalog') args.verifyCatalog = true;
    else if (a === '--report' && argv[i + 1]) {
      args.reportPath = argv[++i];
    } else if (a === '--backup-dir' && argv[i + 1]) {
      args.backupDir = argv[++i];
    }
  }
  return args;
}

function stripSqlComments(sqlText: string): string {
  return sqlText
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ');
}

function assertSafeSql(fileName: string, sqlText: string): void {
  const cleaned = stripSqlComments(sqlText);
  for (const rule of DESTRUCTIVE_PATTERNS) {
    if (rule.regex.test(cleaned)) {
      throw new Error(
        `Refusing to run migration "${fileName}": contains forbidden destructive statement (${rule.label}).`
      );
    }
  }
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function tryCreatePgDumpBackup(backupDir: string): { created: boolean; path?: string; note?: string } {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    return { created: false, note: 'DATABASE_URL not set; skipping pg_dump backup.' };
  }
  try {
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outFile = path.join(backupDir, `pre-migrate-${stamp}.sql`);
    execFileSync('pg_dump', ['--no-owner', '--no-privileges', '--file', outFile, dbUrl], {
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: 120_000,
    });
    fs.chmodSync(outFile, 0o600);
    return { created: true, path: outFile };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { created: false, note: `pg_dump unavailable or skipped (${msg.slice(0, 140)}).` };
  }
}

function writeReport(reportPath: string, report: MigrationReport): void {
  if (!reportPath) return;
  const resolved = path.resolve(process.cwd(), reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, JSON.stringify(report, null, 2), 'utf8');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const report: MigrationReport = {
    timestamp: new Date().toISOString(),
    status: 'ok',
    mode: args.statusOnly ? 'status' : 'apply',
    applied: [],
    skipped: [],
    pending: [],
    backupCreated: false,
    verifiedCatalogColumns: [],
    missingCatalogColumns: [],
    catalogColumnCount: 0,
  };

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory not found: ${MIGRATIONS_DIR}`);
  }

  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const pool = createPool();
  const client = await pool.connect();

  try {
    // Safety-validate every migration file before executing anything
    const fileEntries = migrationFiles.map((fileName) => {
      const fullPath = path.join(MIGRATIONS_DIR, fileName);
      const sqlText = fs.readFileSync(fullPath, 'utf8');
      assertSafeSql(fileName, sqlText);
      return {
        id: fileName,
        sqlText,
        checksum: sha256(sqlText),
      };
    });

    const privRes = await client.query<{ current_user: string; can_create: boolean }>(`
      SELECT current_user, has_schema_privilege(current_user, 'public', 'CREATE') AS can_create
    `);
    const currentDbUser = privRes.rows[0]?.current_user || 'unknown';
    const canCreatePublic = Boolean(privRes.rows[0]?.can_create);

    const hasTrackingTableRes = await client.query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'schema_migrations'
      ) AS exists
    `);
    let hasTrackingTable = Boolean(hasTrackingTableRes.rows[0]?.exists);

    if (!args.statusOnly && canCreatePublic) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          id TEXT PRIMARY KEY,
          checksum TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          execution_ms INTEGER NOT NULL DEFAULT 0
        )
      `);
      hasTrackingTable = true;
    }

    let appliedMap = new Map<string, AppliedMigrationRow>();
    if (hasTrackingTable) {
      const rows = await client.query<AppliedMigrationRow>(
        'SELECT id, checksum, applied_at::text, execution_ms FROM public.schema_migrations ORDER BY id ASC'
      );
      appliedMap = new Map(rows.rows.map((r) => [r.id, r]));
    }

    const toApply: typeof fileEntries = [];
    for (const entry of fileEntries) {
      const existing = appliedMap.get(entry.id);
      if (existing) {
        if (existing.checksum !== entry.checksum) {
          console.warn(
            `[db-migrate] WARNING: Applied migration "${entry.id}" checksum changed on disk. Skipping to protect production state.`
          );
        }
        report.skipped.push(entry.id);
      } else {
        toApply.push(entry);
        report.pending.push(entry.id);
      }
    }

    if (args.statusOnly) {
      console.log(
        `[db-migrate] Status: ${report.skipped.length} applied, ${report.pending.length} pending (user=${currentDbUser}, canCreate=${canCreatePublic}).`
      );
      if (report.pending.length > 0) {
        console.log('[db-migrate] Pending:', report.pending.join(', '));
      }
    } else if (!canCreatePublic) {
      console.log(
        `[db-migrate] Role "${currentDbUser}" has no CREATE privilege on schema public; skipping DDL tracking and verifying schema directly.`
      );
    } else if (toApply.length === 0) {
      console.log('[db-migrate] Database is up to date (0 pending migrations).');
    } else {
      if (args.backup) {
        const bk = tryCreatePgDumpBackup(args.backupDir);
        report.backupCreated = bk.created;
        if (bk.path) report.backupPath = bk.path;
        if (bk.created) {
          console.log(`[db-migrate] Pre-migration backup saved (${bk.path}).`);
        } else if (bk.note) {
          console.log(`[db-migrate] ${bk.note}`);
        }
      }

      for (const entry of toApply) {
        const started = Date.now();
        console.log(`[db-migrate] Applying ${entry.id}...`);
        await client.query('BEGIN');
        try {
          await client.query(entry.sqlText);
          const elapsed = Date.now() - started;
          await client.query(
            `INSERT INTO public.schema_migrations (id, checksum, execution_ms)
             VALUES ($1, $2, $3)
             ON CONFLICT (id) DO NOTHING`,
            [entry.id, entry.checksum, elapsed]
          );
          await client.query('COMMIT');
          report.applied.push(entry.id);
          report.pending = report.pending.filter((id) => id !== entry.id);
          console.log(`[db-migrate] Applied ${entry.id} in ${elapsed}ms.`);
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw new Error(
            `Migration "${entry.id}" failed and was rolled back: ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }

    // Always inspect workspace_integrations_catalog columns when requested (or after applying)
    if (args.verifyCatalog || !args.statusOnly) {
      const colRes = await client.query<{
        column_name: string;
        data_type: string;
        is_nullable: string;
        column_default: string | null;
      }>(
        `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'workspace_integrations_catalog'
         ORDER BY ordinal_position`
      );
      report.catalogColumnCount = colRes.rowCount ?? 0;
      const presentNames = new Set(colRes.rows.map((r) => r.column_name));
      report.verifiedCatalogColumns = colRes.rows.filter((r) =>
        REQUIRED_CATALOG_COLUMNS.includes(r.column_name)
      );
      report.missingCatalogColumns = REQUIRED_CATALOG_COLUMNS.filter((c) => !presentNames.has(c));

      if (report.catalogColumnCount === 0) {
        throw new Error('Table public.workspace_integrations_catalog was not found.');
      }
      if (report.missingCatalogColumns.length > 0 && !args.statusOnly) {
        const hint = canCreatePublic
          ? ''
          : ` Role "${currentDbUser}" cannot run DDL; run this script using the database owner DATABASE_URL.`;
        throw new Error(
          `Verification failed: missing columns on public.workspace_integrations_catalog: ${report.missingCatalogColumns.join(', ')}.${hint}`
        );
      }

      console.log(
        `[db-migrate] Verified public.workspace_integrations_catalog: ${report.catalogColumnCount} total columns, ${report.verifiedCatalogColumns.length}/${REQUIRED_CATALOG_COLUMNS.length} required URL columns present.`
      );
    }

    writeReport(args.reportPath, report);
  } catch (err) {
    report.status = 'failed';
    report.error = formatPostgresConnectionError(err);
    writeReport(args.reportPath, report);
    throw err;
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[db-migrate] ERROR:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
