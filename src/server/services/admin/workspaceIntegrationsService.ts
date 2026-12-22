import { and, asc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  userIntegrationConnections,
  workspaceIntegrationsCatalog,
} from '../../../db/schema.ts';
import { DEFAULT_WORKSPACE_INTEGRATIONS } from '../../../shared/config/integrationsDefaults.ts';
import type {
  ConnectorAccessScope,
  ConnectorApprovalMode,
  ConnectorEnvironment,
  GoogleWorkspaceServiceType,
  UserIntegrationConnectionDTO,
  WorkspaceIntegrationAuthType,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../../shared/types/models.ts';
import { encryptSecret, maskApiKey } from './cryptoSecurity.ts';

let integrationsCatalogSeeded = false;

const VALID_AUTH_TYPES: WorkspaceIntegrationAuthType[] = ['google_oauth', 'api_key', 'webhook'];
const VALID_GOOGLE_SERVICES: GoogleWorkspaceServiceType[] = ['gmail', 'drive', 'sheets', 'calendar'];
const VALID_ENVIRONMENTS: ConnectorEnvironment[] = ['sandbox', 'live'];
const VALID_ACCESS_SCOPES: ConnectorAccessScope[] = ['workspace', 'private', 'restricted'];
const VALID_APPROVAL_MODES: ConnectorApprovalMode[] = ['ask', 'always_allow', 'read_only'];

const DEFAULT_BY_ID = new Map<string, WorkspaceIntegrationCatalogItemDTO>(
  DEFAULT_WORKSPACE_INTEGRATIONS.map((item) => [item.id, item])
);

function normalizeAuthType(raw?: unknown): WorkspaceIntegrationAuthType {
  if (typeof raw === 'string' && VALID_AUTH_TYPES.includes(raw as WorkspaceIntegrationAuthType)) {
    return raw as WorkspaceIntegrationAuthType;
  }
  return 'api_key';
}

function normalizeGoogleService(raw?: unknown): GoogleWorkspaceServiceType | null {
  if (typeof raw === 'string' && VALID_GOOGLE_SERVICES.includes(raw as GoogleWorkspaceServiceType)) {
    return raw as GoogleWorkspaceServiceType;
  }
  return null;
}

function normalizeEnvironment(raw?: unknown): ConnectorEnvironment {
  if (typeof raw === 'string' && VALID_ENVIRONMENTS.includes(raw as ConnectorEnvironment)) {
    return raw as ConnectorEnvironment;
  }
  return 'live';
}

function normalizeAccessScope(raw?: unknown): ConnectorAccessScope {
  if (typeof raw === 'string' && VALID_ACCESS_SCOPES.includes(raw as ConnectorAccessScope)) {
    return raw as ConnectorAccessScope;
  }
  return 'workspace';
}

function normalizeApprovalMode(raw?: unknown): ConnectorApprovalMode {
  if (typeof raw === 'string' && VALID_APPROVAL_MODES.includes(raw as ConnectorApprovalMode)) {
    return raw as ConnectorApprovalMode;
  }
  return 'ask';
}

function normalizeProjectIds(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, 120);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
    if (out.length >= 200) break;
  }
  return out;
}

export function sanitizeSafeExternalUrl(raw?: string | null, label = 'URL'): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  let parsed: URL;
  try {
    parsed = new URL(val);
  } catch {
    throw new Error(`${label} must be a valid https:// or http:// URL.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${label} must use https:// or http://.`);
  }
  return parsed.toString().slice(0, 1024);
}

export function sanitizeIntegrationLogoUrl(raw?: string | null): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  if (val.startsWith('/src/assets/') || val.startsWith('/assets/')) {
    return val.slice(0, 512);
  }
  if (/^https?:\/\//i.test(val)) {
    return val.slice(0, 1024);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    if (val.length > 2_500_000) {
      throw new Error('Uploaded logo image exceeds maximum allowed size.');
    }
    return val;
  }
  throw new Error('Logo URL must use https://, http://, /assets/, or an uploaded image.');
}

