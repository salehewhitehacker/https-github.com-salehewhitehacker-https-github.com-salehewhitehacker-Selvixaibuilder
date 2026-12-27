import {
  getPublicAuthBearerHeader,
  setPublicSessionToken,
} from './sessionTokenStore.ts';
import type {
  AnalyticsDateRange,
  AnalyticsOverviewDTO,
  CollaboratorRole,
  DeploymentEnvironment,
  DeploymentFramework,
  DeploymentInfrastructureStatusDTO,
  DeploymentRunDTO,
  GeneratedFile,
  LinkAccessPermission,
  PaymentTransactionDTO,
  Project,
  ProjectBuildConfigDTO,
  ProjectInvitationDTO,
  ProjectValidationSummary,
  ProjectVisibility,
  PublicPaymentMethodsDTO,
  CustomDomainVerificationDTO,
  ProductionUrlVerificationDTO,
  PublishedDeploymentDTO,
  ReferralSettingsDTO,
  ReferralSummaryDTO,
  SlugAvailabilityDTO,
  UserIntegrationConnectionDTO,
  WatermarkEntitlementDTO,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../shared/types/models.ts';

export interface DeploymentWorkspacePayload {
  infrastructure: DeploymentInfrastructureStatusDTO;
  config: ProjectBuildConfigDTO;
  deployment: PublishedDeploymentDTO | null;
  history: DeploymentRunDTO[];
  validationPreview: ProjectValidationSummary | null;
  blueprints: {
    dockerfile: string;
    dockerRunCommand: string;
    nginxConfig: string;
  };
}

export interface DeploymentExecutionResult {
  ok: boolean;
  requiresVpsSetup?: boolean;
  message: string;
  run: DeploymentRunDTO;
  deployment: PublishedDeploymentDTO | null;
}

async function buildAuthFetchHeaders(json = false): Promise<Record<string, string>> {
  const authHeaders = await getPublicAuthBearerHeader();
  return json ? { 'Content-Type': 'application/json', ...authHeaders } : authHeaders;
}

export async function fetchWorkspaceAnalytics(params: {
  ownerUid: string;
  projectId?: string;
  range: AnalyticsDateRange;
  from?: string;
  to?: string;
}): Promise<AnalyticsOverviewDTO> {
  const qs = new URLSearchParams({
    ownerUid: params.ownerUid,
    projectId: params.projectId || 'all',
    range: params.range,
  });
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);

  const res = await fetch(`/api/analytics/overview?${qs.toString()}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load workspace analytics.');
  return data.overview;
}

export async function fetchDeploymentInfrastructure(): Promise<DeploymentInfrastructureStatusDTO> {
  const res = await fetch('/api/deployments/infrastructure', {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to inspect Selvix hosting status.');
  return data.infrastructure;
}

export async function inspectDeploymentWorkspace(payload: {
  projectId: string;
  ownerUid: string;
  name?: string;
  slug?: string;
  files?: Array<{ path: string; content: string }>;
}): Promise<DeploymentWorkspacePayload> {
  const res = await fetch(
    `/api/deployments/workspace/${encodeURIComponent(payload.projectId)}/inspect`,
    {
      method: 'POST',
      credentials: 'include',
      headers: await buildAuthFetchHeaders(true),
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load deployment dashboard.');
  return data as DeploymentWorkspacePayload;
}

export async function updateDeploymentBuildConfig(payload: {
  projectId: string;
  ownerUid: string;
  slug?: string;
  framework?: DeploymentFramework;
  buildCommand?: string;
  installCommand?: string;
  outputDirectory?: string;
  rootDirectory?: string;
  nodeVersion?: string;
  customDomain?: string | null;
  autoSslEnabled?: boolean;
  environmentMode?: DeploymentEnvironment;
  envVarKeys?: Array<{ key: string; isSecret: boolean }>;
}): Promise<ProjectBuildConfigDTO> {
  const { projectId, ...rest } = payload;
  const res = await fetch(`/api/deployments/config/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(rest),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update deployment configuration.');
  return data.config;
}

export async function deployProjectNative(payload: {
  projectId: string;
  ownerUid: string;
  slug?: string;
  title: string;
  customDomain?: string | null;
  environment?: DeploymentEnvironment;
  triggerType?: 'manual' | 'redeploy';
  files?: Array<{ path: string; content: string }>;
}): Promise<DeploymentExecutionResult> {
  const res = await fetch('/api/deployments/publish', {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to run deployment workflow.');
  return data as DeploymentExecutionResult;
}

export async function redeployProjectNative(payload: {
  projectId: string;
  ownerUid: string;
  slug?: string;
  title: string;
  environment?: DeploymentEnvironment;
  files?: Array<{ path: string; content: string }>;
}): Promise<DeploymentExecutionResult> {
  const res = await fetch('/api/deployments/redeploy', {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to redeploy project.');
  return data as DeploymentExecutionResult;
}

export async function rollbackProjectNative(payload: {
  projectId: string;
  ownerUid: string;
  runId: string;
}): Promise<{ run: DeploymentRunDTO; deployment: PublishedDeploymentDTO }> {
  const res = await fetch('/api/deployments/rollback', {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to roll back deployment.');
  return data;
}

export async function deleteProjectDeploymentNative(params: {
  projectId: string;
  ownerUid: string;
  runId?: string;
}): Promise<{ ok: boolean; deletedRunId?: string; removedLiveSite: boolean }> {
  const qs = new URLSearchParams({ ownerUid: params.ownerUid });
  if (params.runId) qs.set('runId', params.runId);
  const res = await fetch(
    `/api/deployments/${encodeURIComponent(params.projectId)}?${qs.toString()}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: await buildAuthFetchHeaders(false),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete deployment.');
  return data;
}

export async function publishProjectLive(payload: {
  projectId: string;
  ownerUid: string;
  slug: string;
  title: string;
  customDomain?: string;
  environment?: DeploymentEnvironment;
  files: Array<{ path: string; content: string }>;
}): Promise<DeploymentExecutionResult> {
  return deployProjectNative(payload);
}

export async function fetchProjectDeployment(
  projectId: string
): Promise<PublishedDeploymentDTO | null> {
  const res = await fetch(`/api/deployments/by-project/${encodeURIComponent(projectId)}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return null;
  return data.deployment ?? null;
}

export async function fetchPublishedDeployments(
  ownerUid?: string
): Promise<PublishedDeploymentDTO[]> {
  const qs = ownerUid ? `?ownerUid=${encodeURIComponent(ownerUid)}` : '';
  const res = await fetch(`/api/deployments/list${qs}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return data.deployments ?? [];
}

export async function checkDeploymentSlugAvailability(params: {
  slug: string;
  projectId?: string;
  name?: string;
}): Promise<SlugAvailabilityDTO> {
  const qs = new URLSearchParams({ slug: params.slug });
  if (params.projectId) qs.set('projectId', params.projectId);
  if (params.name) qs.set('name', params.name);
  const res = await fetch(`/api/deployments/slug/check?${qs.toString()}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to check subdomain availability.');
  return data as SlugAvailabilityDTO;
}

export async function generateUniqueDeploymentSlug(params: {
  slug?: string;
  name?: string;
  projectId?: string;
}): Promise<SlugAvailabilityDTO> {
  const res = await fetch('/api/deployments/slug/generate', {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to generate unique subdomain.');
  return data as SlugAvailabilityDTO;
}

export async function unpublishProjectDeploymentNative(params: {
  projectId: string;
  ownerUid: string;
}): Promise<{ ok: boolean; deployment: PublishedDeploymentDTO | null }> {
  const res = await fetch(`/api/deployments/${encodeURIComponent(params.projectId)}/unpublish`, {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify({ ownerUid: params.ownerUid }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to unpublish deployment.');
  return data;
}

export async function verifyProductionDeploymentUrl(params: {
  projectId: string;
  slug: string;
  customDomain?: string | null;
}): Promise<ProductionUrlVerificationDTO> {
  const res = await fetch(`/api/deployments/${encodeURIComponent(params.projectId)}/verify-url`, {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify({ slug: params.slug, customDomain: params.customDomain || null }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to verify production URL.');
  return data.verification as ProductionUrlVerificationDTO;
}

export async function verifyCustomDomainNative(params: {
  projectId: string;
  ownerUid: string;
  customDomain: string;
}): Promise<CustomDomainVerificationDTO> {
  const res = await fetch(
    `/api/deployments/${encodeURIComponent(params.projectId)}/custom-domain/verify`,
    {
      method: 'POST',
      credentials: 'include',
      headers: await buildAuthFetchHeaders(true),
      body: JSON.stringify({
        ownerUid: params.ownerUid,
        customDomain: params.customDomain,
      }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to verify custom domain.');
  return data as CustomDomainVerificationDTO;
}

export async function removeCustomDomainNative(params: {
  projectId: string;
  ownerUid: string;
}): Promise<{ ok: boolean }> {
  const qs = new URLSearchParams({ ownerUid: params.ownerUid });
  const res = await fetch(
    `/api/deployments/${encodeURIComponent(params.projectId)}/custom-domain?${qs.toString()}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: await buildAuthFetchHeaders(false),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove custom domain.');
  return data;
}

export async function fetchPaymentMethods(countryCode?: string): Promise<PublicPaymentMethodsDTO> {
  const qs = countryCode ? `?country=${encodeURIComponent(countryCode)}` : '';
  const res = await fetch(`/api/payments/methods${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load payment methods.');
  return data.methods;
}

export async function submitPaymentCheckout(payload: {
  userUid: string;
  userEmail: string;
  customerName?: string;
  countryCode: string;
  paymentMethod: 'mobile_money' | 'card' | 'whatsapp';
  provider: string;
  mobileNetwork?: string;
  currency: 'TZS' | 'KES' | 'UGX' | 'USD' | 'EUR';
  amount: number;
  planTier: string;
  creditsAdded: number;
  phoneNumber?: string;
}): Promise<{
  ok: boolean;
  status: 'pending' | 'completed' | 'failed';
  provider?: string;
  providerStatus?: string;
  orderId?: string;
  reference: string;
  checkoutUrl?: string;
  whatsappUrl?: string;
  transaction?: PaymentTransactionDTO;
  message: string;
}> {
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    credentials: 'include',
    headers: await buildAuthFetchHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Checkout failed.');
  return data;
}

export async function checkPalmPesaPaymentStatus(
  orderId: string,
  userUid?: string
): Promise<{
  ok: boolean;
  status: 'pending' | 'completed' | 'failed';
  providerStatus: string;
  isFinal: boolean;
  fulfilled: boolean;
  fulfilledNow: boolean;
  orderId: string;
  reference: string;
  failureReason?: string | null;
  transaction?: PaymentTransactionDTO;
  error?: string;
}> {
  const qs = userUid ? `?userUid=${encodeURIComponent(userUid)}` : '';
  const res = await fetch(`/api/payments/palmpesa/status/${encodeURIComponent(orderId)}${qs}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.providerStatus) {
    throw new Error(data.error || 'Failed to check Selcom Pay payment status.');
  }
  return data;
}

export async function fetchReferralOfferInfo(): Promise<ReferralSettingsDTO> {
  const res = await fetch('/api/referrals/offer-info');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load referral offer info.');
  return data.settings;
}

function getOrCreateClientDeviceFp(): string {
  const key = 'svx_dev_fp';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(18);
    window.crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(key, token);
    return token;
  } catch {
    return '';
  }
}

export async function fetchReferralSummary(uid: string): Promise<ReferralSummaryDTO> {
  const baseHeaders = await buildAuthFetchHeaders(false);
  const deviceFp = getOrCreateClientDeviceFp();
  const res = await fetch(`/api/referrals/me?uid=${encodeURIComponent(uid)}`, {
    credentials: 'include',
    headers: deviceFp ? { ...baseHeaders, 'X-Device-Fp': deviceFp } : baseHeaders,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load referral summary.');
  return data;
}

export async function claimReferralInviteCode(params: {
  code: string;
  uid: string;
  email: string;
}): Promise<{ ok: boolean; status: string; message: string }> {
  const baseHeaders = await buildAuthFetchHeaders(true);
  const deviceFp = getOrCreateClientDeviceFp();
  const res = await fetch('/api/referrals/claim', {
    method: 'POST',
    credentials: 'include',
    headers: deviceFp ? { ...baseHeaders, 'X-Device-Fp': deviceFp } : baseHeaders,
    body: JSON.stringify(
      deviceFp ? { ...params, deviceFingerprint: deviceFp } : params
    ),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to claim referral invite.');
  return data;
}

export async function fetchWatermarkEntitlements(
  uid: string,
  projectId?: string
): Promise<WatermarkEntitlementDTO> {
  const qs = new URLSearchParams({ uid: uid || '' });
  if (projectId) qs.set('projectId', projectId);
  const res = await fetch(`/api/auth/entitlements?${qs.toString()}`, {
    credentials: 'include',
    headers: await buildAuthFetchHeaders(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.entitlements) {
    throw new Error(data.error || 'Failed to verify watermark entitlements.');
  }
  return data.entitlements;
}

export async function fetchOwnedProjectsApi(): Promise<Project[]> {
  const authHeaders = await getPublicAuthBearerHeader();
  const res = await fetch('/api/auth/projects', {
    method: 'GET',
    credentials: 'include',
    headers: authHeaders,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load saved projects.');
  }
  return Array.isArray(data.projects) ? (data.projects as Project[]) : [];
}

function serializeProjectForSync(p: Project, maxVersions: number) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    templateId: p.templateId,
    previewImage: p.previewImage,
    subdomainSlug: p.subdomainSlug,
    publishedAt: p.publishedAt,
    visibility: p.visibility,
    linkAccess: p.linkAccess,
    filesCount: Object.keys(p.files ?? {}).length,
    files: p.files,
    messages: (p.messages ?? []).slice(-140).map((m) => ({
      ...m,
      attachments: m.attachments?.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        ...(a.assetUrl ? { assetUrl: a.assetUrl } : {}),
        ...(a.previewUrl && (!a.previewUrl.startsWith('data:') || a.previewUrl.length <= 24_000)
          ? { previewUrl: a.previewUrl }
          : {}),
        scanStatus: a.scanStatus,
        ...(a.securityNote ? { securityNote: a.securityNote } : {}),
      })),
    })),
    versions: maxVersions > 0 ? (p.versions ?? []).slice(0, maxVersions) : undefined,
    lastPrompt: p.lastPrompt,
    starred: p.starred,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function syncUserProjectsToServer(params: {
  ownerUid: string;
  ownerEmail?: string;
  projects: Project[];
  keepalive?: boolean;
}): Promise<void> {
  if (!params.ownerUid || params.projects.length === 0) return;
  const authHeaders = await getPublicAuthBearerHeader();

  // Keep full messages & active files for every project; only attach version snapshots to the 4 newest
  const sorted = [...params.projects]
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .slice(0, 40);

  const sendBatch = async (payloadProjects: Array<ReturnType<typeof serializeProjectForSync>>) => {
    const res = await fetch('/api/auth/projects/sync', {
      method: 'POST',
      credentials: 'include',
      keepalive: Boolean(params.keepalive),
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        ownerUid: params.ownerUid,
        ownerEmail: params.ownerEmail,
        projects: payloadProjects,
      }),
    });
    if (!res.ok) {
      const err = new Error(`Project sync failed (${res.status}).`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
  };

  try {
    await sendBatch(
      sorted.map((p, idx) => serializeProjectForSync(p, idx < 4 ? 6 : 0))
    );
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 413 && sorted.length > 0 && !params.keepalive) {
      // Batch exceeded payload limit — sync each project individually so nothing is dropped
      for (const p of sorted) {
        try {
          await sendBatch([serializeProjectForSync(p, 2)]);
        } catch (singleErr) {
          const singleStatus = (singleErr as { status?: number })?.status;
          if (singleStatus === 413) {
            await sendBatch([serializeProjectForSync(p, 0)]);
          } else {
            throw singleErr;
          }
        }
      }
      return;
    }
    throw err;
  }
}

export async function deleteUserProjectApi(projectId: string): Promise<void> {
  if (!projectId) return;
  const authHeaders = await getPublicAuthBearerHeader();
  await fetch(`/api/auth/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders,
  });
}

export interface VerifiedPublicUserDTO {
  uid: string;
  email: string;
  fullName: string;
  workspaceName: string;
  region: string;
  planTier: string;
  monthlyCreditsLimit: number;
  topUpCredits: number;
  creditsBalance?: number;
  templatesEnabled?: boolean;
  role: string;
  avatarUrl?: string | null;
  authProviders?: string[];
  hasPassword?: boolean;
  emailVerified?: boolean;
  githubUsername?: string | null;
  status?: string;
  createdAt?: string;
}

export async function verifyFirebaseUserSession(
  idToken: string,
  fullName?: string
): Promise<VerifiedPublicUserDTO> {
  const res = await fetch('/api/auth/firebase-verify', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(fullName ? { fullName } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to verify user sign-in session.');
  }
  if (typeof data.token === 'string' && data.token.trim()) {
    setPublicSessionToken(data.token);
  }
  return data.user as VerifiedPublicUserDTO;
}

export async function verifyGoogleOAuthUserSession(
  accessToken: string,
  fullName?: string
): Promise<VerifiedPublicUserDTO> {
  const res = await fetch('/api/auth/google-verify', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(fullName ? { fullName } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to verify Google sign-in session.');
  }
  if (typeof data.token === 'string' && data.token.trim()) {
    setPublicSessionToken(data.token);
  }
  return data.user as VerifiedPublicUserDTO;
}

export async function verifySupabaseOAuthSession(
  accessToken: string
): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/supabase-verify', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ accessToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Failed to verify GitHub sign-in session.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export async function fetchUserProfileApi(): Promise<{
  user: VerifiedPublicUserDTO;
  projectsCount: number;
}> {
  const headers = await getPublicAuthBearerHeader();
  const res = await fetch('/api/auth/profile', {
    method: 'GET',
    credentials: 'include',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to load account details.');
  }
  return {
    user: data.user as VerifiedPublicUserDTO,
    projectsCount: Number(data.projectsCount ?? 0),
  };
}

export async function updateUserProfileApi(payload: {
  fullName?: string;
  workspaceName?: string;
  region?: string;
  avatarUrl?: string | null;
}): Promise<VerifiedPublicUserDTO> {
  const authHeaders = await getPublicAuthBearerHeader();
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...authHeaders,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to save account changes.');
  }
  return data.user as VerifiedPublicUserDTO;
}

export async function changeUserPasswordApi(payload: {
  currentPassword?: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ message: string; user: VerifiedPublicUserDTO }> {
  const authHeaders = await getPublicAuthBearerHeader();
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...authHeaders,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to change password.');
  }
  return {
    message: data.message || 'Password updated successfully.',
    user: data.user as VerifiedPublicUserDTO,
  };
}

async function getRequiredFirebaseBearerHeader(): Promise<Record<string, string>> {
  const headers = await getPublicAuthBearerHeader();
  if (!headers.Authorization) {
    throw new Error('Please sign in first to manage workspace integrations.');
  }
  return headers;
}

export interface GoogleOAuthConfigResponse {
  mode: 'server_oauth' | 'gis_client' | 'firebase_popup' | 'unconfigured';
  url?: string;
  clientId?: string;
  redirectUri: string;
  origin: string;
}

export async function getGoogleOAuthConfig(
  target: 'public' | 'admin' = 'public'
): Promise<GoogleOAuthConfigResponse> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const qs = new URLSearchParams({ target });
  if (origin) qs.set('origin', origin);
  const res = await fetch(`/api/auth/google/url?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.mode) {
    throw new Error(data.error || 'Failed to prepare Google Sign-In connection.');
  }
  return data as GoogleOAuthConfigResponse;
}

export async function getGitHubOAuthUrl(): Promise<{ url: string; redirectUri: string }> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const qs = origin ? `?origin=${encodeURIComponent(origin)}` : '';
  const res = await fetch(`/api/auth/github/url${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Failed to start GitHub sign-in.');
  }
  return { url: data.url, redirectUri: data.redirectUri };
}

export interface SignupVerificationInfo {
  required: boolean;
  emailSent: boolean;
  whatsappSent: boolean;
  maskedEmail: string;
  maskedPhone: string | null;
  expiresInMinutes: number;
  resendCooldownSeconds: number;
}

export async function registerWithEmailPassword(payload: {
  email: string;
  fullName: string;
  password: string;
  whatsappPhone?: string;
}): Promise<{
  user: VerifiedPublicUserDTO;
  token: string;
  emailSent: boolean;
  emailConfigured: boolean;
  verification?: SignupVerificationInfo;
}> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Failed to create account.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
    emailSent: Boolean(data.emailSent),
    emailConfigured: Boolean(data.emailConfigured),
    verification: data.verification as SignupVerificationInfo | undefined,
  };
}

export async function verifySignupOtp(payload: {
  email: string;
  otpCode: string;
}): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/register/verify-otp', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Code ya OTP si sahihi au imeisha muda wake.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export async function resendSignupOtp(email: string): Promise<{
  ok: boolean;
  emailSent: boolean;
  whatsappSent: boolean;
  maskedEmail?: string;
  maskedPhone?: string | null;
  resendCooldownSeconds: number;
  message: string;
}> {
  const res = await fetch('/api/auth/register/resend-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Imeshindikana kutuma tena OTP.');
  }
  return data;
}

export async function loginWithEmailPassword(payload: {
  email: string;
  password: string;
}): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && data.code === 'USE_FIREBASE_FALLBACK') {
    const err = new Error('USE_FIREBASE_FALLBACK');
    (err as Error & { code?: string }).code = 'USE_FIREBASE_FALLBACK';
    throw err;
  }
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Incorrect email or password.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export async function requestPasswordResetOtp(email: string): Promise<{
  ok: boolean;
  emailSent: boolean;
  emailConfigured: boolean;
  expiresInMinutes: number;
  message: string;
}> {
  const res = await fetch('/api/auth/forgot-password/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to send OTP code.');
  }
  return data;
}

export async function verifyPasswordResetOtp(payload: {
  email: string;
  otpCode: string;
  newPassword: string;
}): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/forgot-password/verify-otp', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Invalid or expired OTP code.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export interface WhatsAppOtpRequestResult {
  ok: boolean;
  maskedPhone: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  message: string;
}

export async function requestWhatsAppRegisterOtp(payload: {
  phone: string;
  fullName?: string;
  email?: string;
}): Promise<WhatsAppOtpRequestResult> {
  const res = await fetch('/api/auth/whatsapp/register/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Imeshindikana kutuma OTP ya WhatsApp.');
  }
  return data;
}

export async function verifyWhatsAppRegisterOtp(payload: {
  phone: string;
  otp: string;
}): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/whatsapp/register/verify-otp', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Code ya OTP si sahihi au imeisha muda wake.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export async function requestWhatsAppLoginOtp(phone: string): Promise<WhatsAppOtpRequestResult> {
  const res = await fetch('/api/auth/whatsapp/login/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Imeshindikana kutuma OTP ya WhatsApp.');
  }
  return data;
}

export async function verifyWhatsAppLoginOtp(payload: {
  phone: string;
  otp: string;
}): Promise<{ user: VerifiedPublicUserDTO; token: string }> {
  const res = await fetch('/api/auth/whatsapp/login/verify-otp', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Code ya OTP si sahihi au imeisha muda wake.');
  }
  setPublicSessionToken(data.token);
  return {
    user: data.user as VerifiedPublicUserDTO,
    token: data.token as string,
  };
}

export async function fetchPublicAuthSession(): Promise<{
  user: VerifiedPublicUserDTO;
  token: string;
} | null> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (data.token && data.user) {
      setPublicSessionToken(data.token);
      return { user: data.user as VerifiedPublicUserDTO, token: data.token as string };
    }
    return null;
  } catch {
    return null;
  }
}

export async function logoutPublicServerSession(): Promise<void> {
  setPublicSessionToken(null);
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

// --- Verified Project Collaborator Invitations & Shared Projects ---

export async function createProjectInvitationApi(payload: {
  projectId: string;
  projectName: string;
  projectDescription?: string;
  subdomainSlug?: string;
  visibility?: ProjectVisibility;
  linkAccess?: LinkAccessPermission;
  ownerName?: string;
  ownerEmail?: string;
  files?: Record<string, GeneratedFile>;
  inviteeEmail: string;
  inviteeName?: string;
  role: CollaboratorRole;
}): Promise<{
  invitation: ProjectInvitationDTO;
  verifyUrl: string;
  emailSent: boolean;
  emailConfigured: boolean;
  emailError?: string;
}> {
  const authHeader = await getPublicAuthBearerHeader();
  if (!authHeader.Authorization) {
    throw new Error('Please sign in again to send an email invitation.');
  }
  const { projectId, ...body } = payload;
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/invitations`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.invitation) {
    throw new Error(data.error || 'Failed to send project invitation.');
  }
  return {
    invitation: data.invitation as ProjectInvitationDTO,
    verifyUrl: data.verifyUrl as string,
    emailSent: Boolean(data.emailSent),
    emailConfigured: Boolean(data.emailConfigured),
    emailError: data.emailError,
  };
}

export async function fetchProjectInvitationsApi(
  projectId: string
): Promise<ProjectInvitationDTO[]> {
  const authHeader = await getPublicAuthBearerHeader();
  if (!authHeader.Authorization) return [];
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/invitations`, {
    credentials: 'include',
    headers: authHeader,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return (data.invitations ?? []) as ProjectInvitationDTO[];
}

export async function updateProjectInvitationRoleApi(
  projectId: string,
  inviteId: string,
  role: CollaboratorRole
): Promise<ProjectInvitationDTO> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(inviteId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
      },
      body: JSON.stringify({ role }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.invitation) {
    throw new Error(data.error || 'Failed to update permission.');
  }
  return data.invitation as ProjectInvitationDTO;
}

export async function revokeProjectInvitationApi(
  projectId: string,
  inviteId: string
): Promise<void> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/invitations/${encodeURIComponent(inviteId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeader,
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to remove invitation.');
  }
}

export interface ProjectInvitationPreviewDTO {
  id: string;
  projectId: string;
  projectName: string;
  ownerName: string;
  inviteeEmailMasked: string;
  role: CollaboratorRole;
  status: 'pending' | 'verified' | 'revoked';
  expired: boolean;
  expiresAt: string;
  verifiedAt?: string | null;
}

export async function previewProjectInvitationApi(
  token: string
): Promise<ProjectInvitationPreviewDTO> {
  const res = await fetch(`/api/projects/invitations/preview?token=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.invitation) {
    throw new Error(data.error || 'Invitation link is unavailable or expired.');
  }
  return data.invitation as ProjectInvitationPreviewDTO;
}

export async function verifyProjectInvitationApi(token: string): Promise<{
  ok: boolean;
  role: CollaboratorRole;
  invitation: ProjectInvitationDTO;
  project: Project | null;
}> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch('/api/projects/invitations/verify', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify({ token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Failed to verify invitation.');
    (err as Error & { requiresAuth?: boolean }).requiresAuth = Boolean(data.requiresAuth);
    throw err;
  }
  return data;
}

export async function fetchSharedProjectsApi(): Promise<Project[]> {
  const authHeader = await getPublicAuthBearerHeader();
  if (!authHeader.Authorization) return [];
  const res = await fetch('/api/projects/shared', {
    credentials: 'include',
    headers: authHeader,
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return (data.projects ?? []) as Project[];
}

export async function saveSharedProjectFilesApi(
  projectId: string,
  files: Record<string, GeneratedFile>
): Promise<void> {
  const authHeader = await getPublicAuthBearerHeader();
  if (!authHeader.Authorization) return;
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/shared-files`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify({ files }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to sync shared files.');
  }
}

export async function fetchUserIntegrations(explicitIdToken?: string): Promise<{
  catalog: WorkspaceIntegrationCatalogItemDTO[];
  connections: UserIntegrationConnectionDTO[];
}> {
  const headers = explicitIdToken
    ? { Authorization: `Bearer ${explicitIdToken}` }
    : await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations', { credentials: 'include', headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load workspace integrations.');
  return {
    catalog: data.catalog ?? [],
    connections: data.connections ?? [],
  };
}

export async function connectUserIntegrationApi(
  payload: {
    integrationId?: string;
    isCustom?: boolean;
    customName?: string;
    customCategory?: string;
    customDescription?: string;
    customLogoUrl?: string;
    customEndpointUrl?: string;
    accountLabel?: string;
    apiKey?: string;
    environment?: 'sandbox' | 'live';
    publicClientId?: string;
    accessScope?: 'workspace' | 'private' | 'restricted';
    approvalMode?: 'ask' | 'always_allow' | 'read_only';
    linkedProjectIds?: string[];
  },
  explicitIdToken?: string
): Promise<UserIntegrationConnectionDTO> {
  const authHeader = explicitIdToken
    ? { Authorization: `Bearer ${explicitIdToken}` }
    : await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations/connect', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to connect integration.');
  return data.connection;
}

export async function updateUserIntegrationConnectionApi(
  integrationId: string,
  payload: {
    accountLabel?: string;
    accessScope?: 'workspace' | 'private' | 'restricted';
    approvalMode?: 'ask' | 'always_allow' | 'read_only';
    environment?: 'sandbox' | 'live';
    linkedProjectIds?: string[];
  }
): Promise<UserIntegrationConnectionDTO> {
  const authHeader = await getRequiredFirebaseBearerHeader();
  const res = await fetch(`/api/integrations/connections/${encodeURIComponent(integrationId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update connection settings.');
  return data.connection;
}

export async function deleteUserIntegrationConnectionApi(integrationId: string): Promise<void> {
  const authHeader = await getRequiredFirebaseBearerHeader();
  const res = await fetch(`/api/integrations/connections/${encodeURIComponent(integrationId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeader,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete connection.');
}

export async function disconnectUserIntegrationApi(integrationId: string): Promise<void> {
  const authHeader = await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify({ integrationId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to disconnect integration.');
}

export async function deleteUserCustomIntegrationApi(integrationId: string): Promise<void> {
  const authHeader = await getRequiredFirebaseBearerHeader();
  const res = await fetch(`/api/integrations/custom/${encodeURIComponent(integrationId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeader,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove custom integration.');
}

// --- Autonomous Intelligence: Memory, Audits, Security Gate & Server Checkpoints ---

import type {
  ApprovalRequirement,
  BrowserCheckReport,
  CompletionReportDTO,
  DesignSystemProfile,
  ModelRoutingRoleEntry,
  ProjectCheckpointSummary,
  ProjectMemoryDTO,
  QualityAuditReport,
  RequirementChecklistItem,
  SecurityAuditReport,
} from '../../shared/types/models.ts';

export interface ProjectAuditResponseDTO {
  securityAudit: SecurityAuditReport;
  browserCheck: BrowserCheckReport;
  qualityAudit: QualityAuditReport;
  requirementsChecklist: RequirementChecklistItem[];
  designSystem: DesignSystemProfile;
  approvalsRequired: ApprovalRequirement[];
  modelRouting: ModelRoutingRoleEntry[];
  completionReport: CompletionReportDTO;
  memory: ProjectMemoryDTO | null;
}

export async function fetchProjectMemoryApi(projectId: string): Promise<ProjectMemoryDTO | null> {
  const headers = await getPublicAuthBearerHeader();
  const res = await fetch(`/api/intelligence/projects/${encodeURIComponent(projectId)}/memory`, {
    credentials: 'include',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return (data.memory as ProjectMemoryDTO | null) ?? null;
}

export async function runProjectAuditApi(params: {
  projectId: string;
  files: Array<{ path: string; content: string }>;
  prompt?: string;
}): Promise<ProjectAuditResponseDTO> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(`/api/intelligence/projects/${encodeURIComponent(params.projectId)}/audit`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeader },
    body: JSON.stringify({ files: params.files, prompt: params.prompt, persistMemory: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to run project audit.');
  return data as ProjectAuditResponseDTO;
}

export async function updateRequirementStatusApi(params: {
  projectId: string;
  requirementId: string;
  status: 'implemented' | 'partial' | 'pending';
}): Promise<ProjectMemoryDTO | null> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/intelligence/projects/${encodeURIComponent(params.projectId)}/requirements`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({ requirementId: params.requirementId, status: params.status }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update requirement.');
  return (data.memory as ProjectMemoryDTO | null) ?? null;
}

export async function fetchProjectCheckpointsApi(
  projectId: string
): Promise<ProjectCheckpointSummary[]> {
  const headers = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/intelligence/projects/${encodeURIComponent(projectId)}/checkpoints`,
    { credentials: 'include', headers }
  );
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return (data.checkpoints as ProjectCheckpointSummary[]) ?? [];
}

export async function createProjectCheckpointApi(params: {
  projectId: string;
  label?: string;
  files: Array<{ path: string; content: string }>;
}): Promise<ProjectCheckpointSummary> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/intelligence/projects/${encodeURIComponent(params.projectId)}/checkpoints`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({ label: params.label, files: params.files, source: 'manual' }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.checkpoint) {
    throw new Error(data.error || 'Failed to create checkpoint backup.');
  }
  return data.checkpoint as ProjectCheckpointSummary;
}

export async function restoreProjectCheckpointApi(params: {
  projectId: string;
  checkpointId: string;
  currentFiles: Array<{ path: string; content: string }>;
}): Promise<{
  restoredCheckpoint: ProjectCheckpointSummary;
  safetyBackup: ProjectCheckpointSummary | null;
  files: Record<string, GeneratedFile>;
}> {
  const authHeader = await getPublicAuthBearerHeader();
  const res = await fetch(
    `/api/intelligence/projects/${encodeURIComponent(params.projectId)}/checkpoints/${encodeURIComponent(
      params.checkpointId
    )}/restore`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({ currentFiles: params.currentFiles }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.files) {
    throw new Error(data.error || 'Failed to restore checkpoint.');
  }
  return data;
}

