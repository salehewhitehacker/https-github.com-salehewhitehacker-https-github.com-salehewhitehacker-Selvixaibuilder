import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { legalDocuments } from '../../../db/schema.ts';
import { DEFAULT_LANDING_STACK } from '../../../shared/config/landingStackDefaults.ts';
import type {
  LandingStackAccentTheme,
  LandingStackBadgeTone,
  LandingStackConfigDTO,
  LandingStackItemDTO,
} from '../../../shared/types/models.ts';
import { sanitizeSolutionImageUrl } from './solutionsService.ts';

const STACK_DOC_ID = '__landing_stack__';
let stackSeeded = false;

const VALID_ACCENT_THEMES = new Set<LandingStackAccentTheme>([
  'sky',
  'violet',
  'indigo',
  'mint',
  'lavender',
  'azure',
  'rose',
  'cyan',
  'cobalt',
]);

function normalizeStackItems(raw: unknown): LandingStackItemDTO[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: LandingStackItemDTO[] = [];

  for (let i = 0; i < Math.min(raw.length, 36); i += 1) {
    const item = raw[i];
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 64) : '';
    const subtitle =
      typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 64) : '';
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
    if (!baseId) baseId = `stack-${i + 1}`;
    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);

    const badgeTone: LandingStackBadgeTone =
      obj.badgeTone === 'available' ? 'available' : 'ready';
    const badgeText =
      typeof obj.badgeText === 'string' && obj.badgeText.trim()
        ? obj.badgeText.trim().slice(0, 32)
        : badgeTone === 'ready'
        ? 'Ready to Use'
        : 'Available';

    const iconKey =
      typeof obj.iconKey === 'string' && obj.iconKey.trim()
        ? obj.iconKey.trim().slice(0, 40)
        : id.replace(/-/g, '_');

    const rawAccent = typeof obj.accentTheme === 'string' ? obj.accentTheme.trim() : '';
    const accentTheme: LandingStackAccentTheme = VALID_ACCENT_THEMES.has(
      rawAccent as LandingStackAccentTheme
    )
      ? (rawAccent as LandingStackAccentTheme)
      : (Array.from(VALID_ACCENT_THEMES)[i % VALID_ACCENT_THEMES.size] as LandingStackAccentTheme);

    const targetAction =
      typeof obj.targetAction === 'string' && obj.targetAction.trim()
        ? obj.targetAction.trim().slice(0, 48)
        : 'capabilities';

    normalized.push({
      id,
      name: name || 'Integration',
      subtitle: subtitle || 'Platform Module',
      badgeText,
      badgeTone,
      iconKey,
      logoUrl,
      accentTheme,
      targetAction,
      isActive: obj.isActive !== false,
      sortOrder:
        typeof obj.sortOrder === 'number' && Number.isFinite(obj.sortOrder)
          ? Math.max(0, Math.min(999, Math.round(obj.sortOrder)))
          : normalized.length,
    });
  }

  return normalized.sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeStackPayload(
  raw: Partial<LandingStackConfigDTO>,
  fallback: LandingStackConfigDTO = DEFAULT_LANDING_STACK
): LandingStackConfigDTO {
  const heading =
    typeof raw.heading === 'string' && raw.heading.trim()
      ? raw.heading.trim().slice(0, 120)
      : fallback.heading;
  const subheading =
    typeof raw.subheading === 'string' && raw.subheading.trim()
      ? raw.subheading.trim().slice(0, 240)
      : fallback.subheading;
  const footerTitle =
    typeof raw.footerTitle === 'string' && raw.footerTitle.trim()
      ? raw.footerTitle.trim().slice(0, 120)
      : fallback.footerTitle;
  const footerSubtitle =
    typeof raw.footerSubtitle === 'string' && raw.footerSubtitle.trim()
      ? raw.footerSubtitle.trim().slice(0, 240)
      : fallback.footerSubtitle;

  const items = Array.isArray(raw.items)
    ? normalizeStackItems(raw.items)
    : fallback.items.map((item) => ({ ...item }));

  if (items.length === 0) {
    throw new Error('Please keep at least one stack integration card.');
  }

  return {
    heading,
    subheading,
    footerTitle,
    footerSubtitle,
    items,
  };
}