export function validateExternalEndpointUrl(raw?: string | null): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  let parsed: URL;
  try {
    parsed = new URL(val);
  } catch {
    throw new Error('Custom endpoint URL must be a valid http(s) URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Custom endpoint URL must use https:// or http://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Custom endpoint URL cannot point to local or private network addresses.');
  }
  return parsed.toString().slice(0, 512);
}

function mapCatalogRowToDto(
  row: typeof workspaceIntegrationsCatalog.$inferSelect
): WorkspaceIntegrationCatalogItemDTO {
  const fallback = DEFAULT_BY_ID.get(row.id);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    authType: normalizeAuthType(row.authType),
    googleService: normalizeGoogleService(row.googleService),
    description: row.description ?? '',
    logoUrl: row.logoUrl ?? '',
    brandColor: row.brandColor || '#0B57D0',
    apiKeyLabel: row.apiKeyLabel || 'API Key',
    apiKeyPlaceholder: row.apiKeyPlaceholder || 'Paste your API key...',
    docsUrl: (row.docsUrl ?? '').trim() || fallback?.docsUrl || '',
    termsUrl: (row.termsUrl ?? '').trim() || fallback?.termsUrl || '',
    pricingUrl: (row.pricingUrl ?? '').trim() || fallback?.pricingUrl || '',
    providerRulesUrl: (row.providerRulesUrl ?? '').trim() || fallback?.providerRulesUrl || '',
    credentialsUrl: (row.credentialsUrl ?? '').trim() || fallback?.credentialsUrl || '',
    createdByLabel: (row.createdByLabel ?? '').trim() || fallback?.createdByLabel || '',
    createdByUrl: (row.createdByUrl ?? '').trim() || fallback?.createdByUrl || '',
    limitationsText: (row.limitationsText ?? '').trim() || fallback?.limitationsText || '',
    usesCredits: row.usesCredits ?? fallback?.usesCredits ?? false,
    supportsEnvironment: row.supportsEnvironment ?? fallback?.supportsEnvironment ?? false,
    isRecommended: Boolean(row.isRecommended),
    isFeatured: Boolean(row.isFeatured),
    isActive: Boolean(row.isActive),
    sortOrder: Number.isFinite(row.sortOrder) ? row.sortOrder : 0,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function mapConnectionRowToDto(
  row: typeof userIntegrationConnections.$inferSelect
): UserIntegrationConnectionDTO {
  return {
    id: row.id,
    integrationId: row.integrationId,
    customName: row.customName ?? null,
    customCategory: row.customCategory ?? null,
    customDescription: row.customDescription ?? null,
    customLogoUrl: row.customLogoUrl ?? null,
    customEndpointUrl: row.customEndpointUrl ?? null,
    authType: normalizeAuthType(row.authType),
    status: row.status === 'disconnected' ? 'disconnected' : 'connected',
    accountLabel: row.accountLabel ?? '',
    maskedSecret: row.maskedSecret ?? '',
    environment: normalizeEnvironment(row.environment),
    publicClientId: row.publicClientId ?? null,
    accessScope: normalizeAccessScope(row.accessScope),
    approvalMode: normalizeApprovalMode(row.approvalMode),
    linkedProjectIds: normalizeProjectIds(row.linkedProjectIdsJson),
    creditsUsed30d: Number.isFinite(row.creditsUsed30d) ? row.creditsUsed30d : 0,
    connectedAt: row.connectedAt ? row.connectedAt.toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function ensureWorkspaceIntegrationsSeeded(): Promise<void> {
  if (integrationsCatalogSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      const existing = await tx
        .select()
        .from(workspaceIntegrationsCatalog);
      if (existing.length === 0) {
        for (const item of DEFAULT_WORKSPACE_INTEGRATIONS) {
          await tx
            .insert(workspaceIntegrationsCatalog)
            .values({
              id: item.id,
              name: item.name,
              category: item.category,
              authType: item.authType,
              googleService: item.googleService,
              description: item.description,
              logoUrl: item.logoUrl,
              brandColor: item.brandColor,
              apiKeyLabel: item.apiKeyLabel,
              apiKeyPlaceholder: item.apiKeyPlaceholder,
              docsUrl: item.docsUrl ?? '',
              termsUrl: item.termsUrl ?? '',
              pricingUrl: item.pricingUrl ?? '',
              providerRulesUrl: item.providerRulesUrl ?? '',
              credentialsUrl: item.credentialsUrl ?? '',
              createdByLabel: item.createdByLabel ?? '',
              createdByUrl: item.createdByUrl ?? '',
              limitationsText: item.limitationsText ?? '',
              usesCredits: Boolean(item.usesCredits),
              supportsEnvironment: Boolean(item.supportsEnvironment),
              isRecommended: item.isRecommended,
              isFeatured: item.isFeatured,
              isActive: item.isActive,
              sortOrder: item.sortOrder,
              updatedBy: 'system',
            })
            .onConflictDoNothing({ target: workspaceIntegrationsCatalog.id });
        }
      } else {
        // Additive insert for newly introduced integrations (never overwrites existing rows or user data)
        const additiveIds = new Set(['snippe', 'paypal']);
        const existingMap = new Map(existing.map((r) => [r.id, r]));
        for (const item of DEFAULT_WORKSPACE_INTEGRATIONS) {
          const current = existingMap.get(item.id);
          if (!current && additiveIds.has(item.id)) {
            await tx
              .insert(workspaceIntegrationsCatalog)
              .values({
                id: item.id,
                name: item.name,
                category: item.category,
                authType: item.authType,
                googleService: item.googleService,
                description: item.description,
                logoUrl: item.logoUrl,
                brandColor: item.brandColor,
                apiKeyLabel: item.apiKeyLabel,
                apiKeyPlaceholder: item.apiKeyPlaceholder,
                docsUrl: item.docsUrl ?? '',
                termsUrl: item.termsUrl ?? '',
                pricingUrl: item.pricingUrl ?? '',
                providerRulesUrl: item.providerRulesUrl ?? '',
                credentialsUrl: item.credentialsUrl ?? '',
                createdByLabel: item.createdByLabel ?? '',
                createdByUrl: item.createdByUrl ?? '',
                limitationsText: item.limitationsText ?? '',
                usesCredits: Boolean(item.usesCredits),
                supportsEnvironment: Boolean(item.supportsEnvironment),
                isRecommended: item.isRecommended,
                isFeatured: item.isFeatured,
                isActive: item.isActive,
                sortOrder: item.sortOrder,
                updatedBy: 'system',
              })
              .onConflictDoNothing({ target: workspaceIntegrationsCatalog.id });
          } else if (current) {
            // Only populate empty metadata columns; never overwrite admin edits
            const patch: Partial<typeof workspaceIntegrationsCatalog.$inferInsert> = {};
            if (!current.docsUrl && item.docsUrl) patch.docsUrl = item.docsUrl;
            if (!current.termsUrl && item.termsUrl) patch.termsUrl = item.termsUrl;
            if (!current.pricingUrl && item.pricingUrl) patch.pricingUrl = item.pricingUrl;
            if (!current.providerRulesUrl && item.providerRulesUrl) patch.providerRulesUrl = item.providerRulesUrl;
            if (!current.credentialsUrl && item.credentialsUrl) patch.credentialsUrl = item.credentialsUrl;
            if (!current.createdByLabel && item.createdByLabel) patch.createdByLabel = item.createdByLabel;
            if (!current.createdByUrl && item.createdByUrl) patch.createdByUrl = item.createdByUrl;
            if (!current.limitationsText && item.limitationsText) patch.limitationsText = item.limitationsText;
            if (!current.usesCredits && item.usesCredits) patch.usesCredits = true;
            if (!current.supportsEnvironment && item.supportsEnvironment) patch.supportsEnvironment = true;
            if (Object.keys(patch).length > 0) {
              await tx
                .update(workspaceIntegrationsCatalog)
                .set(patch)
                .where(eq(workspaceIntegrationsCatalog.id, item.id));
            }
          }
        }
      }
    });
    integrationsCatalogSeeded = true;
  } catch (err) {
    console.warn('[Workspace Integrations Seed Warning]', err);
  }
}

export async function getAdminWorkspaceIntegrationsCatalog(
  actorUid: string,
  actorRole: string
): Promise<WorkspaceIntegrationCatalogItemDTO[]> {
  await ensureWorkspaceIntegrationsSeeded();
  return withRlsContext(actorUid, actorRole, async (tx) => {
    const rows = await tx
      .select()
      .from(workspaceIntegrationsCatalog)
      .orderBy(asc(workspaceIntegrationsCatalog.sortOrder), asc(workspaceIntegrationsCatalog.name));
    return rows.map(mapCatalogRowToDto);
  });
}

export async function saveAdminWorkspaceIntegration(params: {
  actorUid: string;
  actorRole: string;
  id?: string;
  name: string;
  category?: string;
  authType?: WorkspaceIntegrationAuthType;
  googleService?: GoogleWorkspaceServiceType | null;
  description?: string;
  logoUrl?: string;
  brandColor?: string;
  apiKeyLabel?: string;
  apiKeyPlaceholder?: string;
  docsUrl?: string;
  termsUrl?: string;
  pricingUrl?: string;
  providerRulesUrl?: string;
  credentialsUrl?: string;
  createdByLabel?: string;
  createdByUrl?: string;
  limitationsText?: string;
  usesCredits?: boolean;
  supportsEnvironment?: boolean;
  isRecommended?: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<WorkspaceIntegrationCatalogItemDTO> {
  await ensureWorkspaceIntegrationsSeeded();

  const name = params.name.trim().slice(0, 80);
  if (name.length < 2) {
    throw new Error('Integration name must be at least 2 characters.');
  }

  const rawId = (params.id ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const id =
    rawId ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) ||
    `integration_${Date.now()}`;

  const category = (params.category ?? 'Productivity').trim().slice(0, 50) || 'Productivity';
  const authType = normalizeAuthType(params.authType);
  const googleService = authType === 'google_oauth' ? normalizeGoogleService(params.googleService) : null;
  const description = (params.description ?? '').trim().slice(0, 600);
  const logoUrl = sanitizeIntegrationLogoUrl(params.logoUrl);
  const rawColor = (params.brandColor ?? '#0B57D0').trim();
  const brandColor = /^#[0-9A-Fa-f]{3,8}$/.test(rawColor) ? rawColor : '#0B57D0';
  const apiKeyLabel = (params.apiKeyLabel ?? 'API Key').trim().slice(0, 80) || 'API Key';
  const apiKeyPlaceholder =
    (params.apiKeyPlaceholder ?? 'Paste your API key...').trim().slice(0, 120) ||
    'Paste your API key...';
  const docsUrl = sanitizeSafeExternalUrl(params.docsUrl, 'Docs URL');
  const termsUrl = sanitizeSafeExternalUrl(params.termsUrl, 'Terms URL');
  const pricingUrl = sanitizeSafeExternalUrl(params.pricingUrl, 'Pricing URL');
  const providerRulesUrl = sanitizeSafeExternalUrl(params.providerRulesUrl, 'Provider Rules URL');
  const credentialsUrl = sanitizeSafeExternalUrl(params.credentialsUrl, 'Credentials URL');
  const createdByLabel = (params.createdByLabel ?? '').trim().slice(0, 80);
  const createdByUrl = sanitizeSafeExternalUrl(params.createdByUrl, 'Created By URL');
  const limitationsText = (params.limitationsText ?? '').trim().slice(0, 800);
  const usesCredits = Boolean(params.usesCredits);
  const supportsEnvironment = Boolean(params.supportsEnvironment);
  const isRecommended = Boolean(params.isRecommended);
  const isFeatured = Boolean(params.isFeatured);
  const isActive = params.isActive !== undefined ? Boolean(params.isActive) : true;
  const sortOrder =
    typeof params.sortOrder === 'number' && Number.isFinite(params.sortOrder)
      ? Math.max(0, Math.min(999, Math.round(params.sortOrder)))
      : 50;

  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    if (isFeatured) {
      await tx.update(workspaceIntegrationsCatalog).set({ isFeatured: false });
    }

    const saved = await tx
      .insert(workspaceIntegrationsCatalog)
      .values({
        id,
        name,
        category,
        authType,
        googleService,
        description,
        logoUrl,
        brandColor,
        apiKeyLabel,
        apiKeyPlaceholder,
        docsUrl,
        termsUrl,
        pricingUrl,
        providerRulesUrl,
        credentialsUrl,
        createdByLabel,
        createdByUrl,
        limitationsText,
        usesCredits,
        supportsEnvironment,
        isRecommended,
        isFeatured,
        isActive,
        sortOrder,
        updatedBy: params.actorUid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workspaceIntegrationsCatalog.id,
        set: {
          name,
          category,
          authType,
          googleService,
          description,
          logoUrl,
          brandColor,
          apiKeyLabel,
          apiKeyPlaceholder,
          docsUrl,
          termsUrl,
          pricingUrl,
          providerRulesUrl,
          credentialsUrl,
          createdByLabel,
          createdByUrl,
          limitationsText,
          usesCredits,
          supportsEnvironment,
          isRecommended,
          isFeatured,
          isActive,
          sortOrder,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapCatalogRowToDto(saved[0]);
  });
}

export async function deleteAdminWorkspaceIntegration(params: {
  actorUid: string;
  actorRole: string;
  id: string;
}): Promise<boolean> {
  const id = params.id.trim();
  if (!id) throw new Error('Integration ID is required.');
  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const deleted = await tx
      .delete(workspaceIntegrationsCatalog)
      .where(eq(workspaceIntegrationsCatalog.id, id))
      .returning({ id: workspaceIntegrationsCatalog.id });
    return deleted.length > 0;
  });
}

export async function restoreDefaultWorkspaceIntegrations(params: {
  actorUid: string;
  actorRole: string;
}): Promise<WorkspaceIntegrationCatalogItemDTO[]> {
  return withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    for (const item of DEFAULT_WORKSPACE_INTEGRATIONS) {
      await tx
        .insert(workspaceIntegrationsCatalog)
        .values({
          id: item.id,
          name: item.name,
          category: item.category,
          authType: item.authType,
          googleService: item.googleService,
          description: item.description,
          logoUrl: item.logoUrl,
          brandColor: item.brandColor,
          apiKeyLabel: item.apiKeyLabel,
          apiKeyPlaceholder: item.apiKeyPlaceholder,
          docsUrl: item.docsUrl ?? '',
          termsUrl: item.termsUrl ?? '',
          pricingUrl: item.pricingUrl ?? '',
          providerRulesUrl: item.providerRulesUrl ?? '',
          credentialsUrl: item.credentialsUrl ?? '',
          createdByLabel: item.createdByLabel ?? '',
          createdByUrl: item.createdByUrl ?? '',
          limitationsText: item.limitationsText ?? '',
          usesCredits: Boolean(item.usesCredits),
          supportsEnvironment: Boolean(item.supportsEnvironment),
          isRecommended: item.isRecommended,
          isFeatured: item.isFeatured,
          isActive: item.isActive,
          sortOrder: item.sortOrder,
          updatedBy: params.actorUid,
          updatedAt: new Date(),
        })
        .onConflictDoNothing({ target: workspaceIntegrationsCatalog.id });
    }
    const rows = await tx
      .select()
      .from(workspaceIntegrationsCatalog)
      .orderBy(asc(workspaceIntegrationsCatalog.sortOrder), asc(workspaceIntegrationsCatalog.name));
    return rows.map(mapCatalogRowToDto);
  });
}

