import { asc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { legalDocuments, solutionPages } from '../../../db/schema.ts';
import { DEFAULT_SOLUTIONS_PAGES } from '../../../shared/config/solutionsDefaults.ts';
import type {
  SolutionMockupVariant,
  SolutionPageDTO,
  SolutionSecurityItemDTO,
  SolutionShowcaseCardDTO,
  SolutionTrustedCompanyDTO,
} from '../../../shared/types/models.ts';

const SOLUTIONS_FALLBACK_DOC_ID = '__solutions_catalog__';
let solutionsSeeded = false;

export function sanitizeSolutionImageUrl(raw?: string | null): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/') || val.startsWith('/')) {
    if (val.startsWith('//')) {
      throw new Error('Image URL must use https://, http://, or an uploaded image.');
    }
    return val.slice(0, 512);
  }
  if (/^https?:\/\//i.test(val)) {
    return val.slice(0, 1024);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    if (val.length > 4_500_000) {
      throw new Error('Uploaded image exceeds maximum allowed size (4.5 MB).');
    }
    return val;
  }
  throw new Error('Image URL must use https://, http://, /, or an uploaded image.');
}

export function normalizeSolutionSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `solution-${Date.now()}`;
}

const VALID_MOCKUP_VARIANTS = new Set<SolutionMockupVariant>([
  'renewal-radar',
  'feedback-hub',
  'design-system',
  'commerce-pos',
  'ops-metrics',
  'portal-records',
]);

function normalizeCompanies(raw: unknown): SolutionTrustedCompanyDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 16)
    .map((item, idx) => {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 48)
          : `company-${idx + 1}`;
      const glyph = typeof obj.glyph === 'string' ? obj.glyph.trim().slice(0, 40) : '';
      const logoUrl =
        typeof obj.logoUrl === 'string' && obj.logoUrl.trim()
          ? sanitizeSolutionImageUrl(obj.logoUrl)
          : '';
      return { id, name, glyph, logoUrl };
    })
    .filter((c) => c.name.length > 0 || Boolean(c.logoUrl));
}

function normalizeShowcaseCards(raw: unknown): SolutionShowcaseCardDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((item, idx) => {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `card-${idx + 1}`;
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const description =
        typeof obj.description === 'string' ? obj.description.trim().slice(0, 400) : '';
      const imageUrl =
        typeof obj.imageUrl === 'string' && obj.imageUrl.trim()
          ? sanitizeSolutionImageUrl(obj.imageUrl)
          : '';
      const promptTemplate =
        typeof obj.promptTemplate === 'string' ? obj.promptTemplate.trim().slice(0, 500) : '';
      const rawVariant = typeof obj.mockupVariant === 'string' ? obj.mockupVariant.trim() : '';
      const mockupVariant = VALID_MOCKUP_VARIANTS.has(rawVariant as SolutionMockupVariant)
        ? (rawVariant as SolutionMockupVariant)
        : 'renewal-radar';
      return {
        id,
        title,
        description,
        imageUrl,
        promptTemplate,
        mockupVariant,
      };
    })
    .filter((c) => c.title.length > 0);
}

function normalizeSecurityItems(raw: unknown): SolutionSecurityItemDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 8)
    .map((item, idx) => {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 48)
          : `sec-${idx + 1}`;
      const iconRaw = typeof obj.icon === 'string' ? obj.icon.trim() : 'lock';
      const icon: SolutionSecurityItemDTO['icon'] =
        iconRaw === 'shield' || iconRaw === 'database' || iconRaw === 'key' ? iconRaw : 'lock';
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const description =
        typeof obj.description === 'string' ? obj.description.trim().slice(0, 400) : '';
      const imageUrl =
        typeof obj.imageUrl === 'string' && obj.imageUrl.trim()
          ? sanitizeSolutionImageUrl(obj.imageUrl)
          : '';
      return { id, icon, title, description, imageUrl };
    })
    .filter((s) => s.title.length > 0);
}

