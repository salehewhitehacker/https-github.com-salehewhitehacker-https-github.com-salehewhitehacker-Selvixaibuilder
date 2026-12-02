import type {
  AnalyticsDateRange,
  AnalyticsOverviewDTO,
  PaymentTransactionDTO,
  PublicPaymentMethodsDTO,
  PublishedDeploymentDTO,
  ReferralSettingsDTO,
  ReferralSummaryDTO,
  WatermarkEntitlementDTO,
} from '../../shared/types/models.ts';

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

export async function publishProjectLive(payload: {
  projectId: string;
  ownerUid: string;
  slug: string;
  title: string;
  customDomain?: string;
  deployTarget?: 'selvix_cloud' | 'external_edge';
  files: Array<{ path: string; content: string }>;
}): Promise<PublishedDeploymentDTO> {
  const res = await fetch('/api/deployments/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to publish application.');
  return data.deployment;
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

export async function fetchPaymentMethods(): Promise<PublicPaymentMethodsDTO> {
  const res = await fetch('/api/payments/methods');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load payment methods.');
  return data.methods;
}

export async function submitPaymentCheckout(payload: {
  userUid: string;
  userEmail: string;
  market: 'local_tz' | 'international';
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
