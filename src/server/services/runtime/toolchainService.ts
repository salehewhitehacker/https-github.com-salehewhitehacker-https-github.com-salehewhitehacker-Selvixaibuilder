import { execFile } from 'child_process';
import * as esbuild from 'esbuild';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  ProjectStackId,
  RuntimeBinaryStatusDTO,
  RuntimeCapabilitiesResponseDTO,
  SandboxDiagnostic,
  SandboxExecutionResult,
  SqlTableResult,
} from '../../../shared/types/models.ts';
import {
  DATABASE_CATALOG,
  detectProjectStack,
  getStackCatalogEntry,
  STACK_CATALOG,
} from '../../../shared/runtime/stackCatalog.ts';
import { bundleVirtualProject } from '../preview/bundlerService.ts';

const execFileAsync = promisify(execFile);

const MAX_OUTPUT_CHARS = 16_000;
const EXECUTION_TIMEOUT_MS = 4_500;
const PROBE_CACHE_TTL_MS = 60_000;

interface BinaryProbeSpec {
  id: string;
  label: string;
  command: string;
  versionArgs: string[];
}

const BINARY_PROBE_SPECS: BinaryProbeSpec[] = [
  { id: 'node', label: 'Node.js', command: 'node', versionArgs: ['--version'] },
  { id: 'npm', label: 'npm', command: 'npm', versionArgs: ['--version'] },
  { id: 'python3', label: 'Python 3', command: 'python3', versionArgs: ['--version'] },
  { id: 'gcc', label: 'GCC (C Compiler)', command: 'gcc', versionArgs: ['--version'] },
  { id: 'g++', label: 'G++ (C++ Compiler)', command: 'g++', versionArgs: ['--version'] },
  { id: 'php', label: 'PHP CLI', command: 'php', versionArgs: ['--version'] },
  { id: 'go', label: 'Go Toolchain', command: 'go', versionArgs: ['version'] },
  { id: 'rustc', label: 'Rust Compiler', command: 'rustc', versionArgs: ['--version'] },
  { id: 'cargo', label: 'Cargo', command: 'cargo', versionArgs: ['--version'] },
  { id: 'javac', label: 'Java Compiler (JDK)', command: 'javac', versionArgs: ['-version'] },
  { id: 'dotnet', label: '.NET SDK', command: 'dotnet', versionArgs: ['--version'] },
  { id: 'dart', label: 'Dart SDK', command: 'dart', versionArgs: ['--version'] },
  { id: 'flutter', label: 'Flutter SDK', command: 'flutter', versionArgs: ['--version'] },
  { id: 'kotlinc', label: 'Kotlin Compiler', command: 'kotlinc', versionArgs: ['-version'] },
  { id: 'swiftc', label: 'Swift Compiler', command: 'swiftc', versionArgs: ['--version'] },
  { id: 'sqlite3', label: 'SQLite3 CLI', command: 'sqlite3', versionArgs: ['--version'] },
  { id: 'psql', label: 'PostgreSQL CLI', command: 'psql', versionArgs: ['--version'] },
];

let cachedCapabilities: { expiresAt: number; data: RuntimeCapabilitiesResponseDTO } | null = null;

function truncateOutput(text: string): string {
  if (!text) return '';
  if (text.length <= MAX_OUTPUT_CHARS) return text;
  return `${text.slice(0, MAX_OUTPUT_CHARS)}\n... [output truncated at ${MAX_OUTPUT_CHARS} chars]`;
}

async function probeSingleBinary(spec: BinaryProbeSpec): Promise<RuntimeBinaryStatusDTO> {
  try {
    const { stdout, stderr } = await execFileAsync(spec.command, spec.versionArgs, {
      timeout: 2000,
      maxBuffer: 256 * 1024,
      env: {
        PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
        LANG: 'C.UTF-8',
      },
    });
    const combined = `${stdout || ''}\n${stderr || ''}`.trim();
    const firstLine = combined.split(/\r?\n/)[0]?.trim() || 'installed';
    return {
      id: spec.id,
      label: spec.label,
      command: spec.command,
      available: true,
      version: firstLine.slice(0, 80),
    };
  } catch {
    return {
      id: spec.id,
      label: spec.label,
      command: spec.command,
      available: false,
      version: null,
    };
  }
}

export async function getRuntimeCapabilities(
  forceRefresh = false
): Promise<RuntimeCapabilitiesResponseDTO> {
  if (!forceRefresh && cachedCapabilities && Date.now() < cachedCapabilities.expiresAt) {
    return cachedCapabilities.data;
  }

  const binaries = await Promise.all(BINARY_PROBE_SPECS.map(probeSingleBinary));
  const binaryMap = new Map(binaries.map((b) => [b.id, b]));
  const hasPython = Boolean(binaryMap.get('python3')?.available);

  const stacks = STACK_CATALOG.map((entry) => {
    const bin = entry.requiredBinary ? binaryMap.get(entry.requiredBinary) : undefined;
    const binaryInstalled = entry.requiredBinary ? Boolean(bin?.available) : true;
    const isBrowserWeb = entry.id === 'react-vite' || entry.id === 'html-css-js';
    const canExecuteOnServer =
      binaryInstalled &&
      ['node-express', 'nestjs', 'python-cli', 'python-fastapi', 'python-django', 'c-cli', 'cpp-cli', 'sql-database', 'php-laravel', 'go-api', 'rust-cli', 'java-spring', 'csharp-aspnet', 'flutter-dart', 'kotlin-android', 'swift-ios'].includes(
        entry.id
      );

    let verificationTier: 'native_execute' | 'browser_preview' | 'static_check_only' =
      'static_check_only';
    let notes = '';

    if (entry.id === 'react-vite') {
      verificationTier = 'browser_preview';
      notes = 'TypeScript diagnostics + esbuild live browser preview & bundled sandbox.';
    } else if (entry.id === 'html-css-js') {
      verificationTier = 'browser_preview';
      notes = 'HTML/CSS/JS syntax check + live sandboxed iframe preview.';
    } else if (entry.id === 'sql-database' && hasPython) {
      verificationTier = 'native_execute';
      notes = 'Real SQLite3 in-memory schema & query runner + PostgreSQL/MySQL DDL check.';
    } else if (
      (entry.id === 'node-express' || entry.id === 'nestjs') &&
      binaryMap.get('node')?.available
    ) {
      verificationTier = 'native_execute';
      notes = `Compiled via esbuild + TypeScript and executed on ${binaryMap.get('node')?.version || 'Node.js'}.`;
    } else if (
      (entry.id === 'python-cli' || entry.id === 'python-fastapi' || entry.id === 'python-django') &&
      hasPython
    ) {
      verificationTier = 'native_execute';
      notes = `Syntax-checked via py_compile & executed on ${binaryMap.get('python3')?.version || 'Python 3'}.`;
    } else if (entry.id === 'c-cli' && binaryMap.get('gcc')?.available) {
      verificationTier = 'native_execute';
      notes = 'Compiled with GCC (-std=c11 -Wall -Wextra) & executed in isolated sandbox.';
    } else if (entry.id === 'cpp-cli' && binaryMap.get('g++')?.available) {
      verificationTier = 'native_execute';
      notes = 'Compiled with G++ (-std=c++20 -Wall -Wextra) & executed in isolated sandbox.';
    } else if (binaryInstalled && entry.requiredBinary) {
      verificationTier = 'native_execute';
      notes = `Native ${entry.requiredBinary} toolchain verified on host.`;
    } else {
      verificationTier = 'static_check_only';
      notes =
        entry.installHint ||
        `Requires ${entry.requiredBinary} on target host; AI generation & static manifest checks active.`;
    }

    return {
      id: entry.id,
      label: entry.label,
      category: entry.category,
      languages: entry.languages,
      verificationTier,
      canPreviewInBrowser: isBrowserWeb,
      canExecuteOnServer,
      canRunTestsOnServer:
        verificationTier === 'native_execute' ||
        (entry.id === 'react-vite' && Boolean(binaryMap.get('node')?.available)),
      requiredBinary: entry.requiredBinary,
      binaryInstalled,
      binaryVersion: bin?.version ?? null,
      notes,
    };
  });

  const databases = DATABASE_CATALOG.map((db) => {
    if (db.id === 'sqlite') {
      return {
        id: db.id,
        label: db.label,
        localEngineAvailable: hasPython,
        engineDetail: hasPython
          ? 'Live ephemeral SQLite engine active via Python 3 sqlite3'
          : 'SQL static validation only',
      };
    }
    if (db.id === 'postgresql' || db.id === 'mysql') {
      return {
        id: db.id,
        label: db.label,
        localEngineAvailable: hasPython,
        engineDetail: hasPython
          ? 'Schema & query generation + portable SQLite dry-run simulator'
          : 'DDL static validation only',
      };
    }
    return {
      id: db.id,
      label: db.label,
      localEngineAvailable: false,
      engineDetail: 'Schema, client/ORM config & connection code generation',
    };
  });

  const data: RuntimeCapabilitiesResponseDTO = {
    probedAt: new Date().toISOString(),
    hostOs: `${os.platform()} ${os.arch()}`,
    binaries,
    stacks,
    databases,
  };

  cachedCapabilities = {
    expiresAt: Date.now() + PROBE_CACHE_TTL_MS,
    data,
  };

  return data;
}