export async function getUserWorkspaceIntegrations(ownerUid: string): Promise<{
  catalog: WorkspaceIntegrationCatalogItemDTO[];
  connections: UserIntegrationConnectionDTO[];
}> {
  await ensureWorkspaceIntegrationsSeeded();
  return withRlsContext(ownerUid, 'system_auth', async (tx) => {
    const [catalogRows, connectionRows] = await Promise.all([
      tx
        .select()
        .from(workspaceIntegrationsCatalog)
        .where(eq(workspaceIntegrationsCatalog.isActive, true))
        .orderBy(asc(workspaceIntegrationsCatalog.sortOrder), asc(workspaceIntegrationsCatalog.name)),
      tx
        .select()
        .from(userIntegrationConnections)
        .where(eq(userIntegrationConnections.ownerUid, ownerUid)),
    ]);

    return {
      catalog:
        catalogRows.length > 0
          ? catalogRows.map(mapCatalogRowToDto)
          : DEFAULT_WORKSPACE_INTEGRATIONS.filter((i) => i.isActive),
      connections: connectionRows.map(mapConnectionRowToDto),
    };
  });
}

export async function connectUserIntegration(params: {
  ownerUid: string;
  ownerEmail?: string;
  integrationId?: string;
  isCustom?: boolean;
  customName?: string;
  customCategory?: string;
  customDescription?: string;
  customLogoUrl?: string;
  customEndpointUrl?: string;
  accountLabel?: string;
  apiKey?: string;
  environment?: ConnectorEnvironment;
  publicClientId?: string;
  accessScope?: ConnectorAccessScope;
  approvalMode?: ConnectorApprovalMode;
  linkedProjectIds?: string[];
}): Promise<UserIntegrationConnectionDTO> {
  await ensureWorkspaceIntegrationsSeeded();
  const ownerUid = params.ownerUid.trim();
  if (!ownerUid) throw new Error('Authenticated user is required.');

  const isCustom =
    Boolean(params.isCustom) || (params.integrationId ?? '').startsWith('custom-');
  const environment = normalizeEnvironment(params.environment);
  const publicClientId = (params.publicClientId ?? '').trim().slice(0, 200) || null;
  const accessScope = normalizeAccessScope(params.accessScope);
  const approvalMode = normalizeApprovalMode(params.approvalMode);
  const linkedProjectIdsJson = normalizeProjectIds(params.linkedProjectIds);

  return withRlsContext(ownerUid, 'system_auth', async (tx) => {
    if (isCustom) {
      const customName = (params.customName ?? '').trim().slice(0, 80);
      if (customName.length < 2) {
        throw new Error('Custom integration name must be at least 2 characters.');
      }
      const customCategory = (params.customCategory ?? 'Custom').trim().slice(0, 48) || 'Custom';
      const customDescription = (params.customDescription ?? '').trim().slice(0, 400);
      const customLogoUrl = sanitizeIntegrationLogoUrl(params.customLogoUrl);
      const customEndpointUrl = validateExternalEndpointUrl(params.customEndpointUrl);
      const apiKeyRaw = (params.apiKey ?? '').trim();
      if (!customEndpointUrl && !apiKeyRaw) {
        throw new Error('Provide an endpoint URL or API key for your custom integration.');
      }

      const integrationId =
        params.integrationId && params.integrationId.startsWith('custom-')
          ? params.integrationId.trim().slice(0, 80)
          : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const connectionId = `${ownerUid}__${integrationId}`;

      const secretEncrypted = apiKeyRaw ? encryptSecret(apiKeyRaw) : null;
      const maskedSecret = apiKeyRaw ? maskApiKey(apiKeyRaw) : 'Endpoint Connected';
      const accountLabel =
        (params.accountLabel ?? '').trim().slice(0, 120) || customEndpointUrl || customName;

      const saved = await tx
        .insert(userIntegrationConnections)
        .values({
          id: connectionId,
          ownerUid,
          integrationId,
          customName,
          customCategory,
          customDescription,
          customLogoUrl,
          customEndpointUrl,
          authType: customEndpointUrl && !apiKeyRaw ? 'webhook' : 'api_key',
          status: 'connected',
          accountLabel,
          secretEncrypted,
          maskedSecret,
          environment,
          publicClientId,
          accessScope,
          approvalMode,
          linkedProjectIdsJson,
          connectedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userIntegrationConnections.id,
          set: {
            customName,
            customCategory,
            customDescription,
            customLogoUrl,
            customEndpointUrl,
            authType: customEndpointUrl && !apiKeyRaw ? 'webhook' : 'api_key',
            status: 'connected',
            accountLabel,
            environment,
            publicClientId,
            accessScope,
            approvalMode,
            linkedProjectIdsJson,
            ...(secretEncrypted ? { secretEncrypted, maskedSecret } : {}),
            updatedAt: new Date(),
          },
        })
        .returning();

      return mapConnectionRowToDto(saved[0]);
    }

    const integrationId = (params.integrationId ?? '').trim();
    if (!integrationId) {
      throw new Error('Integration ID is required.');
    }

    const catalogRows = await tx
      .select()
      .from(workspaceIntegrationsCatalog)
      .where(eq(workspaceIntegrationsCatalog.id, integrationId))
      .limit(1);
    const catalogItem = catalogRows[0];
    if (!catalogItem || !catalogItem.isActive) {
      throw new Error('Selected integration was not found or is disabled.');
    }

    const authType = normalizeAuthType(catalogItem.authType);
    const connectionId = `${ownerUid}__${integrationId}`;

    if (authType === 'google_oauth') {
      // Security: Never persist Google OAuth access tokens to PostgreSQL or storage.
      // Only store non-secret connection status & connected Google email label.
      const accountLabel =
        (params.accountLabel ?? params.ownerEmail ?? '').trim().slice(0, 140) ||
        'Google Account';
      const saved = await tx
        .insert(userIntegrationConnections)
        .values({
          id: connectionId,
          ownerUid,
          integrationId,
          authType: 'google_oauth',
          status: 'connected',
          accountLabel,
          secretEncrypted: null,
          maskedSecret: 'Google OAuth Verified',
          environment: 'live',
          publicClientId: null,
          accessScope,
          approvalMode,
          linkedProjectIdsJson,
          connectedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userIntegrationConnections.id,
          set: {
            authType: 'google_oauth',
            status: 'connected',
            accountLabel,
            secretEncrypted: null,
            maskedSecret: 'Google OAuth Verified',
            accessScope,
            approvalMode,
            linkedProjectIdsJson,
            updatedAt: new Date(),
          },
        })
        .returning();

      return mapConnectionRowToDto(saved[0]);
    }

    const rawSecret = (params.apiKey ?? '').trim();
    if (rawSecret.length < 4) {
      throw new Error(`Please provide a valid ${catalogItem.apiKeyLabel || 'API key'}.`);
    }

    const secretEncrypted = encryptSecret(rawSecret);
    const maskedSecret = maskApiKey(rawSecret);
    const accountLabel =
      (params.accountLabel ?? '').trim().slice(0, 140) || `${catalogItem.name} Key`;

    const saved = await tx
      .insert(userIntegrationConnections)
      .values({
        id: connectionId,
        ownerUid,
        integrationId,
        authType,
        status: 'connected',
        accountLabel,
        secretEncrypted,
        maskedSecret,
        environment,
        publicClientId,
        accessScope,
        approvalMode,
        linkedProjectIdsJson,
        connectedAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userIntegrationConnections.id,
        set: {
          authType,
          status: 'connected',
          accountLabel,
          secretEncrypted,
          maskedSecret,
          environment,
          publicClientId,
          accessScope,
          approvalMode,
          linkedProjectIdsJson,
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapConnectionRowToDto(saved[0]);
  });
}

export async function updateUserIntegrationConnection(params: {
  ownerUid: string;
  integrationId: string;
  accountLabel?: string;
  environment?: ConnectorEnvironment;
  publicClientId?: string;
  accessScope?: ConnectorAccessScope;
  approvalMode?: ConnectorApprovalMode;
  linkedProjectIds?: string[];
  apiKey?: string;
}): Promise<UserIntegrationConnectionDTO | null> {
  const ownerUid = params.ownerUid.trim();
  const integrationId = params.integrationId.trim();
  if (!ownerUid || !integrationId) {
    throw new Error('Integration ID is required.');
  }
  const connectionId = integrationId.includes('__')
    ? integrationId
    : `${ownerUid}__${integrationId}`;

  return withRlsContext(ownerUid, 'system_auth', async (tx) => {
    const patch: Partial<typeof userIntegrationConnections.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof params.accountLabel === 'string') {
      const cleaned = params.accountLabel.trim().slice(0, 140);
      if (cleaned) patch.accountLabel = cleaned;
    }
    if (params.environment !== undefined) {
      patch.environment = normalizeEnvironment(params.environment);
    }
    if (typeof params.publicClientId === 'string') {
      patch.publicClientId = params.publicClientId.trim().slice(0, 200) || null;
    }
    if (params.accessScope !== undefined) {
      patch.accessScope = normalizeAccessScope(params.accessScope);
    }
    if (params.approvalMode !== undefined) {
      patch.approvalMode = normalizeApprovalMode(params.approvalMode);
    }
    if (params.linkedProjectIds !== undefined) {
      patch.linkedProjectIdsJson = normalizeProjectIds(params.linkedProjectIds);
    }
    if (typeof params.apiKey === 'string' && params.apiKey.trim().length > 0) {
      const rawSecret = params.apiKey.trim();
      if (rawSecret.length < 4) {
        throw new Error('Please provide a valid API key.');
      }
      patch.secretEncrypted = encryptSecret(rawSecret);
      patch.maskedSecret = maskApiKey(rawSecret);
      patch.status = 'connected';
    }

    const updated = await tx
      .update(userIntegrationConnections)
      .set(patch)
      .where(
        and(
          eq(userIntegrationConnections.id, connectionId),
          eq(userIntegrationConnections.ownerUid, ownerUid)
        )
      )
      .returning();

    return updated[0] ? mapConnectionRowToDto(updated[0]) : null;
  });
}

export async function disconnectUserIntegration(params: {
  ownerUid: string;
  integrationId: string;
}): Promise<void> {
  const ownerUid = params.ownerUid.trim();
  const integrationId = params.integrationId.trim();
  if (!ownerUid || !integrationId) {
    throw new Error('Integration ID is required.');
  }
  const connectionId = `${ownerUid}__${integrationId}`;

  await withRlsContext(ownerUid, 'system_auth', async (tx) => {
    await tx
      .update(userIntegrationConnections)
      .set({
        status: 'disconnected',
        secretEncrypted: null,
        maskedSecret: '',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(userIntegrationConnections.id, connectionId),
          eq(userIntegrationConnections.ownerUid, ownerUid)
        )
      );
  });
}

export async function deleteUserIntegrationConnection(params: {
  ownerUid: string;
  integrationId: string;
}): Promise<boolean> {
  const ownerUid = params.ownerUid.trim();
  const integrationId = params.integrationId.trim();
  if (!ownerUid || !integrationId) {
    throw new Error('Integration ID is required.');
  }
  const connectionId = integrationId.includes('__')
    ? integrationId
    : `${ownerUid}__${integrationId}`;

  return withRlsContext(ownerUid, 'system_auth', async (tx) => {
    const deleted = await tx
      .delete(userIntegrationConnections)
      .where(
        and(
          eq(userIntegrationConnections.id, connectionId),
          eq(userIntegrationConnections.ownerUid, ownerUid)
        )
      )
      .returning({ id: userIntegrationConnections.id });
    return deleted.length > 0;
  });
}

export async function deleteUserCustomIntegration(params: {
  ownerUid: string;
  integrationId: string;
}): Promise<boolean> {
  return deleteUserIntegrationConnection(params);
}
