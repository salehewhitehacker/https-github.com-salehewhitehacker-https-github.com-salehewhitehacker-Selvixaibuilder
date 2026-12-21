import { eq } from 'drizzle-orm';
import {
  isDatabaseUnavailableError,
  logDatabaseUnavailableOnce,
  withRlsContext,
} from '../../../db/index.ts';
import { legalDocuments } from '../../../db/schema.ts';
import {
  DATABASE_CATALOG,
  STACK_CATALOG,
} from '../../../shared/runtime/stackCatalog.ts';
import type { StackStudioLogosConfigDTO } from '../../../shared/types/models.ts';
import { sanitizeSolutionImageUrl } from './solutionsService.ts';

const STACK_LOGOS_DOC_ID = '__stack_studio_logos__';

const ALLOWED_STACK_KEYS = new Set<string>([
  'auto',
  ...STACK_CATALOG.map((s) => s.id),
]);

const ALLOWED_DATABASE_KEYS = new Set<string>([
  'auto',
  ...DATABASE_CATALOG.map((d) => d.id),
  'none',
]);

let cache: { data: StackStudioLogosConfigDTO; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 15_000;

function sanitizeLogoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const sanitized = sanitizeSolutionImageUrl(trimmed);
  if (sanitized.startsWith('data:image/svg+xml;base64,')) {
    const b64 = sanitized.slice('data:image/svg+xml;base64,'.length);
    let decoded = '';
    try {
      decoded = Buffer.from(b64, 'base64').toString('utf8');
    } catch {
      throw new Error('Invalid base64 SVG logo data.');
    }
    if (
      /<script/i.test(decoded) ||
      /<foreignObject/i.test(decoded) ||
      /javascript:/i.test(decoded) ||
      /\son[a-z]+\s*=/i.test(decoded)
    ) {
      throw new Error('SVG logo contains unsupported active script content.');
    }
  }
  return sanitized;
}

function normalizeLogoMap(
  raw: unknown,
  allowedKeys: Set<string>
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const input = raw as Record<string, unknown>;
  const out: Record<string, string> = {};

  for (const [key, value] of Object.entries(input)) {
    if (!allowedKeys.has(key)) continue;
    const clean = sanitizeLogoUrl(value);
    if (clean) {
      out[key] = clean;
    }
  }
  return out;
}

function emptyConfig(): StackStudioLogosConfigDTO {
  return {
    stackLogos: {},
    databaseLogos: {},
    updatedBy: null,
    updatedAt: null,
  };
}

export function invalidateStackStudioLogosCache(): void {
  cache = null;
}

async function readRow(
  actorUid: string,
  actorRole: string
): Promise<StackStudioLogosConfigDTO> {
  try {
    return await withRlsContext(actorUid, actorRole, async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, STACK_LOGOS_DOC_ID))
        .limit(1);
      const row = rows[0];
      if (!row?.contentMarkdown) return emptyConfig();

      const parsed = JSON.parse(row.contentMarkdown) as Partial<StackStudioLogosConfigDTO>;
      return {
        stackLogos: normalizeLogoMap(parsed.stackLogos, ALLOWED_STACK_KEYS),
        databaseLogos: normalizeLogoMap(parsed.databaseLogos, ALLOWED_DATABASE_KEYS),
        updatedBy: row.updatedBy ?? null,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      };
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Stack Studio Logos', err);
      return emptyConfig();
    }
    console.warn('[Stack Studio Logos Read Warning]', err);
    return emptyConfig();
  }
}

export async function getPublicStackStudioLogos(): Promise<StackStudioLogosConfigDTO> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.data;
  }
  const data = await readRow('public', 'public');
  cache = { data, fetchedAt: Date.now() };
  return data;
}

export async function getAdminStackStudioLogos(
  actorUid: string,
  actorRole: string
): Promise<StackStudioLogosConfigDTO> {
  return readRow(actorUid, actorRole);
}

export async function saveAdminStackStudioLogos(params: {
  actorUid: string;
  actorRole: string;
  payload: Partial<StackStudioLogosConfigDTO>;
}): Promise<StackStudioLogosConfigDTO> {
  const stackLogos = normalizeLogoMap(params.payload.stackLogos, ALLOWED_STACK_KEYS);
  const databaseLogos = normalizeLogoMap(params.payload.databaseLogos, ALLOWED_DATABASE_KEYS);

  const serialized = JSON.stringify({
    stackLogos,
    databaseLogos,
  });

  if (serialized.length > 6_500_000) {
    throw new Error(
      'Total custom logo payload is too large. Please compress large images or use HTTPS logo URLs.'
    );
  }

  const savedRow = await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const [row] = await tx
      .insert(legalDocuments)
      .values({
        id: STACK_LOGOS_DOC_ID,
        title: 'Stack Studio Custom Logos',
        subtitle: 'Internal JSON store for custom logos across All Stacks and Target Databases',
        lastUpdatedLabel: new Date().toISOString().slice(0, 10),
        contentMarkdown: serialized,
        updatedBy: params.actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          lastUpdatedLabel: new Date().toISOString().slice(0, 10),
          contentMarkdown: serialized,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  });

  const result: StackStudioLogosConfigDTO = {
    stackLogos,
    databaseLogos,
    updatedBy: savedRow?.updatedBy ?? params.actorUid,
    updatedAt: savedRow?.updatedAt ? savedRow.updatedAt.toISOString() : new Date().toISOString(),
  };

  cache = { data: result, fetchedAt: Date.now() };
  return result;
}

export async function resetAdminStackStudioLogos(params: {
  actorUid: string;
  actorRole: string;
}): Promise<StackStudioLogosConfigDTO> {
  return saveAdminStackStudioLogos({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    payload: {
      stackLogos: {},
      databaseLogos: {},
    },
  });
}