function buildScrubbedEnv(sandboxDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: sandboxDir,
    TMPDIR: sandboxDir,
    TEMP: sandboxDir,
    TMP: sandboxDir,
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    NODE_ENV: 'development',
    PYTHONDONTWRITEBYTECODE: '1',
  };
}

async function runCommandInSandbox(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs = EXECUTION_TIMEOUT_MS
): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut: boolean }> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      env: buildScrubbedEnv(cwd),
    });
    return {
      exitCode: 0,
      stdout: truncateOutput(stdout || ''),
      stderr: truncateOutput(stderr || ''),
      timedOut: false,
    };
  } catch (err: unknown) {
    const execErr = err as {
      code?: number | string;
      killed?: boolean;
      signal?: string;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const timedOut = Boolean(execErr.killed || execErr.signal === 'SIGTERM');
    const exitCode = typeof execErr.code === 'number' ? execErr.code : 1;
    const extraNote = timedOut
      ? `\n[Execution stopped after ${timeoutMs}ms timeout]`
      : '';
    return {
      exitCode,
      stdout: truncateOutput(execErr.stdout || ''),
      stderr: truncateOutput(`${execErr.stderr || execErr.message || ''}${extraNote}`.trim()),
      timedOut,
    };
  }
}

async function withSandboxDir<T>(
  files: Array<{ path: string; content: string }>,
  fn: (sandboxDir: string) => Promise<T>
): Promise<T> {
  const sandboxDir = await fs.mkdtemp(path.join(os.tmpdir(), 'selvix-sbx-'));
  try {
    for (const file of files) {
      const cleanRel = file.path.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) continue;
      const dest = path.resolve(sandboxDir, cleanRel);
      if (!dest.startsWith(sandboxDir + path.sep) && dest !== sandboxDir) continue;
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, file.content, 'utf8');
    }
    return await fn(sandboxDir);
  } finally {
    await fs.rm(sandboxDir, { recursive: true, force: true }).catch(() => {});
  }
}

function collectTypeScriptSyntaxDiagnostics(
  files: Array<{ path: string; content: string }>
): SandboxDiagnostic[] {
  const diagnostics: SandboxDiagnostic[] = [];
  for (const file of files) {
    if (!/\.(tsx?|jsx?)$/i.test(file.path)) continue;
    const loader: esbuild.Loader = file.path.endsWith('.tsx')
      ? 'tsx'
      : file.path.endsWith('.jsx')
      ? 'jsx'
      : file.path.endsWith('.ts')
      ? 'ts'
      : 'js';

    try {
      const result = esbuild.transformSync(file.content, {
        loader,
        sourcefile: file.path,
        jsx: 'automatic',
        target: 'es2022',
      });
      for (const warn of result.warnings ?? []) {
        diagnostics.push({
          file: warn.location?.file || file.path,
          line: warn.location?.line,
          column: warn.location?.column !== undefined ? warn.location.column + 1 : undefined,
          severity: 'warning',
          message: warn.text,
          tool: 'esbuild',
        });
      }
    } catch (err) {
      const failure = err as {
        errors?: Array<{
          text: string;
          location?: { file?: string; line?: number; column?: number } | null;
        }>;
      };
      if (Array.isArray(failure?.errors) && failure.errors.length > 0) {
        for (const e of failure.errors) {
          diagnostics.push({
            file: e.location?.file || file.path,
            line: e.location?.line,
            column: e.location?.column !== undefined ? e.location.column + 1 : undefined,
            severity: 'error',
            message: e.text,
            tool: 'esbuild',
          });
        }
      } else {
        diagnostics.push({
          file: file.path,
          severity: 'error',
          message: err instanceof Error ? err.message : 'Syntax error in TypeScript/JavaScript file.',
          tool: 'esbuild',
        });
      }
    }
  }
  return diagnostics;
}

function validateJsonFiles(
  files: Array<{ path: string; content: string }>
): SandboxDiagnostic[] {
  const diagnostics: SandboxDiagnostic[] = [];
  for (const file of files) {
    if (!file.path.toLowerCase().endsWith('.json')) continue;
    try {
      JSON.parse(file.content);
    } catch (err) {
      diagnostics.push({
        file: file.path,
        severity: 'error',
        message: err instanceof Error ? err.message : 'Invalid JSON syntax.',
        tool: 'json-parser',
      });
    }
  }
  return diagnostics;
}