export function normalizeSolutionPageInput(
  raw: Partial<SolutionPageDTO>,
  existing?: SolutionPageDTO
): SolutionPageDTO {
  const base = existing ?? DEFAULT_SOLUTIONS_PAGES[0];
  const slug = normalizeSolutionSlug(
    typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug : base.slug
  );
  const menuLabel =
    typeof raw.menuLabel === 'string' ? raw.menuLabel.trim().slice(0, 80) : base.menuLabel;
  if (menuLabel.length < 2) {
    throw new Error('Menu label must be at least 2 characters.');
  }

  const heroTitle =
    typeof raw.heroTitle === 'string' ? raw.heroTitle.trim().slice(0, 160) : base.heroTitle;
  if (heroTitle.length < 3) {
    throw new Error('Hero title must be at least 3 characters.');
  }

  return {
    slug,
    menuLabel,
    menuDescription:
      typeof raw.menuDescription === 'string'
        ? raw.menuDescription.trim().slice(0, 220)
        : base.menuDescription,
    isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : base.isActive,
    sortOrder:
      typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
        ? Math.max(0, Math.min(999, Math.round(raw.sortOrder)))
        : base.sortOrder,
    heroBadge:
      typeof raw.heroBadge === 'string' ? raw.heroBadge.trim().slice(0, 80) : base.heroBadge,
    heroTitle,
    heroSubtitle:
      typeof raw.heroSubtitle === 'string'
        ? raw.heroSubtitle.trim().slice(0, 500)
        : base.heroSubtitle,
    primaryCtaText:
      typeof raw.primaryCtaText === 'string' && raw.primaryCtaText.trim()
        ? raw.primaryCtaText.trim().slice(0, 60)
        : base.primaryCtaText,
    secondaryCtaText:
      typeof raw.secondaryCtaText === 'string'
        ? raw.secondaryCtaText.trim().slice(0, 60)
        : base.secondaryCtaText,
    heroImageUrl:
      raw.heroImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.heroImageUrl)
        : base.heroImageUrl,
    heroLeftTopImageUrl:
      raw.heroLeftTopImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.heroLeftTopImageUrl)
        : base.heroLeftTopImageUrl ?? '',
    heroLeftBottomImageUrl:
      raw.heroLeftBottomImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.heroLeftBottomImageUrl)
        : base.heroLeftBottomImageUrl ?? '',
    heroRightTopImageUrl:
      raw.heroRightTopImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.heroRightTopImageUrl)
        : base.heroRightTopImageUrl ?? '',
    heroRightBottomImageUrl:
      raw.heroRightBottomImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.heroRightBottomImageUrl)
        : base.heroRightBottomImageUrl ?? '',
    trustedHeading:
      typeof raw.trustedHeading === 'string'
        ? raw.trustedHeading.trim().slice(0, 200)
        : base.trustedHeading,
    trustedCompanies:
      raw.trustedCompanies !== undefined
        ? normalizeCompanies(raw.trustedCompanies)
        : base.trustedCompanies,
    showcaseCards:
      raw.showcaseCards !== undefined
        ? normalizeShowcaseCards(raw.showcaseCards)
        : base.showcaseCards,
    workflowBuildTitle:
      typeof raw.workflowBuildTitle === 'string' && raw.workflowBuildTitle.trim()
        ? raw.workflowBuildTitle.trim().slice(0, 60)
        : base.workflowBuildTitle,
    workflowBuildDescription:
      typeof raw.workflowBuildDescription === 'string'
        ? raw.workflowBuildDescription.trim().slice(0, 400)
        : base.workflowBuildDescription,
    workflowBuildPromptPlaceholder:
      typeof raw.workflowBuildPromptPlaceholder === 'string'
        ? raw.workflowBuildPromptPlaceholder.trim().slice(0, 120)
        : base.workflowBuildPromptPlaceholder,
    workflowBuildImageUrl:
      raw.workflowBuildImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.workflowBuildImageUrl)
        : base.workflowBuildImageUrl,
    workflowRunTitle:
      typeof raw.workflowRunTitle === 'string' && raw.workflowRunTitle.trim()
        ? raw.workflowRunTitle.trim().slice(0, 60)
        : base.workflowRunTitle,
    workflowRunDescription:
      typeof raw.workflowRunDescription === 'string'
        ? raw.workflowRunDescription.trim().slice(0, 400)
        : base.workflowRunDescription,
    workflowGovernTitle:
      typeof raw.workflowGovernTitle === 'string' && raw.workflowGovernTitle.trim()
        ? raw.workflowGovernTitle.trim().slice(0, 60)
        : base.workflowGovernTitle,
    workflowGovernDescription:
      typeof raw.workflowGovernDescription === 'string'
        ? raw.workflowGovernDescription.trim().slice(0, 400)
        : base.workflowGovernDescription,
    connectorsHeading:
      typeof raw.connectorsHeading === 'string'
        ? raw.connectorsHeading.trim().slice(0, 200)
        : base.connectorsHeading,
    connectorsCtaText:
      typeof raw.connectorsCtaText === 'string'
        ? raw.connectorsCtaText.trim().slice(0, 60)
        : base.connectorsCtaText,
    connectorsImageUrl:
      raw.connectorsImageUrl !== undefined
        ? sanitizeSolutionImageUrl(raw.connectorsImageUrl)
        : base.connectorsImageUrl,
    securityHeading:
      typeof raw.securityHeading === 'string'
        ? raw.securityHeading.trim().slice(0, 200)
        : base.securityHeading,
    securityItems:
      raw.securityItems !== undefined
        ? normalizeSecurityItems(raw.securityItems)
        : base.securityItems,
  };
}

