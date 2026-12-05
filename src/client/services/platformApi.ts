import { auth } from '../../lib/firebase.ts';
import type {
  AnalyticsDateRange,
  AnalyticsOverviewDTO,
  DeploymentEnvironment,
  DeploymentFramework,
  DeploymentInfrastructureStatusDTO,
  DeploymentRunDTO,
  PaymentTransactionDTO,
  ProjectBuildConfigDTO,
  ProjectValidationSummary,
  PublicPaymentMethodsDTO,
  PublishedDeploymentDTO,
  ReferralSettingsDTO,
  ReferralSummaryDTO,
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

  const res = await fetch(`/api/analytics/overview?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load workspace analytics.');
  return data.overview;
}

export async function fetchDeploymentInfrastructure(): Promise<DeploymentInfrastructureStatusDTO> {
  const res = await fetch('/api/deployments/infrastructure');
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
      headers: { 'Content-Type': 'application/json' },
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
    headers: { 'Content-Type': 'application/json' },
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
    headers: { 'Content-Type': 'application/json' },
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
    headers: { 'Content-Type': 'application/json' },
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
    headers: { 'Content-Type': 'application/json' },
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
    { method: 'DELETE' }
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
  const res = await fetch(`/api/deployments/by-project/${encodeURIComponent(projectId)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return null;
  return data.deployment ?? null;
}

export async function fetchPublishedDeployments(
  ownerUid?: string
): Promise<PublishedDeploymentDTO[]> {
  const qs = ownerUid ? `?ownerUid=${encodeURIComponent(ownerUid)}` : '';
  const res = await fetch(`/api/deployments/list${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return data.deployments ?? [];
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
  reference: string;
  checkoutUrl?: string;
  whatsappUrl?: string;
  transaction: PaymentTransactionDTO;
  message: string;
}> {
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Checkout failed.');
  return data;
}

export async function fetchReferralOfferInfo(): Promise<ReferralSettingsDTO> {
  const res = await fetch('/api/referrals/offer-info');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load referral offer info.');
  return data.settings;
}

export async function fetchReferralSummary(uid: string): Promise<ReferralSummaryDTO> {
  const res = await fetch(`/api/referrals/me?uid=${encodeURIComponent(uid)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load referral summary.');
  return data;
}

export async function claimReferralInviteCode(params: {
  code: string;
  uid: string;
  email: string;
}): Promise<{ ok: boolean; status: string; message: string }> {
  const res = await fetch('/api/referrals/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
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
  const res = await fetch(`/api/auth/entitlements?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.entitlements) {
    throw new Error(data.error || 'Failed to verify watermark entitlements.');
  }
  return data.entitlements;
}

export async function syncUserProjectsToServer(params: {
  ownerUid: string;
  ownerEmail?: string;
  projects: Array<{ id: string; name: string; subdomainSlug?: string; filesCount?: number }>;
}): Promise<void> {
  if (!params.ownerUid || params.projects.length === 0) return;
  await fetch('/api/auth/projects/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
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
  templatesEnabled?: boolean;
  role: string;
}

export async function verifyFirebaseUserSession(
  idToken: string,
  fullName?: string
): Promise<VerifiedPublicUserDTO> {
  const res = await fetch('/api/auth/firebase-verify', {
    method: 'POST',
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
  return data.user as VerifiedPublicUserDTO;
}

async function getRequiredFirebaseBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to manage workspace integrations.');
  }
  const idToken = await user.getIdToken();
  return { Authorization: `Bearer ${idToken}` };
}

export async function fetchUserIntegrations(explicitIdToken?: string): Promise<{
  catalog: WorkspaceIntegrationCatalogItemDTO[];
  connections: UserIntegrationConnectionDTO[];
}> {
  const headers = explicitIdToken
    ? { Authorization: `Bearer ${explicitIdToken}` }
    : await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations', { headers });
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
  },
  explicitIdToken?: string
): Promise<UserIntegrationConnectionDTO> {
  const authHeader = explicitIdToken
    ? { Authorization: `Bearer ${explicitIdToken}` }
    : await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations/connect', {
    method: 'POST',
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

export async function disconnectUserIntegrationApi(integrationId: string): Promise<void> {
  const authHeader = await getRequiredFirebaseBearerHeader();
  const res = await fetch('/api/integrations/disconnect', {
    method: 'POST',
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
    headers: authHeader,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove custom integration.');
}
