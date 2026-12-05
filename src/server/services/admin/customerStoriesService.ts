import { asc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { customerStories } from '../../../db/schema.ts';
import { DEFAULT_CUSTOMER_STORIES } from '../../../shared/config/storiesDefaults.ts';
import type { CustomerStoryDTO, CustomerStoryMetricDTO } from '../../../shared/types/models.ts';

let storiesSeeded = false;

export function sanitizeStoryImageUrl(raw?: string | null): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/')) {
    return val.slice(0, 512);
  }
  if (/^https?:\/\//i.test(val)) {
    return val.slice(0, 1024);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    if (val.length > 4_500_000) {
      throw new Error('Uploaded story image exceeds maximum allowed size.');
    }
    return val;
  }
  throw new Error('Story image URL must use https://, http://, /assets/, or an uploaded image.');
}

function normalizeMetrics(raw: unknown): CustomerStoryMetricDTO[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .map((m) => {
      const item = m && typeof m === 'object' ? (m as Record<string, unknown>) : {};
      const value = typeof item.value === 'string' ? item.value.trim().slice(0, 40) : '';
      const label = typeof item.label === 'string' ? item.label.trim().slice(0, 120) : '';
      return { value, label };
    })
    .filter((m) => m.value.length > 0 && m.label.length > 0);
}

function mapRowToDto(row: typeof customerStories.$inferSelect): CustomerStoryDTO {
  return {
    id: row.id,
    company: row.company,
    headline: row.headline ?? '',
    summary: row.summary,
    beforeText: row.beforeText ?? '',
    outcomeText: row.outcomeText ?? '',
    imageUrl: row.imageUrl ?? '',
    metrics: Array.isArray(row.metricsJson) ? normalizeMetrics(row.metricsJson) : [],
    isFeatured: Boolean(row.isFeatured),
    isActive: Boolean(row.isActive),
    sortOrder: Number.isFinite(row.sortOrder) ? row.sortOrder : 0,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function ensureCustomerStoriesSeeded(): Promise<void> {
  if (storiesSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      const existing = await tx.select({ id: customerStories.id }).from(customerStories).limit(1);
      if (existing.length === 0) {
        for (const story of DEFAULT_CUSTOMER_STORIES) {
          await tx
            .insert(customerStories)
            .values({
              id: story.id,
              company: story.company,
              headline: story.headline,
              summary: story.summary,
              beforeText: story.beforeText,
              outcomeText: story.outcomeText,
              imageUrl: story.imageUrl,
              metricsJson: story.metrics,
              isFeatured: story.isFeatured,
              isActive: story.isActive,
              sortOrder: story.sortOrder,
              updatedBy: 'system',
            })
            .onConflictDoNothing({ target: customerStories.id });
        }
      }
    });
    storiesSeeded = true;
  } catch (err) {
    console.warn('[Customer Stories Seed Warning]', err);
  }
}

export async function getPublicCustomerStories(): Promise<CustomerStoryDTO[]> {
  await ensureCustomerStoriesSeeded();
  try {
    const rows = await withRlsContext('public', 'public', async (tx) => {
      return tx
        .select()
        .from(customerStories)
        .where(eq(customerStories.isActive, true))
        .orderBy(asc(customerStories.sortOrder), asc(customerStories.company));
    });
    if (rows.length === 0) {
      return DEFAULT_CUSTOMER_STORIES.filter((s) => s.isActive);
    }
    return rows.map(mapRowToDto);
  } catch {
    return DEFAULT_CUSTOMER_STORIES.filter((s) => s.isActive);
  }
}

export async function getAdminCustomerStories(
  actorUid: string,
  actorRole: string
): Promise<CustomerStoryDTO[]> {
  await ensureCustomerStoriesSeeded();
  return withRlsContext(actorUid, actorRole, async (tx) => {
    const rows = await tx
      .select()
      .from(customerStories)
      .orderBy(asc(customerStories.sortOrder), asc(customerStories.company));
    return rows.map(mapRowToDto);
  });
}