function mapRowToDto(row: typeof solutionPages.$inferSelect): SolutionPageDTO {
  const p = (row.payloadJson ?? {}) as Partial<SolutionPageDTO>;
  return {
    ...DEFAULT_SOLUTIONS_PAGES[0],
    ...p,
    slug: row.slug,
    menuLabel: row.menuLabel,
    menuDescription: row.menuDescription ?? '',
    isActive: Boolean(row.isActive),
    sortOrder: Number.isFinite(row.sortOrder) ? row.sortOrder : 0,
    trustedCompanies: Array.isArray(p.trustedCompanies) ? p.trustedCompanies : [],
    showcaseCards: Array.isArray(p.showcaseCards) ? p.showcaseCards : [],
    securityItems: Array.isArray(p.securityItems) ? p.securityItems : [],
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function sortPages(pages: SolutionPageDTO[]): SolutionPageDTO[] {
  return [...pages].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.menuLabel.localeCompare(b.menuLabel)
  );
}

async function readFromFallbackDoc(actorUid: string, actorRole: string): Promise<SolutionPageDTO[] | null> {
  const rows = await withRlsContext(actorUid, actorRole, async (tx) => {
    return tx
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.id, SOLUTIONS_FALLBACK_DOC_ID))
      .limit(1);
  });
  if (!rows[0]?.contentMarkdown) return null;
  try {
    const parsed = JSON.parse(rows[0].contentMarkdown);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return sortPages(parsed as SolutionPageDTO[]);
    }
  } catch {}
  return null;
}

async function writeToFallbackDoc(
  actorUid: string,
  actorRole: string,
  pages: SolutionPageDTO[]
): Promise<void> {
  const sorted = sortPages(pages);
  const serialized = JSON.stringify(sorted);
  await withRlsContext(actorUid, actorRole, async (tx) => {
    await tx
      .insert(legalDocuments)
      .values({
        id: SOLUTIONS_FALLBACK_DOC_ID,
        title: 'Solutions Catalog Store',
        subtitle: 'Internal JSON store for Solutions CMS',
        lastUpdatedLabel: 'System',
        contentMarkdown: serialized,
        updatedBy: actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          contentMarkdown: serialized,
          updatedBy: actorUid,
          updatedAt: new Date(),
        },
      });
  });
}

export async function ensureSolutionsPagesSeeded(): Promise<void> {
  if (solutionsSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      const existing = await tx
        .select({ slug: solutionPages.slug })
        .from(solutionPages)
        .limit(1);
      if (existing.length === 0) {
        for (const page of DEFAULT_SOLUTIONS_PAGES) {
          await tx
            .insert(solutionPages)
            .values({
              slug: page.slug,
              menuLabel: page.menuLabel,
              menuDescription: page.menuDescription,
              isActive: page.isActive,
              sortOrder: page.sortOrder,
              payloadJson: page,
              updatedBy: 'system',
            })
            .onConflictDoNothing({ target: solutionPages.slug });
        }
      }
    });
    solutionsSeeded = true;
  } catch {
    // Table may not exist on restricted Cloud SQL sandboxes; try seeding fallback row once
    try {
      const fallbackExisting = await readFromFallbackDoc('system', 'system_auth');
      if (!fallbackExisting) {
        await writeToFallbackDoc('system', 'system_auth', DEFAULT_SOLUTIONS_PAGES);
      }
      solutionsSeeded = true;
    } catch (err) {
      console.warn('[Solutions Seed Warning]', err);
    }
  }
}

export async function getPublicSolutionsPages(): Promise<SolutionPageDTO[]> {
  await ensureSolutionsPagesSeeded();
  try {
    const rows = await withRlsContext('public', 'public', async (tx) => {
      return tx
        .select()
        .from(solutionPages)
        .where(eq(solutionPages.isActive, true))
        .orderBy(asc(solutionPages.sortOrder), asc(solutionPages.menuLabel));
    });
    if (rows.length > 0) {
      return rows.map(mapRowToDto);
    }
  } catch {
    // Fall through to fallback store
  }

  try {
    const fallback = await readFromFallbackDoc('public', 'public');
    if (fallback && fallback.length > 0) {
      return fallback.filter((p) => p.isActive);
    }
  } catch {}

  return DEFAULT_SOLUTIONS_PAGES.filter((p) => p.isActive);
}