function cloneDefaultStack(): LandingStackConfigDTO {
  return {
    heading: DEFAULT_LANDING_STACK.heading,
    subheading: DEFAULT_LANDING_STACK.subheading,
    footerTitle: DEFAULT_LANDING_STACK.footerTitle,
    footerSubtitle: DEFAULT_LANDING_STACK.footerSubtitle,
    items: DEFAULT_LANDING_STACK.items.map((item) => ({ ...item })),
    updatedBy: 'system',
    updatedAt: null,
  };
}

export async function ensureLandingStackSeeded(): Promise<void> {
  if (stackSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx
        .insert(legalDocuments)
        .values({
          id: STACK_DOC_ID,
          title: 'Landing Stack Showcase Cards',
          subtitle: 'Internal JSON store for landing page For building and beyond stack cards',
          lastUpdatedLabel: new Date().toISOString().slice(0, 10),
          contentMarkdown: JSON.stringify({
            heading: DEFAULT_LANDING_STACK.heading,
            subheading: DEFAULT_LANDING_STACK.subheading,
            footerTitle: DEFAULT_LANDING_STACK.footerTitle,
            footerSubtitle: DEFAULT_LANDING_STACK.footerSubtitle,
            items: DEFAULT_LANDING_STACK.items,
          }),
          updatedBy: 'system',
        })
        .onConflictDoNothing({ target: legalDocuments.id });
    });
    stackSeeded = true;
  } catch (err) {
    console.warn('[Landing Stack Seed Warning]', err);
  }
}

async function readStackRow(
  actorUid: string,
  actorRole: string
): Promise<LandingStackConfigDTO> {
  await ensureLandingStackSeeded();
  try {
    return await withRlsContext(actorUid, actorRole, async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, STACK_DOC_ID))
        .limit(1);
      const row = rows[0];
      if (!row?.contentMarkdown) return cloneDefaultStack();
      const parsed = JSON.parse(row.contentMarkdown) as Partial<LandingStackConfigDTO>;
      const normalized = normalizeStackPayload(parsed, DEFAULT_LANDING_STACK);
      return {
        ...normalized,
        updatedBy: row.updatedBy ?? null,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      };
    });
  } catch {
    return cloneDefaultStack();
  }
}

export async function getPublicLandingStack(): Promise<LandingStackConfigDTO> {
  const cfg = await readStackRow('public', 'public');
  const activeItems = cfg.items.filter((item) => item.isActive !== false);
  return {
    heading: cfg.heading,
    subheading: cfg.subheading,
    footerTitle: cfg.footerTitle,
    footerSubtitle: cfg.footerSubtitle,
    items: activeItems.length > 0 ? activeItems : DEFAULT_LANDING_STACK.items,
    updatedBy: cfg.updatedBy ?? null,
    updatedAt: cfg.updatedAt ?? null,
  };
}

export async function getAdminLandingStack(
  actorUid: string,
  actorRole: string
): Promise<LandingStackConfigDTO> {
  return readStackRow(actorUid, actorRole);
}

export async function saveAdminLandingStack(params: {
  actorUid: string;
  actorRole: string;
  payload: Partial<LandingStackConfigDTO>;
}): Promise<LandingStackConfigDTO> {
  await ensureLandingStackSeeded();
  const normalized = normalizeStackPayload(params.payload, DEFAULT_LANDING_STACK);
  const serialized = JSON.stringify({
    heading: normalized.heading,
    subheading: normalized.subheading,
    footerTitle: normalized.footerTitle,
    footerSubtitle: normalized.footerSubtitle,
    items: normalized.items,
  });

  const savedRow = await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const [row] = await tx
      .insert(legalDocuments)
      .values({
        id: STACK_DOC_ID,
        title: 'Landing Stack Showcase Cards',
        subtitle: 'Internal JSON store for landing page For building and beyond stack cards',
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

export async function restoreDefaultLandingStack(params: {
  actorUid: string;
  actorRole: string;
}): Promise<LandingStackConfigDTO> {
  return saveAdminLandingStack({
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    payload: cloneDefaultStack(),
  });
}