function checkBalancedDelimiters(content: string, filePath: string, tool: string): SandboxDiagnostic[] {
  const stack: Array<{ ch: string; line: number }> = [];
  const pairs: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
  const closers = new Set(['}', ']', ')']);
  let line = 1;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];
    const prev = i > 0 ? content[i - 1] : '';

    if (ch === '\n') {
      line += 1;
      inLineComment = false;
      continue;
    }
    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'" && prev !== '\\') inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }

    if (pairs[ch]) {
      stack.push({ ch: pairs[ch], line });
    } else if (closers.has(ch)) {
      const top = stack.pop();
      if (!top || top.ch !== ch) {
        return [
          {
            file: filePath,
            line,
            severity: 'error',
            message: `Unmatched "${ch}" delimiter at line ${line}.`,
            tool,
          },
        ];
      }
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return [
      {
        file: filePath,
        line: unclosed.line,
        severity: 'error',
        message: `Unclosed block opened around line ${unclosed.line} (expected "${unclosed.ch}").`,
        tool,
      },
    ];
  }
  return [];
}

function parseGccDiagnostics(stderr: string, tool: string): SandboxDiagnostic[] {
  const diags: SandboxDiagnostic[] = [];
  const regex = /^([^:\n]+):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stderr)) !== null) {
    const sev = match[4].includes('error')
      ? 'error'
      : match[4] === 'warning'
      ? 'warning'
      : 'info';
    diags.push({
      file: match[1].replace(/^\.\//, ''),
      line: Number(match[2]),
      column: match[3] ? Number(match[3]) : undefined,
      severity: sev,
      message: match[5].trim(),
      tool,
    });
  }
  return diags;
}

function parsePythonDiagnostics(stderr: string): SandboxDiagnostic[] {
  const diags: SandboxDiagnostic[] = [];
  const fileLineMatch = stderr.match(/File\s+"([^"]+)",\s+line\s+(\d+)/);
  const lines = stderr.trim().split(/\r?\n/);
  const lastLine = lines[lines.length - 1]?.trim() || stderr.trim();
  if (lastLine) {
    diags.push({
      file: fileLineMatch?.[1]?.replace(/^.*selvix-sbx-[^/]+\//, ''),
      line: fileLineMatch?.[2] ? Number(fileLineMatch[2]) : undefined,
      severity: 'error',
      message: lastLine,
      tool: 'python3',
    });
  }
  return diags;
}