export async function getAdminSolutionsPages(
  actorUid: string,
  actorRole: string
): Promise<SolutionPageDTO[]> {
  await ensureSolutionsPagesSeeded();
  try {
    const rows = await withRlsContext(actorUid, actorRole, async (tx) => {
      return tx
        .select()
        .from(solutionPages)
        .orderBy(asc(solutionPages.sortOrder), asc(solutionPages.menuLabel));
    });
    return rows.map(mapRowToDto);
  } catch {
    const fallback = await readFromFallbackDoc(actorUid, actorRole);
    return fallback ?? DEFAULT_SOLUTIONS_PAGES;
  }
}

export async function saveAdminSolutionPage(params: {
  actorUid: string;
  actorRole: string;
  targetSlug?: string;
  payload: Partial<SolutionPageDTO>;
}): Promise<SolutionPageDTO> {
  await ensureSolutionsPagesSeeded();
  const currentList = await getAdminSolutionsPages(params.actorUid, params.actorRole);
  const matchSlug = params.targetSlug
    ? normalizeSolutionSlug(params.targetSlug)
    : params.payload.slug
    ? normalizeSolutionSlug(params.payload.slug)
    : undefined;
  const existing = matchSlug ? currentList.find((p) => p.slug === matchSlug) : undefined;
  const normalized = normalizeSolutionPageInput(params.payload, existing);
  const nowIso = new Date().toISOString();
  const savedItem: SolutionPageDTO = {
    ...normalized,
    updatedBy: params.actorUid,
    updatedAt: nowIso,
  };

  try {
    const saved = await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
      if (matchSlug && matchSlug !== normalized.slug) {
        await tx.delete(solutionPages).where(eq(solutionPages.slug, matchSlug));
      }
      const rows = await tx
        .insert(solutionPages)
        .values({
          slug: normalized.slug,
          menuLabel: normalized.menuLabel,
          menuDescription: normalized.menuDescription,
          isActive: normalized.isActive,
          sortOrder: normalized.sortOrder,
          payloadJson: savedItem,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: solutionPages.slug,
          set: {
            menuLabel: normalized.menuLabel,
            menuDescription: normalized.menuDescription,
            isActive: normalized.isActive,
            sortOrder: normalized.sortOrder,
            payloadJson: savedItem,
            updatedBy: params.actorUid,
            updatedAt: new Date(),
          },
        })
        .returning();
      return rows[0];
    });
    return mapRowToDto(saved);
  } catch {
    const filtered = currentList.filter(
      (p) => p.slug !== matchSlug && p.slug !== normalized.slug
    );
    const nextList = sortPages([...filtered, savedItem]);
    await writeToFallbackDoc(params.actorUid, params.actorRole, nextList);
    return savedItem;
  }
}

export async function deleteAdminSolutionPage(params: {
  actorUid: string;
  actorRole: string;
  slug: string;
}): Promise<boolean> {
  const slug = normalizeSolutionSlug(params.slug);
  try {
    return await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
      const deleted = await tx
        .delete(solutionPages)
        .where(eq(solutionPages.slug, slug))
        .returning({ slug: solutionPages.slug });
      return deleted.length > 0;
    });
  } catch {
    const current = await getAdminSolutionsPages(params.actorUid, params.actorRole);
    const next = current.filter((p) => p.slug !== slug);
    if (next.length === current.length) return false;
    await writeToFallbackDoc(params.actorUid, params.actorRole, next);
    return true;
  }
}

export async function restoreDefaultSolutionsPages(params: {
  actorUid: string;
  actorRole: string;
}): Promise<SolutionPageDTO[]> {
  const nowIso = new Date().toISOString();
  const stampedDefaults = DEFAULT_SOLUTIONS_PAGES.map((p) => ({
    ...p,
    updatedBy: params.actorUid,
    updatedAt: nowIso,
  }));

  try {
    return await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
      for (const page of stampedDefaults) {
        await tx
          .insert(solutionPages)
          .values({
            slug: page.slug,
            menuLabel: page.menuLabel,
            menuDescription: page.menuDescription,
            isActive: page.isActive,
            sortOrder: page.sortOrder,
            payloadJson: page,
            updatedBy: params.actorUid,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: solutionPages.slug,
            set: {
              menuLabel: page.menuLabel,
              menuDescription: page.menuDescription,
              isActive: page.isActive,
              sortOrder: page.sortOrder,
              payloadJson: page,
              updatedBy: params.actorUid,
              updatedAt: new Date(),
            },
          });
      }
      const rows = await tx
        .select()
        .from(solutionPages)
        .orderBy(asc(solutionPages.sortOrder), asc(solutionPages.menuLabel));
      return rows.map(mapRowToDto);
    });
  } catch {
    await writeToFallbackDoc(params.actorUid, params.actorRole, stampedDefaults);
    return sortPages(stampedDefaults);
  }
}
