import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { legalDocuments } from '../../../db/schema.ts';
import {
  DEFAULT_LEGAL_DOCUMENTS,
  DEFAULT_PRIVACY_DOCUMENT,
  DEFAULT_TERMS_DOCUMENT,
  interpolateLegalDocument,
} from '../../../shared/config/legalDefaults.ts';
import type {
  LegalDocumentDTO,
  LegalDocumentId,
  LegalDocumentsBundleDTO,
} from '../../../shared/types/models.ts';
import { getEffectiveDomainConfig } from '../deployment/domainManagementService.ts';

let legalSeeded = false;

export function isValidLegalDocumentId(value: unknown): value is LegalDocumentId {
  return value === 'privacy' || value === 'terms';
}

export async function ensureLegalDocumentsSeeded(): Promise<void> {
  if (legalSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      for (const doc of [DEFAULT_PRIVACY_DOCUMENT, DEFAULT_TERMS_DOCUMENT]) {
        await tx
          .insert(legalDocuments)
          .values({
            id: doc.id,
            title: doc.title,
            subtitle: doc.subtitle,
            lastUpdatedLabel: doc.lastUpdatedLabel,
            contentMarkdown: doc.contentMarkdown,
            updatedBy: 'system',
          })
          .onConflictDoNothing({ target: legalDocuments.id });
      }
    });
    legalSeeded = true;
  } catch (err) {
    console.warn('[Legal Documents Seed Warning]', err);
  }
}

function mapRowToDto(
  row: typeof legalDocuments.$inferSelect | undefined,
  fallback: LegalDocumentDTO
): LegalDocumentDTO {
  if (!row) return fallback;
  return {
    id: row.id === 'terms' ? 'terms' : 'privacy',
    title: row.title || fallback.title,
    subtitle: row.subtitle ?? fallback.subtitle,
    lastUpdatedLabel: row.lastUpdatedLabel || fallback.lastUpdatedLabel,
    contentMarkdown: row.contentMarkdown || fallback.contentMarkdown,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function getRawLegalDocuments(
  actorUid = 'public',
  actorRole = 'public'
): Promise<LegalDocumentsBundleDTO> {
  await ensureLegalDocumentsSeeded();
  try {
    return await withRlsContext(actorUid, actorRole, async (tx) => {
      const rows = await tx.select().from(legalDocuments);
      const byId = new Map(rows.map((r) => [r.id, r]));
      return {
        privacy: mapRowToDto(byId.get('privacy'), DEFAULT_PRIVACY_DOCUMENT),
        terms: mapRowToDto(byId.get('terms'), DEFAULT_TERMS_DOCUMENT),
      };
    });
  } catch {
    return DEFAULT_LEGAL_DOCUMENTS;
  }
}

export async function getPublicLegalDocuments(): Promise<LegalDocumentsBundleDTO> {
  const [bundle, domains] = await Promise.all([
    getRawLegalDocuments('public', 'public'),
    getEffectiveDomainConfig(),
  ]);
  return {
    privacy: interpolateLegalDocument(bundle.privacy, domains),
    terms: interpolateLegalDocument(bundle.terms, domains),
  };
}

export async function saveAdminLegalDocument(params: {
  actorUid: string;
  actorRole: string;
  id: LegalDocumentId;
  title: string;
  subtitle: string;
  lastUpdatedLabel: string;
  contentMarkdown: string;
}): Promise<LegalDocumentDTO> {
  await ensureLegalDocumentsSeeded();
  const title = params.title.trim().slice(0, 160);
  const subtitle = params.subtitle.trim().slice(0, 400);
  const lastUpdatedLabel = params.lastUpdatedLabel.trim().slice(0, 80);
  const contentMarkdown = params.contentMarkdown.trim().slice(0, 50000);

  if (title.length < 3) {
    throw new Error('Document title must be at least 3 characters.');
  }
  if (lastUpdatedLabel.length < 2) {
    throw new Error('Last updated label is required.');
  }
  if (contentMarkdown.length < 20) {
    throw new Error('Document content must be at least 20 characters.');
  }

  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const saved = await tx
      .insert(legalDocuments)
      .values({
        id: params.id,
        title,
        subtitle,
        lastUpdatedLabel,
        contentMarkdown,
        updatedBy: params.actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          title,
          subtitle,
          lastUpdatedLabel,
          contentMarkdown,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        },
      })
      .returning();

    const fallback =
      params.id === 'terms' ? DEFAULT_TERMS_DOCUMENT : DEFAULT_PRIVACY_DOCUMENT;
    return mapRowToDto(saved[0], fallback);
  });
}

export async function resetAdminLegalDocument(params: {
  actorUid: string;
  actorRole: string;
  id: LegalDocumentId;
}): Promise<LegalDocumentDTO> {
  await ensureLegalDocumentsSeeded();
  const def = params.id === 'terms' ? DEFAULT_TERMS_DOCUMENT : DEFAULT_PRIVACY_DOCUMENT;
  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    await tx
      .update(legalDocuments)
      .set({
        title: def.title,
        subtitle: def.subtitle,
        lastUpdatedLabel: def.lastUpdatedLabel,
        contentMarkdown: def.contentMarkdown,
        updatedBy: params.actorUid,
        updatedAt: new Date(),
      })
      .where(eq(legalDocuments.id, params.id));

    const rows = await tx
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.id, params.id));
    return mapRowToDto(rows[0], def);
  });
}