export async function saveAdminCustomerStory(params: {
  actorUid: string;
  actorRole: string;
  id?: string;
  company: string;
  headline?: string;
  summary: string;
  beforeText?: string;
  outcomeText?: string;
  imageUrl?: string;
  metrics?: CustomerStoryMetricDTO[];
  isFeatured?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<CustomerStoryDTO> {
  await ensureCustomerStoriesSeeded();

  const rawId = (params.id ?? '').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
  const company = params.company.trim().slice(0, 120);
  const headline = (params.headline ?? '').trim().slice(0, 220);
  const summary = params.summary.trim().slice(0, 1200);
  const beforeText = (params.beforeText ?? '').trim().slice(0, 800);
  const outcomeText = (params.outcomeText ?? '').trim().slice(0, 800);
  const imageUrl = sanitizeStoryImageUrl(params.imageUrl);
  const metrics = normalizeMetrics(params.metrics);
  const isFeatured = Boolean(params.isFeatured);
  const isActive = params.isActive !== undefined ? Boolean(params.isActive) : true;
  const sortOrder =
    typeof params.sortOrder === 'number' && Number.isFinite(params.sortOrder)
      ? Math.max(0, Math.min(999, Math.round(params.sortOrder)))
      : 0;

  if (company.length < 2) {
    throw new Error('Company or customer name must be at least 2 characters.');
  }
  if (summary.length < 10) {
    throw new Error('Story summary must be at least 10 characters.');
  }

  const id =
    rawId ||
    company
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) ||
    `story-${Date.now()}`;

  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    if (isFeatured) {
      await tx.update(customerStories).set({ isFeatured: false });
    }

    const saved = await tx
      .insert(customerStories)
      .values({
        id,
        company,
        headline,
        summary,
        beforeText,
        outcomeText,
        imageUrl,
        metricsJson: metrics,
        isFeatured,
        isActive,
        sortOrder,
        updatedBy: params.actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: customerStories.id,
        set: {
          company,
          headline,
          summary,
          beforeText,
          outcomeText,
          imageUrl,
          metricsJson: metrics,
          isFeatured,
          isActive,
          sortOrder,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapRowToDto(saved[0]);
  });
}

export async function deleteAdminCustomerStory(params: {
  actorUid: string;
  actorRole: string;
  id: string;
}): Promise<boolean> {
  const id = params.id.trim();
  if (!id) throw new Error('Story ID is required.');
  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const deleted = await tx
      .delete(customerStories)
      .where(eq(customerStories.id, id))
      .returning({ id: customerStories.id });
    return deleted.length > 0;
  });
}

export async function restoreDefaultCustomerStories(params: {
  actorUid: string;
  actorRole: string;
}): Promise<CustomerStoryDTO[]> {
  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    for (const story of DEFAULT_CUSTOMER_STORIES) {
      await tx
        .insert(customerStories)
        .values({
          id: story.id,
          company: story.company,
          headline: story.headline,
          summary: story.summary,
          beforeText: story.beforeText,
          outcomeText: story.outcomeText,
          imageUrl: story.imageUrl,
          metricsJson: story.metrics,
          isFeatured: story.isFeatured,
          isActive: story.isActive,
          sortOrder: story.sortOrder,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: customerStories.id,
          set: {
            company: story.company,
            headline: story.headline,
            summary: story.summary,
            beforeText: story.beforeText,
            outcomeText: story.outcomeText,
            imageUrl: story.imageUrl,
            metricsJson: story.metrics,
            isFeatured: story.isFeatured,
            isActive: story.isActive,
            sortOrder: story.sortOrder,
            updatedBy: params.actorUid,
            updatedAt: new Date(),
          },
        });
    }
    const rows = await tx
      .select()
      .from(customerStories)
      .orderBy(asc(customerStories.sortOrder), asc(customerStories.company));
    return rows.map(mapRowToDto);
  });
}
