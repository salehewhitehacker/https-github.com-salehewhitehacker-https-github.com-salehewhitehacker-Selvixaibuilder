import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { legalDocuments } from '../../../db/schema.ts';
import { DEFAULT_LANDING_MARQUEE } from '../../../shared/config/landingMarqueeDefaults.ts';
import type {
  LandingMarqueeBrandDTO,
  LandingMarqueeConfigDTO,
} from '../../../shared/types/models.ts';
import { sanitizeSolutionImageUrl } from './solutionsService.ts';

const MARQUEE_DOC_ID = '__landing_marquee__';
let marqueeSeeded = false;

function normalizeBrands(raw: unknown): LandingMarqueeBrandDTO[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: LandingMarqueeBrandDTO[] = [];

  for (let i = 0; i < Math.min(raw.length, 60); i += 1) {
    const item = raw[i];
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    const logoUrl =
      typeof obj.logoUrl === 'string' && obj.logoUrl.trim()
        ? sanitizeSolutionImageUrl(obj.logoUrl)
        : '';

    if (!name && !logoUrl) continue;

    let baseId =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .slice(0, 48)
        : name
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 48);
    if (!baseId) baseId = `brand-${i + 1}`;
    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);

    const glyph =
      typeof obj.glyph === 'string' && obj.glyph.trim()
        ? obj.glyph.trim().slice(0, 40)
        : id;

    normalized.push({
      id,
      name: name || 'Partner',
      glyph,
      logoUrl,
      isActive: obj.isActive !== false,
      sortOrder:
        typeof obj.sortOrder === 'number' && Number.isFinite(obj.sortOrder)
          ? Math.max(0, Math.min(999, Math.round(obj.sortOrder)))
          : normalized.length,
    });
  }

  return normalized.sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeMarqueePayload(
  raw: Partial<LandingMarqueeConfigDTO>,
  fallback: LandingMarqueeConfigDTO = DEFAULT_LANDING_MARQUEE
): LandingMarqueeConfigDTO {
  const heading =
    typeof raw.heading === 'string' && raw.heading.trim()
      ? raw.heading.trim().slice(0, 180)
      : fallback.heading;

  const brands = Array.isArray(raw.brands)
    ? normalizeBrands(raw.brands)
    : fallback.brands.map((b) => ({ ...b }));

  if (brands.length === 0) {
    throw new Error('Please keep at least one company in the scrolling marquee.');
  }

  return {
    heading,
    brands,
  };
}

function cloneDefaultMarquee(): LandingMarqueeConfigDTO {
  return {
    heading: DEFAULT_LANDING_MARQUEE.heading,
    brands: DEFAULT_LANDING_MARQUEE.brands.map((b) => ({ ...b })),
    updatedBy: 'system',
    updatedAt: null,
  };
}

export async function ensureLandingMarqueeSeeded(): Promise<void> {
  if (marqueeSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx
        .insert(legalDocuments)
        .values({
          id: MARQUEE_DOC_ID,
          title: 'Landing Scrolling Marquee Companies',
          subtitle: 'Internal JSON store for landing page scrolling brand marquee',
          lastUpdatedLabel: new Date().toISOString().slice(0, 10),
          contentMarkdown: JSON.stringify({
            heading: DEFAULT_LANDING_MARQUEE.heading,
            brands: DEFAULT_LANDING_MARQUEE.brands,
          }),
          updatedBy: 'system',
        })
        .onConflictDoNothing({ target: legalDocuments.id });
    });
    marqueeSeeded = true;
  } catch (err) {
    console.warn('[Landing Marquee Seed Warning]', err);
  }
}

async function readMarqueeRow(
  actorUid: string,
  actorRole: string
): Promise<LandingMarqueeConfigDTO> {
  await ensureLandingMarqueeSeeded();
  try {
    return await withRlsContext(actorUid, actorRole, async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, MARQUEE_DOC_ID))
        .limit(1);
      const row = rows[0];
      if (!row?.contentMarkdown) return cloneDefaultMarquee();
      const parsed = JSON.parse(row.contentMarkdown) as Partial<LandingMarqueeConfigDTO>;
      const normalized = normalizeMarqueePayload(parsed, DEFAULT_LANDING_MARQUEE);
      return {
        ...normalized,
        updatedBy: row.updatedBy ?? null,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      };
    });
  } catch {
    return cloneDefaultMarquee();
  }
}

export async function getPublicLandingMarquee(): Promise<LandingMarqueeConfigDTO> {
  const cfg = await readMarqueeRow('public', 'public');
  const activeBrands = cfg.brands.filter((b) => b.isActive);
  return {
    heading: cfg.heading,
    brands: activeBrands.length > 0 ? activeBrands : DEFAULT_LANDING_MARQUEE.brands,
    updatedBy: cfg.updatedBy ?? null,
    updatedAt: cfg.updatedAt ?? null,
  };
}

export async function getAdminLandingMarquee(
  actorUid: string,
  actorRole: string
): Promise<LandingMarqueeConfigDTO> {
  return readMarqueeRow(actorUid, actorRole);
}

export async function saveAdminLandingMarquee(params: {
  actorUid: string;
  actorRole: string;
  payload: Partial<LandingMarqueeConfigDTO>;
}): Promise<LandingMarqueeConfigDTO> {
  await ensureLandingMarqueeSeeded();
  const normalized = normalizeMarqueePayload(params.payload, DEFAULT_LANDING_MARQUEE);
  const serialized = JSON.stringify({
    heading: normalized.heading,
    brands: normalized.brands,
  });

  const savedRow = await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const [row] = await tx
      .insert(legalDocuments)
      .values({
        id: MARQUEE_DOC_ID,
        title: 'Landing Scrolling Marquee Companies',
        subtitle: 'Internal JSON store for landing page scrolling brand marquee',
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

  return {
    ...normalized,
    updatedBy: savedRow?.updatedBy ?? params.actorUid,
    updatedAt: savedRow?.updatedAt ? savedRow.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function restoreDefaultLandingMarquee(params: {
  actorUid: string;
  actorRole: string;
}): Promise<LandingMarqueeConfigDTO> {
  return saveAdminLandingMarquee({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    payload: cloneDefaultMarquee(),
  });
}