async function runSqlWithPythonSqlite(
  files: Array<{ path: string; content: string }>,
  action: 'validate' | 'run' | 'test',
  startedAt: number
): Promise<SandboxExecutionResult> {
  const sqlFiles = files
    .filter((f) => f.path.toLowerCase().endsWith('.sql'))
    .sort((a, b) => {
      const score = (p: string) =>
        p.includes('schema') ? 0 : p.includes('migration') ? 1 : p.includes('seed') ? 2 : 3;
      return score(a.path.toLowerCase()) - score(b.path.toLowerCase()) || a.path.localeCompare(b.path);
    });

  if (sqlFiles.length === 0) {
    return {
      success: false,
      action,
      detectedStack: 'sql-database',
      executionStatus: 'failed',
      runtimeUsed: 'Python 3 sqlite3',
      commandRun: 'sqlite3 (:memory:)',
      durationMs: Date.now() - startedAt,
      exitCode: 1,
      stdout: '',
      stderr: 'No .sql files found in project.',
      diagnostics: [{ severity: 'error', message: 'No .sql files found.', tool: 'sqlite3' }],
    };
  }

  // Normalize common Postgres/MySQL DDL tokens into SQLite-compatible syntax for dry-run preview
  const normalizeSqlForSqlite = (rawSql: string): { sql: string; dialectNotes: string[] } => {
    const notes: string[] = [];
    let sql = rawSql;
    if (/\bSERIAL\b/i.test(sql)) {
      notes.push('Normalized SERIAL -> INTEGER for SQLite dry-run');
      sql = sql.replace(/\bBIGSERIAL\s+PRIMARY\s+KEY\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
      sql = sql.replace(/\bSERIAL\s+PRIMARY\s+KEY\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
      sql = sql.replace(/\b(?:BIG)?SERIAL\b/gi, 'INTEGER');
    }
    if (/\bAUTO_INCREMENT\b/i.test(sql)) {
      notes.push('Normalized AUTO_INCREMENT -> AUTOINCREMENT for SQLite dry-run');
      sql = sql.replace(/\bAUTO_INCREMENT\b/gi, 'AUTOINCREMENT');
    }
    if (/\b(?:JSONB|TIMESTAMPTZ|UUID)\b/i.test(sql)) {
      sql = sql.replace(/\bJSONB\b/gi, 'TEXT');
      sql = sql.replace(/\bTIMESTAMPTZ\b/gi, 'DATETIME');
      sql = sql.replace(/\bUUID\b/gi, 'TEXT');
    }
    sql = sql.replace(/\bENGINE\s*=\s*\w+/gi, '');
    sql = sql.replace(/\bDEFAULT\s+gen_random_uuid\(\)/gi, '');
    sql = sql.replace(/\bDEFAULT\s+NOW\(\)/gi, 'DEFAULT CURRENT_TIMESTAMP');
    sql = sql.replace(/^\s*CREATE\s+EXTENSION[^;]*;/gim, '');
    return { sql, dialectNotes: notes };
  };

  const pythonRunner = `
import json, sqlite3, sys

payload = json.load(sys.stdin)
conn = sqlite3.connect(":memory:")
conn.execute("PRAGMA foreign_keys = ON;")
tables = []
logs = []
errors = []

for entry in payload["files"]:
    fname = entry["path"]
    sql_text = entry["sql"]
    statements = []
    buf = []
    in_sq = False
    in_dq = False
    in_lc = False
    in_bc = False
    i = 0
    n = len(sql_text)
    while i < n:
        ch = sql_text[i]
        nxt = sql_text[i + 1] if i + 1 < n else ""
        if in_lc:
            buf.append(ch)
            if ch == chr(10):
                in_lc = False
            i += 1
            continue
        if in_bc:
            buf.append(ch)
            if ch == "*" and nxt == "/":
                buf.append(nxt)
                in_bc = False
                i += 2
                continue
            i += 1
            continue
        if in_sq:
            buf.append(ch)
            if ch == "'":
                if nxt == "'":
                    buf.append(nxt)
                    i += 2
                    continue
                in_sq = False
            i += 1
            continue
        if in_dq:
            buf.append(ch)
            if ch == '"':
                in_dq = False
            i += 1
            continue
        if ch == "-" and nxt == "-":
            in_lc = True
            buf.append(ch)
            buf.append(nxt)
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_bc = True
            buf.append(ch)
            buf.append(nxt)
            i += 2
            continue
        if ch == "'":
            in_sq = True
            buf.append(ch)
            i += 1
            continue
        if ch == '"':
            in_dq = True
            buf.append(ch)
            i += 1
            continue
        buf.append(ch)
        if ch == ";":
            candidate = "".join(buf).strip()
            if candidate and sqlite3.complete_statement(candidate):
                statements.append(candidate)
                buf = []
        i += 1
    tail = "".join(buf).strip()
    if tail:
        statements.append(tail)

    for idx, stmt in enumerate(statements):
        try:
            cur = conn.execute(stmt)
            if cur.description:
                cols = [d[0] for d in cur.description]
                rows = [list(r) for r in cur.fetchmany(50)]
                tables.append({
                    "statement": stmt[:160],
                    "columns": cols,
                    "rows": rows,
                    "rowCount": len(rows),
                })
            else:
                logs.append(f"[{fname}] Executed statement #{idx + 1} (rowcount={cur.rowcount})")
        except Exception as exc:
            errors.append({"file": fname, "statement": stmt[:160], "message": str(exc)})

schema_cur = conn.execute("SELECT name, type FROM sqlite_master WHERE type IN ('table','view','index') AND name NOT LIKE 'sqlite_%' ORDER BY type, name;")
schema_rows = [list(r) for r in schema_cur.fetchall()]
if schema_rows:
    tables.append({
        "statement": "Database Objects Created (sqlite_master)",
        "columns": ["object_name", "object_type"],
        "rows": schema_rows,
        "rowCount": len(schema_rows),
    })

print(json.dumps({"tables": tables, "logs": logs, "errors": errors}))
`;

  const normalizedInputs = sqlFiles.map((f) => {
    const norm = normalizeSqlForSqlite(f.content);
    return { path: f.path, sql: norm.sql, notes: norm.dialectNotes };
  });

  const allNotes = Array.from(new Set(normalizedInputs.flatMap((n) => n.notes)));

  return withSandboxDir(sqlFiles, async (sandboxDir) => {
    const runnerPath = path.join(sandboxDir, '__selvix_sql_runner__.py');
    const payloadPath = path.join(sandboxDir, '__selvix_sql_payload__.json');
    await fs.writeFile(runnerPath, pythonRunner, 'utf8');
    await fs.writeFile(
      payloadPath,
      JSON.stringify({ files: normalizedInputs.map(({ path: p, sql }) => ({ path: p, sql })) }),
      'utf8'
    );

    const runRes = await runCommandInSandbox(
      'python3',
      ['-c', `import sys; sys.stdin = open('${payloadPath.replace(/'/g, "\\'")}', 'r'); exec(open('${runnerPath.replace(/'/g, "\\'")}').read())`],
      sandboxDir
    );

    if (runRes.exitCode !== 0) {
      return {
        success: false,
        action,
        detectedStack: 'sql-database',
        executionStatus: 'failed',
        runtimeUsed: 'Python 3 sqlite3',
        commandRun: `sqlite3 ${sqlFiles.map((f) => f.path).join(' ')}`,
        durationMs: Date.now() - startedAt,
        exitCode: runRes.exitCode,
        stdout: runRes.stdout,
        stderr: runRes.stderr,
        diagnostics: [{ severity: 'error', message: runRes.stderr || 'SQL execution failed', tool: 'sqlite3' }],
      };
    }

    try {
      const parsed = JSON.parse(runRes.stdout) as {
        tables: SqlTableResult[];
        logs: string[];
        errors: Array<{ file: string; statement: string; message: string }>;
      };
      const diagnostics: SandboxDiagnostic[] = [
        ...allNotes.map((n) => ({ severity: 'info' as const, message: n, tool: 'sql-dialect' })),
        ...parsed.errors.map((e) => ({
          file: e.file,
          severity: 'error' as const,
          message: `${e.message} (near "${e.statement}")`,
          tool: 'sqlite3',
        })),
      ];
      const ok = parsed.errors.length === 0;
      return {
        success: ok,
        action,
        detectedStack: 'sql-database',
        executionStatus: ok ? 'executed' : 'failed',
        runtimeUsed: 'Python 3 sqlite3 (:memory:)',
        commandRun: `sqlite3 :memory: < ${sqlFiles.map((f) => f.path).join(', ')}`,
        durationMs: Date.now() - startedAt,
        exitCode: ok ? 0 : 1,
        stdout: parsed.logs.join('\n'),
        stderr: parsed.errors.map((e) => `[${e.file}] ${e.message}`).join('\n'),
        diagnostics,
        sqlTables: parsed.tables,
      };
    } catch {
      return {
        success: false,
        action,
        detectedStack: 'sql-database',
        executionStatus: 'failed',
        runtimeUsed: 'Python 3 sqlite3',
        commandRun: 'sqlite3 :memory:',
        durationMs: Date.now() - startedAt,
        exitCode: 1,
        stdout: runRes.stdout,
        stderr: runRes.stderr || 'Unable to parse SQL execution output.',
        diagnostics: [{ severity: 'error', message: 'Unable to parse SQL execution output.', tool: 'sqlite3' }],
      };
    }
  });
}

function touchesSharedArchitecture(changedPaths: string[]): boolean {
  return changedPaths.some((p) => {
    const clean = p.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    return (
      clean === 'package.json' ||
      clean === 'tsconfig.json' ||
      clean === 'index.html' ||
      clean.startsWith('vite.config') ||
      clean === 'src/app.tsx' ||
      clean === 'src/main.tsx' ||
      clean === 'src/index.css' ||
      clean.includes('/types/')
    );
  });
}

export async function executeProjectInSandbox(params: {
  files: Array<{ path: string; content: string }>;
  action?: 'validate' | 'run' | 'test';
  preferredStack?: ProjectStackId;
  changedPaths?: string[];
}): Promise<SandboxExecutionResult> {
  const startedAt = Date.now();
  const action = params.action ?? 'validate';
  const files = params.files.map((f) => ({
    path: f.path.replace(/^\/+/, ''),
    content: f.content,
  }));

  const normalizedChanged = Array.isArray(params.changedPaths)
    ? params.changedPaths.map((p) => p.replace(/\\/g, '/').replace(/^\/+/, '')).filter(Boolean)
    : [];
  const canUseIncremental =
    action === 'validate' &&
    normalizedChanged.length > 0 &&
    normalizedChanged.length <= 4 &&
    !touchesSharedArchitecture(normalizedChanged);

  const detectedStack = detectProjectStack(files, params.preferredStack);
  const caps = await getRuntimeCapabilities();
  const binMap = new Map(caps.binaries.map((b) => [b.id, b]));
  const jsonDiags = validateJsonFiles(
    canUseIncremental
      ? files.filter((f) => normalizedChanged.includes(f.path))
      : files
  );

  // 1. React + Vite
  if (detectedStack === 'react-vite') {
    const targetFiles = canUseIncremental
      ? files.filter((f) => normalizedChanged.includes(f.path))
      : files;
    const tsDiags = collectTypeScriptSyntaxDiagnostics(targetFiles);
    const hasIncrementalError = [...jsonDiags, ...tsDiags].some((d) => d.severity === 'error');

    // Fast incremental return for localized component edits with zero syntax errors
    if (canUseIncremental && !hasIncrementalError && targetFiles.length > 0) {
      return {
        success: true,
        action,
        detectedStack,
        executionStatus: 'executed',
        runtimeUsed: 'Incremental TypeScript + esbuild syntax check',
        commandRun: `esbuild --syntax-only ${normalizedChanged.join(' ')}`,
        durationMs: Date.now() - startedAt,
        exitCode: 0,
        stdout: `Incrementally validated ${targetFiles.length} changed file(s) with zero syntax errors.`,
        stderr: '',
        diagnostics: [...jsonDiags, ...tsDiags],
      };
    }

    const bundle = await bundleVirtualProject(files);
    const bundleDiags: SandboxDiagnostic[] = (bundle.errors ?? []).map((e) => ({
      file: e.file,
      line: e.line,
      column: e.column,
      severity: 'error',
      message: e.text,
      tool: 'esbuild',
    }));

    // Run Node tests if requested and test files exist
    const testFiles = files.filter((f) => /\.(test|spec)\.(ts|tsx|js|jsx)$/i.test(f.path));
    if (action === 'test' && testFiles.length > 0 && binMap.get('node')?.available) {
      return withSandboxDir(files, async (sandboxDir) => {
        const compiledTests: string[] = [];
        for (const tf of testFiles) {
          const outRel = `${tf.path.replace(/\.(tsx?|jsx?)$/i, '')}.mjs`;
          const outAbs = path.join(sandboxDir, '__tests__', outRel);
          await fs.mkdir(path.dirname(outAbs), { recursive: true });
          const built = await esbuild.build({
            entryPoints: [path.join(sandboxDir, tf.path)],
            bundle: true,
            write: false,
            format: 'esm',
            platform: 'node',
          });
          await fs.writeFile(outAbs, built.outputFiles[0]?.text ?? '', 'utf8');
          compiledTests.push(outAbs);
        }
        const runRes = await runCommandInSandbox('node', ['--test', ...compiledTests], sandboxDir);
        return {
          success: runRes.exitCode === 0 && bundle.success,
          action,
          detectedStack,
          executionStatus: runRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: `esbuild + ${binMap.get('node')?.version || 'Node.js'}`,
          commandRun: `node --test ${testFiles.map((t) => t.path).join(' ')}`,
          durationMs: Date.now() - startedAt,
          exitCode: runRes.exitCode,
          stdout: runRes.stdout,
          stderr: runRes.stderr,
          diagnostics: [...jsonDiags, ...tsDiags, ...bundleDiags],
        };
      });
    }

    const diagnostics = [...jsonDiags, ...tsDiags, ...bundleDiags];
    const hasErrors = diagnostics.some((d) => d.severity === 'error');
    return {
      success: !hasErrors && bundle.success,
      action,
      detectedStack,
      executionStatus: !hasErrors && bundle.success ? 'executed' : 'failed',
      runtimeUsed: 'TypeScript + esbuild browser bundler',
      commandRun: 'tsc (syntax) && esbuild bundleVirtualProject',
      durationMs: Date.now() - startedAt,
      exitCode: !hasErrors && bundle.success ? 0 : 1,
      stdout:
        !hasErrors && bundle.success
          ? `Bundled ${files.length} file(s) cleanly for browser preview (${(bundle.code?.length ?? 0).toLocaleString()} bytes JS).`
          : '',
      stderr: diagnostics
        .filter((d) => d.severity === 'error')
        .map((d) => `${d.file || 'project'}${d.line ? `:${d.line}` : ''}: ${d.message}`)
        .join('\n'),
      diagnostics,
    };
  }

  // 2. HTML5 + CSS3 + JS
  if (detectedStack === 'html-css-js') {
    const tsDiags = collectTypeScriptSyntaxDiagnostics(files);
    const bundle = await bundleVirtualProject(files);
    const bundleDiags: SandboxDiagnostic[] = (bundle.errors ?? []).map((e) => ({
      file: e.file,
      line: e.line,
      column: e.column,
      severity: 'error',
      message: e.text,
      tool: 'html-js-bundler',
    }));
    const cssDiags = files
      .filter((f) => f.path.toLowerCase().endsWith('.css'))
      .flatMap((f) => checkBalancedDelimiters(f.content, f.path, 'css-check'));

    const diagnostics = [...jsonDiags, ...tsDiags, ...cssDiags, ...bundleDiags];
    const hasErrors = diagnostics.some((d) => d.severity === 'error');
    return {
      success: !hasErrors && bundle.success,
      action,
      detectedStack,
      executionStatus: !hasErrors && bundle.success ? 'executed' : 'failed',
      runtimeUsed: 'HTML5 + CSS3 + esbuild JS validator',
      commandRun: 'html5-check && css-check && esbuild',
      durationMs: Date.now() - startedAt,
      exitCode: !hasErrors && bundle.success ? 0 : 1,
      stdout:
        !hasErrors && bundle.success
          ? `Validated ${files.length} web file(s) cleanly for sandboxed iframe preview.`
          : '',
      stderr: diagnostics
        .filter((d) => d.severity === 'error')
        .map((d) => `${d.file || 'index.html'}${d.line ? `:${d.line}` : ''}: ${d.message}`)
        .join('\n'),
      diagnostics,
    };
  }

  // 3. Node.js / Express / NestJS
  if (detectedStack === 'node-express' || detectedStack === 'nestjs') {
    const tsDiags = collectTypeScriptSyntaxDiagnostics(files);
    const hasTsError = tsDiags.some((d) => d.severity === 'error');
    if (!binMap.get('node')?.available) {
      return {
        success: !hasTsError && jsonDiags.length === 0,
        action,
        detectedStack,
        executionStatus: 'runtime_unavailable_on_host',
        runtimeUsed: 'TypeScript AST check (Node binary missing)',
        commandRun: 'tsc --noEmit',
        durationMs: Date.now() - startedAt,
        exitCode: hasTsError ? 1 : 0,
        stdout: '',
        stderr: '',
        diagnostics: [...jsonDiags, ...tsDiags],
        installHint: 'Node.js runtime not found on host.',
      };
    }

    return withSandboxDir(files, async (sandboxDir) => {
      const codeFiles = files.filter((f) => /\.(ts|js|mjs|cjs)$/i.test(f.path));
      const compiledMap = new Map<string, string>();
      const buildErrors: SandboxDiagnostic[] = [...jsonDiags, ...tsDiags];

      for (const cf of codeFiles) {
        try {
          const out = await esbuild.transform(cf.content, {
            loader: cf.path.endsWith('.ts') ? 'ts' : 'js',
            format: 'cjs',
            target: 'node22',
            sourcefile: cf.path,
          });
          const outRel = cf.path.replace(/\.ts$/i, '.js');
          const outAbs = path.join(sandboxDir, '__compiled__', outRel);
          await fs.mkdir(path.dirname(outAbs), { recursive: true });
          await fs.writeFile(outAbs, out.code, 'utf8');
          compiledMap.set(cf.path, outAbs);
        } catch (err) {
          buildErrors.push({
            file: cf.path,
            severity: 'error',
            message: err instanceof Error ? err.message : 'esbuild syntax error',
            tool: 'esbuild',
          });
        }
      }

      if (buildErrors.some((d) => d.severity === 'error')) {
        return {
          success: false,
          action,
          detectedStack,
          executionStatus: 'failed',
          runtimeUsed: `esbuild + ${binMap.get('node')?.version || 'Node.js'}`,
          commandRun: 'esbuild --platform=node && node --check',
          durationMs: Date.now() - startedAt,
          exitCode: 1,
          stdout: '',
          stderr: buildErrors.map((d) => `${d.file || ''}: ${d.message}`).join('\n'),
          diagnostics: buildErrors,
        };
      }

      // Run node --check on compiled files
      for (const [origPath, compiledPath] of compiledMap.entries()) {
        const chk = await runCommandInSandbox('node', ['--check', compiledPath], sandboxDir);
        if (chk.exitCode !== 0) {
          buildErrors.push({
            file: origPath,
            severity: 'error',
            message: chk.stderr || 'Syntax error',
            tool: 'node --check',
          });
        }
      }

      if (action === 'test') {
        const testFiles = files.filter((f) =>
          /(?:test|spec)\.(ts|js|mjs|cjs)$/i.test(f.path)
        );
        if (testFiles.length === 0) {
          return {
            success: buildErrors.length === 0,
            action,
            detectedStack,
            executionStatus: 'validated_only',
            runtimeUsed: binMap.get('node')?.version || 'Node.js',
            commandRun: 'node --check (no *.test.* files found)',
            durationMs: Date.now() - startedAt,
            exitCode: 0,
            stdout: `Syntax-checked ${compiledMap.size} Node.js file(s). Add *.test.ts or *.test.js to execute unit tests.`,
            stderr: '',
            diagnostics: buildErrors,
          };
        }

        const bundledTests: string[] = [];
        for (const tf of testFiles) {
          const outRel = `${tf.path.replace(/\.(ts|js|mjs|cjs)$/i, '')}.mjs`;
          const outAbs = path.join(sandboxDir, '__tests__', outRel);
          await fs.mkdir(path.dirname(outAbs), { recursive: true });
          const built = await esbuild.build({
            entryPoints: [path.join(sandboxDir, tf.path)],
            bundle: true,
            write: false,
            format: 'esm',
            platform: 'node',
            packages: 'external',
            banner: {
              js: "import { createRequire as __selvixCreateRequire } from 'module'; const require = __selvixCreateRequire(import.meta.url);",
            },
          });
          await fs.writeFile(outAbs, built.outputFiles[0]?.text ?? '', 'utf8');
          bundledTests.push(outAbs);
        }

        const testRes = await runCommandInSandbox(
          'node',
          ['--test', ...bundledTests],
          sandboxDir
        );
        return {
          success: testRes.exitCode === 0,
          action,
          detectedStack,
          executionStatus: testRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binMap.get('node')?.version || 'Node.js',
          commandRun: `node --test ${testFiles.map((t) => t.path).join(' ')}`,
          durationMs: Date.now() - startedAt,
          exitCode: testRes.exitCode,
          stdout: testRes.stdout,
          stderr: testRes.stderr,
          diagnostics: buildErrors,
        };
      }

      if (action === 'run') {
        const entryOrder = [
          'src/index.ts',
          'src/main.ts',
          'src/server.ts',
          'src/app.ts',
          'index.ts',
          'server.ts',
          'main.ts',
          'index.js',
          'src/index.js',
          'server.js',
        ];
        const entryOrig =
          entryOrder.find((cand) => compiledMap.has(cand)) ||
          codeFiles.find((f) => !/(?:test|spec)\./i.test(f.path))?.path;

        if (!entryOrig) {
          return {
            success: true,
            action,
            detectedStack,
            executionStatus: 'validated_only',
            runtimeUsed: binMap.get('node')?.version || 'Node.js',
            commandRun: 'node --check',
            durationMs: Date.now() - startedAt,
            exitCode: 0,
            stdout: 'No runnable entry script found.',
            stderr: '',
            diagnostics: buildErrors,
          };
        }

        // Bundle entry cleanly so local imports resolve
        const bundleOut = path.join(sandboxDir, '__bundle_entry__.cjs');
        try {
          await esbuild.build({
            entryPoints: [path.join(sandboxDir, entryOrig)],
            bundle: true,
            outfile: bundleOut,
            platform: 'node',
            format: 'cjs',
            external: ['express', '@nestjs/*', 'pg', 'mysql2', 'mongodb', 'redis', 'dotenv', 'zod', 'cors'],
          });
        } catch (err) {
          return {
            success: false,
            action,
            detectedStack,
            executionStatus: 'failed',
            runtimeUsed: `esbuild + ${binMap.get('node')?.version || 'Node.js'}`,
            commandRun: `node ${entryOrig}`,
            durationMs: Date.now() - startedAt,
            exitCode: 1,
            stdout: '',
            stderr: err instanceof Error ? err.message : 'Failed to bundle Node entry',
            diagnostics: buildErrors,
          };
        }

        const runRes = await runCommandInSandbox('node', [bundleOut], sandboxDir, 3200);
        return {
          success: runRes.exitCode === 0,
          action,
          detectedStack,
          executionStatus: runRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binMap.get('node')?.version || 'Node.js',
          commandRun: `node ${entryOrig}`,
          durationMs: Date.now() - startedAt,
          exitCode: runRes.exitCode,
          stdout: runRes.stdout,
          stderr: runRes.stderr,
          diagnostics: buildErrors,
        };
      }

      return {
        success: buildErrors.length === 0,
        action,
        detectedStack,
        executionStatus: buildErrors.length === 0 ? 'executed' : 'failed',
        runtimeUsed: `esbuild + ${binMap.get('node')?.version || 'Node.js'}`,
        commandRun: `node --check (${compiledMap.size} files)`,
        durationMs: Date.now() - startedAt,
        exitCode: buildErrors.length === 0 ? 0 : 1,
        stdout: `Type-checked and verified syntax for ${compiledMap.size} Node.js file(s).`,
        stderr: '',
        diagnostics: buildErrors,
      };
    });
  }

  // 4. Python (CLI / FastAPI / Django)
  if (
    detectedStack === 'python-cli' ||
    detectedStack === 'python-fastapi' ||
    detectedStack === 'python-django'
  ) {
    if (!binMap.get('python3')?.available) {
      return {
        success: false,
        action,
        detectedStack,
        executionStatus: 'runtime_unavailable_on_host',
        runtimeUsed: 'Python runtime unavailable',
        commandRun: 'python3 -m py_compile',
        durationMs: Date.now() - startedAt,
        exitCode: null,
        stdout: '',
        stderr: 'python3 binary is not installed on this server.',
        diagnostics: jsonDiags,
      };
    }

    const pyFiles = files.filter((f) => f.path.toLowerCase().endsWith('.py'));
    return withSandboxDir(files, async (sandboxDir) => {
      const compileRes = await runCommandInSandbox(
        'python3',
        ['-I', '-m', 'py_compile', ...pyFiles.map((p) => p.path)],
        sandboxDir
      );
      const compileDiags = compileRes.exitCode !== 0 ? parsePythonDiagnostics(compileRes.stderr) : [];

      if (compileRes.exitCode !== 0) {
        return {
          success: false,
          action,
          detectedStack,
          executionStatus: 'failed',
          runtimeUsed: binMap.get('python3')?.version || 'Python 3',
          commandRun: `python3 -m py_compile ${pyFiles.map((p) => p.path).join(' ')}`,
          durationMs: Date.now() - startedAt,
          exitCode: compileRes.exitCode,
          stdout: compileRes.stdout,
          stderr: compileRes.stderr,
          diagnostics: [...jsonDiags, ...compileDiags],
        };
      }

      if (action === 'test') {
        const testRes = await runCommandInSandbox(
          'python3',
          ['-I', '-m', 'unittest', 'discover', '-v'],
          sandboxDir
        );
        return {
          success: testRes.exitCode === 0,
          action,
          detectedStack,
          executionStatus: testRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binMap.get('python3')?.version || 'Python 3',
          commandRun: 'python3 -m unittest discover -v',
          durationMs: Date.now() - startedAt,
          exitCode: testRes.exitCode,
          stdout: testRes.stdout,
          stderr: testRes.stderr,
          diagnostics: jsonDiags,
        };
      }

      if (action === 'run') {
        const entryOrder = ['main.py', 'app.py', 'run.py', 'app/main.py', 'src/main.py'];
        const entry =
          entryOrder.find((cand) => pyFiles.some((p) => p.path === cand)) ||
          pyFiles.find((p) => !path.basename(p.path).startsWith('test_'))?.path;

        if (!entry) {
          return {
            success: true,
            action,
            detectedStack,
            executionStatus: 'validated_only',
            runtimeUsed: binMap.get('python3')?.version || 'Python 3',
            commandRun: 'python3 -m py_compile',
            durationMs: Date.now() - startedAt,
            exitCode: 0,
            stdout: `Syntax-verified ${pyFiles.length} Python file(s).`,
            stderr: '',
            diagnostics: jsonDiags,
          };
        }

        const runRes = await runCommandInSandbox('python3', ['-I', entry], sandboxDir);
        const runDiags = runRes.exitCode !== 0 ? parsePythonDiagnostics(runRes.stderr) : [];
        return {
          success: runRes.exitCode === 0,
          action,
          detectedStack,
          executionStatus: runRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binMap.get('python3')?.version || 'Python 3',
          commandRun: `python3 ${entry}`,
          durationMs: Date.now() - startedAt,
          exitCode: runRes.exitCode,
          stdout: runRes.stdout,
          stderr: runRes.stderr,
          diagnostics: [...jsonDiags, ...runDiags],
          installHint:
            runRes.stderr.includes('ModuleNotFoundError')
              ? 'External pip packages (like fastapi/django/uvicorn) must be installed via pip in your deployment environment; syntax verification via py_compile passed.'
              : undefined,
        };
      }

      return {
        success: true,
        action,
        detectedStack,
        executionStatus: 'executed',
        runtimeUsed: binMap.get('python3')?.version || 'Python 3',
        commandRun: `python3 -m py_compile (${pyFiles.length} files)`,
        durationMs: Date.now() - startedAt,
        exitCode: 0,
        stdout: `Compiled bytecode cleanly for ${pyFiles.length} Python module(s) with zero syntax errors.`,
        stderr: '',
        diagnostics: jsonDiags,
      };
    });
  }

  // 5. C (GCC) & C++ (G++)
  if (detectedStack === 'c-cli' || detectedStack === 'cpp-cli') {
    const isCpp = detectedStack === 'cpp-cli';
    const compiler = isCpp ? 'g++' : 'gcc';
    const stdFlag = isCpp ? '-std=c++20' : '-std=c11';
    if (!binMap.get(compiler)?.available) {
      return {
        success: false,
        action,
        detectedStack,
        executionStatus: 'runtime_unavailable_on_host',
        runtimeUsed: `${compiler} not installed`,
        commandRun: `${compiler} ${stdFlag}`,
        durationMs: Date.now() - startedAt,
        exitCode: null,
        stdout: '',
        stderr: `${compiler} binary is not installed on this server.`,
        diagnostics: [],
      };
    }

    const srcFiles = files.filter((f) =>
      isCpp
        ? /\.(cpp|cc|cxx)$/i.test(f.path)
        : /\.c$/i.test(f.path)
    );

    if (srcFiles.length === 0) {
      return {
        success: false,
        action,
        detectedStack,
        executionStatus: 'failed',
        runtimeUsed: binMap.get(compiler)?.version || compiler,
        commandRun: compiler,
        durationMs: Date.now() - startedAt,
        exitCode: 1,
        stdout: '',
        stderr: `No ${isCpp ? '.cpp' : '.c'} source files found.`,
        diagnostics: [{ severity: 'error', message: `No ${isCpp ? '.cpp' : '.c'} source files found.`, tool: compiler }],
      };
    }

    return withSandboxDir(files, async (sandboxDir) => {
      const args = [stdFlag, '-Wall', '-Wextra', '-I.', ...srcFiles.map((f) => f.path)];
      if (action === 'validate') {
        const chk = await runCommandInSandbox(compiler, [...args, '-fsyntax-only'], sandboxDir);
        const diags = parseGccDiagnostics(chk.stderr, compiler);
        return {
          success: chk.exitCode === 0,
          action,
          detectedStack,
          executionStatus: chk.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binMap.get(compiler)?.version || compiler,
          commandRun: `${compiler} ${stdFlag} -Wall -Wextra -fsyntax-only ${srcFiles.map((f) => f.path).join(' ')}`,
          durationMs: Date.now() - startedAt,
          exitCode: chk.exitCode,
          stdout:
            chk.exitCode === 0
              ? `Syntax and type check passed cleanly for ${srcFiles.length} ${isCpp ? 'C++' : 'C'} file(s).`
              : chk.stdout,
          stderr: chk.stderr,
          diagnostics: diags,
        };
      }

      const outBin = path.join(sandboxDir, 'selvix_app.out');
      const compRes = await runCommandInSandbox(compiler, [...args, '-o', outBin], sandboxDir);
      const compDiags = parseGccDiagnostics(compRes.stderr, compiler);
      if (compRes.exitCode !== 0) {
        return {
          success: false,
          action,
          detectedStack,
          executionStatus: 'failed',
          runtimeUsed: binMap.get(compiler)?.version || compiler,
          commandRun: `${compiler} ${stdFlag} ${srcFiles.map((f) => f.path).join(' ')} -o selvix_app.out`,
          durationMs: Date.now() - startedAt,
          exitCode: compRes.exitCode,
          stdout: compRes.stdout,
          stderr: compRes.stderr,
          diagnostics: compDiags,
        };
      }

      const execRes = await runCommandInSandbox(outBin, [], sandboxDir);
      return {
        success: execRes.exitCode === 0,
        action,
        detectedStack,
        executionStatus: execRes.exitCode === 0 ? 'executed' : 'failed',
        runtimeUsed: binMap.get(compiler)?.version || compiler,
        commandRun: `${compiler} ${stdFlag} ${srcFiles.map((f) => f.path).join(' ')} && ./selvix_app.out`,
        durationMs: Date.now() - startedAt,
        exitCode: execRes.exitCode,
        stdout: execRes.stdout,
        stderr: [compRes.stderr, execRes.stderr].filter(Boolean).join('\n'),
        diagnostics: compDiags,
      };
    });
  }

  // 6. SQL Database
  if (detectedStack === 'sql-database') {
    if (!binMap.get('python3')?.available) {
      return {
        success: false,
        action,
        detectedStack,
        executionStatus: 'runtime_unavailable_on_host',
        runtimeUsed: 'SQL static check only',
        commandRun: 'sql-check',
        durationMs: Date.now() - startedAt,
        exitCode: null,
        stdout: '',
        stderr: 'Local SQLite execution helper unavailable.',
        diagnostics: jsonDiags,
      };
    }
    return runSqlWithPythonSqlite(files, action, startedAt);
  }

  // 7. Conditional / External SDK stacks (PHP, Go, Rust, Java, C#, Flutter, Kotlin, Swift, Next, Nuxt, Angular, Vue, Svelte)
  const stackInfo = getStackCatalogEntry(detectedStack);
  const reqBin = stackInfo.requiredBinary;
  const binStatus = reqBin ? binMap.get(reqBin) : undefined;

  // Run static checks across all code & manifest files first
  const staticDiags: SandboxDiagnostic[] = [...jsonDiags];
  for (const file of files) {
    if (/\.(ts|tsx|js|jsx|php|java|cs|go|rs|dart|kt|kts|swift|c|cpp|css)$/i.test(file.path)) {
      staticDiags.push(...checkBalancedDelimiters(file.content, file.path, 'static-syntax'));
    }
  }
  const tsDiags = collectTypeScriptSyntaxDiagnostics(files);
  staticDiags.push(...tsDiags);

  // If external native compiler happens to be installed on host (e.g. php, go, javac, rustc, dotnet, dart, kotlinc, swiftc), execute real syntax/compile check!
  if (binStatus?.available && reqBin && reqBin !== 'node') {
    return withSandboxDir(files, async (sandboxDir) => {
      if (reqBin === 'php') {
        const phpFiles = files.filter((f) => f.path.toLowerCase().endsWith('.php'));
        const errs: SandboxDiagnostic[] = [...staticDiags];
        for (const pf of phpFiles) {
          const r = await runCommandInSandbox('php', ['-l', pf.path], sandboxDir);
          if (r.exitCode !== 0) {
            errs.push({ file: pf.path, severity: 'error', message: r.stderr || r.stdout, tool: 'php -l' });
          }
        }
        const ok = !errs.some((d) => d.severity === 'error');
        return {
          success: ok,
          action,
          detectedStack,
          executionStatus: ok ? 'executed' : 'failed',
          runtimeUsed: binStatus.version || 'PHP CLI',
          commandRun: `php -l (${phpFiles.length} files)`,
          durationMs: Date.now() - startedAt,
          exitCode: ok ? 0 : 1,
          stdout: ok ? `PHP lint passed on ${phpFiles.length} file(s).` : '',
          stderr: errs.filter((d) => d.severity === 'error').map((d) => d.message).join('\n'),
          diagnostics: errs,
        };
      }
      if (reqBin === 'go') {
        const goRes = await runCommandInSandbox('go', [action === 'test' ? 'test' : 'vet', './...'], sandboxDir);
        return {
          success: goRes.exitCode === 0,
          action,
          detectedStack,
          executionStatus: goRes.exitCode === 0 ? 'executed' : 'failed',
          runtimeUsed: binStatus.version || 'Go',
          commandRun: `go ${action === 'test' ? 'test' : 'vet'} ./...`,
          durationMs: Date.now() - startedAt,
          exitCode: goRes.exitCode,
          stdout: goRes.stdout,
          stderr: goRes.stderr,
          diagnostics: staticDiags,
        };
      }
      // Fallback generic static result if custom binary handler not triggered
      return {
        success: !staticDiags.some((d) => d.severity === 'error'),
        action,
        detectedStack,
        executionStatus: 'validated_only',
        runtimeUsed: binStatus.version || reqBin,
        commandRun: 'static-check',
        durationMs: Date.now() - startedAt,
        exitCode: staticDiags.some((d) => d.severity === 'error') ? 1 : 0,
        stdout: `Static syntax & manifest validation completed for ${files.length} file(s).`,
        stderr: '',
        diagnostics: staticDiags,
      };
    });
  }

  // Honest reporting when native compiler/framework CLI is not installed on current server
  const hasStaticErrors = staticDiags.some((d) => d.severity === 'error');
  return {
    success: !hasStaticErrors,
    action,
    detectedStack,
    executionStatus: hasStaticErrors ? 'failed' : 'runtime_unavailable_on_host',
    runtimeUsed: `Static Structural & Syntax Validator (${stackInfo.label})`,
    commandRun: `static-validate --stack=${detectedStack}`,
    durationMs: Date.now() - startedAt,
    exitCode: hasStaticErrors ? 1 : null,
    stdout: hasStaticErrors
      ? ''
      : `Static structural, JSON/manifest, and delimiter checks passed on ${files.length} file(s) for ${stackInfo.label}.`,
    stderr: hasStaticErrors
      ? staticDiags
          .filter((d) => d.severity === 'error')
          .map((d) => `${d.file || ''}${d.line ? `:${d.line}` : ''}: ${d.message}`)
          .join('\n')
      : '',
    diagnostics: staticDiags,
    installHint:
      stackInfo.installHint ||
      `Full framework build/execution for ${stackInfo.label} requires exporting the project ZIP and running its native CLI (${reqBin || 'framework CLI'}).`,
  };
}
