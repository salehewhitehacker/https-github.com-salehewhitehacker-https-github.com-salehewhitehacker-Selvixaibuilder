import { getPublicAuthBearerHeader } from './sessionTokenStore.ts';
import type {
  AIConfigSummary,
  AdminAnalyticsDTO,
  AdminDeploymentRecord,
  AdminDomainManagementDTO,
  AdminEmailCenterDataDTO,
  AdminNotificationRecordDTO,
  AdminNotificationsOverviewDTO,
  AdminProjectRecord,
  AdminSessionInfo,
  AdminUserRecord,
  AnalyticsDateRange,
  AuditLogEntry,
  CustomerStoryDTO,
  CustomerStoryMetricDTO,
  DomainConfigDTO,
  DomainHealthCheckDTO,
  EmailBrandingConfigDTO,
  EmailCampaignRecordDTO,
  GoogleWorkspaceServiceType,
  IntegrationConfigSummary,
  LandingMarqueeConfigDTO,
  LandingStackConfigDTO,
  LegalDocumentDTO,
  LegalDocumentId,
  LegalDocumentsBundleDTO,
  NotificationSoundSettingsDTO,
  PaymentRevenueSummaryDTO,
  PaymentTransactionDTO,
  PlanConfigDTO,
  PlatformRole,
  PlatformTemplateSummary,
  ReferralRecordDTO,
  ReferralSettingsDTO,
  SolutionPageDTO,
  StackStudioLogosConfigDTO,
  WatermarkOverride,
  WorkspaceIntegrationAuthType,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../shared/types/models.ts';

export async function fetchPublicCatalog(uid?: string): Promise<{
  templates: PlatformTemplateSummary[];
  templatesEnabledForUser?: boolean;
  plans: PlanConfigDTO[];
  domains?: DomainConfigDTO;
  legalDocuments?: LegalDocumentsBundleDTO;
  customerStories?: CustomerStoryDTO[];
  solutionsPages?: SolutionPageDTO[];
  landingMarquee?: LandingMarqueeConfigDTO;
  landingStack?: LandingStackConfigDTO;
  watermarkTargetUrl?: string;
}> {
  const qs = uid ? `?uid=${encodeURIComponent(uid)}` : '';
  const res = await fetch(`/api/public/catalog${qs}`);
  if (!res.ok) throw new Error('Failed to load platform catalog.');
  return res.json();
}

export async function submitPublicDemoRequest(payload: {
  fullName: string;
  email: string;
  company?: string;
  teamSize?: string;
  notes?: string;
  solutionSlug?: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/public/demo-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to submit demo request.');
  return data;
}

export async function fetchPublicLegalDocuments(): Promise<{
  documents: LegalDocumentsBundleDTO;
  domains?: DomainConfigDTO;
}> {
  const res = await fetch('/api/public/legal');
  if (!res.ok) throw new Error('Failed to load legal documents.');
  return res.json();
}

export async function syncWorkspaceUser(params: {
  uid: string;
  email: string;
  fullName: string;
  workspaceName?: string;
  region?: string;
}): Promise<{ ok: boolean; role: PlatformRole }> {
  const authHeaders = await getPublicAuthBearerHeader();
  const res = await fetch('/api/auth/sync', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to sync user profile.');
  return data;
}

export interface AdminMfaChallengeResponse {
  token?: string;
  user?: AdminSessionInfo;
  requiresTwoFactor?: boolean;
  requiresMfa?: boolean;
  challengeId?: string;
  requireBoth?: boolean;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  channels?: {
    whatsapp: {
      required: boolean;
      maskedDestination: string | null;
      sent: boolean;
      hasBackup: boolean;
    };
    email: {
      required: boolean;
      maskedDestination: string | null;
      sent: boolean;
      hasBackup: boolean;
    };
  };
  message?: string;
}

export interface AdminMfaSettingsDTO {
  whatsappOtpEnabled: boolean;
  emailOtpEnabled: boolean;
  requireBothChannels: boolean;
  otpExpiryMinutes: number;
  resendCooldownSec: number;
  primaryWhatsappConfigured: boolean;
  primaryWhatsappMasked: string | null;
  backupWhatsappConfigured: boolean;
  backupWhatsappMasked: string | null;
  backupEmailConfigured: boolean;
  backupEmailMasked: string | null;
  loginAlertWhatsappEnabled: boolean;
  loginAlertEmailEnabled: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface NextSmsConfigStatusDTO {
  configured: boolean;
  smsConfigured: boolean;
  smsOtpEnabled: boolean;
  hasSmsSenderId: boolean;
  smsSenderId: string;
  smsLivePath: string;
  smsTestPath: string;
  smsMessageTemplate: string;
  activeOtpChannel: 'sms' | 'whatsapp' | 'none';
  baseUrlValid: boolean;
  baseUrl: string;
  allowCustomHost: boolean;
  hasAuthCredentials: boolean;
  authMode: 'bearer' | 'basic' | 'none';
  hasApiToken: boolean;
  apiTokenMasked: string | null;
  hasUsername: boolean;
  usernameMasked: string | null;
  hasPassword: boolean;
  hasSender: boolean;
  whatsappFrom: string;
  hasAuthTemplate: boolean;
  waAuthTemplate: string;
  templateLanguage: string;
  includeButtonParam: boolean;
  callbackTokenConfigured: boolean;
  callbackTokenMasked: string | null;
  callbackWebhookUrl: string;
  testMode: boolean;
  testPath: string;
  hasTestPath: boolean;
  source: 'admin_db' | 'env' | 'mixed' | 'none';
}

export interface NextSmsConfigUpdatePayload {
  baseUrl?: string;
  allowCustomHost?: boolean;
  apiToken?: string | null;
  username?: string | null;
  password?: string | null;
  smsOtpEnabled?: boolean;
  smsSenderId?: string | null;
  smsLivePath?: string | null;
  smsTestPath?: string | null;
  smsMessageTemplate?: string | null;
  whatsappFrom?: string | null;
  waAuthTemplate?: string | null;
  waTemplateLang?: string | null;
  waIncludeButtonParam?: boolean;
  callbackToken?: string | null;
  testPath?: string | null;
  testMode?: boolean;
}

export interface OtpDeliveryLogDTO {
  id: number;
  challengeId: string | null;
  provider: string;
  providerMessageId: string | null;
  destinationMasked: string;
  purpose: string;
  status: string;
  isTest: boolean;
  smsCount?: number;
  senderId?: string | null;
  statusGroup?: string | null;
  errorCode: string | null;
  errorSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NextSmsBalanceDTO {
  ok: boolean;
  balance: number | null;
  balanceType?: 'price' | 'count' | null;
  display?: string | null;
  defaultBalance?: number | null;
  defaultChannel?: string | null;
  overDraft?: number | null;
  currency: string | null;
  endpointUsed: string | null;
  authModeUsed: 'bearer' | 'basic' | 'none';
  errorCode: string | null;
  errorSummary: string | null;
  checkedAt: string;
}

export interface NextSmsRemoteLogItemDTO {
  messageId: string | null;
  reference?: string | null;
  channel?: string | null;
  delivery?: string | null;
  from: string;
  toMasked: string;
  textPreview: string;
  sentAt: string | null;
  doneAt: string | null;
  smsCount: number;
  statusGroup: string;
  statusName: string;
  statusDescription: string;
  source: 'v2_logs' | 'v2_msglogs' | 'logs' | 'reports';
}

export interface NextSmsDashboardDTO {
  config: NextSmsConfigStatusDTO;
  balance: NextSmsBalanceDTO;
  remoteLogs: {
    ok: boolean;
    endpointUsed: string | null;
    items: NextSmsRemoteLogItemDTO[];
    summary: {
      totalMessages: number;
      totalCreditsUsed: number;
      todayCreditsUsed: number;
      deliveredCount: number;
      pendingCount: number;
      failedCount: number;
    };
    errorCode: string | null;
    errorSummary: string | null;
    checkedAt: string;
  };
  localMetrics: {
    totalRecords: number;
    totalSent: number;
    delivered: number;
    failed: number;
    testMode: number;
    successRatePercent: number;
    todaySent: number;
    todayCreditsUsed: number;
    totalCreditsUsed: number;
    byChannel: {
      sms: { sent: number; failed: number; testMode: number; creditsUsed: number };
      whatsapp: { sent: number; failed: number; testMode: number };
      email: { sent: number; failed: number };
    };
    recentDaily: Array<{
      date: string;
      label: string;
      smsSent: number;
      smsCredits: number;
      waSent: number;
      emailSent: number;
      failed: number;
    }>;
  };
  recentDeliveryLogs: OtpDeliveryLogDTO[];
  generatedAt: string;
}

export async function getAdminAuthStatus(): Promise<{
  needsBootstrap: boolean;
  twoFactorEnabled: boolean;
  mfaConfigured?: boolean;
}> {
  const res = await fetch('/api/admin/auth/status');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to check admin status.');
  return data;
}

export async function bootstrapOwnerAdmin(params: {
  username: string;
  password: string;
  ownerEmail: string;
}): Promise<{ token: string; user: AdminSessionInfo }> {
  const res = await fetch('/api/admin/auth/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Owner bootstrap failed.');
  return data;
}

export async function loginAdminWithPassword(params: {
  username: string;
  password: string;
  totpCode?: string;
}): Promise<AdminMfaChallengeResponse> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Admin login failed.');
  return data;
}

export async function verifyAdminMfa(params: {
  challengeId: string;
  whatsappCode?: string;
  emailCode?: string;
}): Promise<{ token: string; user: AdminSessionInfo }> {
  const res = await fetch('/api/admin/auth/mfa/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'MFA verification failed.');
  return data;
}

export async function resendAdminMfa(
  challengeId: string
): Promise<AdminMfaChallengeResponse> {
  const res = await fetch('/api/admin/auth/mfa/resend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to resend verification codes.');
  return data;
}

export async function fetchAdminMfaSettings(token: string): Promise<{
  settings: AdminMfaSettingsDTO;
  nextsms: NextSmsConfigStatusDTO;
}> {
  const res = await fetch('/api/admin/auth/mfa/settings', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load MFA settings.');
  return data;
}

export async function updateAdminMfaSettings(
  token: string,
  payload: {
    whatsappOtpEnabled?: boolean;
    emailOtpEnabled?: boolean;
    requireBothChannels?: boolean;
    otpExpiryMinutes?: number;
    resendCooldownSec?: number;
    primaryWhatsapp?: string | null;
    backupWhatsapp?: string | null;
    backupEmail?: string | null;
    loginAlertWhatsappEnabled?: boolean;
    loginAlertEmailEnabled?: boolean;
  }
): Promise<{ settings: AdminMfaSettingsDTO; nextsms: NextSmsConfigStatusDTO }> {
  const res = await fetch('/api/admin/auth/mfa/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save MFA settings.');
  return data;
}

export async function updateNextSmsConfig(
  token: string,
  payload: NextSmsConfigUpdatePayload
): Promise<{ nextsms: NextSmsConfigStatusDTO; updatedFields: string[] }> {
  const res = await fetch('/api/admin/auth/mfa/nextsms-config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Imeshindikana kuhifadhi mipangilio ya NextSMS.');
  return data;
}

export async function testNextSmsDispatch(
  token: string,
  phone?: string,
  channel: 'sms' | 'whatsapp' | 'auto' = 'auto',
  useTestEndpoint?: boolean
): Promise<{
  ok: boolean;
  status: string;
  channel?: 'sms' | 'whatsapp';
  maskedPhone: string;
  providerMessageId: string | null;
  errorCode: string | null;
  errorSummary: string | null;
  isTest: boolean;
}> {
  const res = await fetch('/api/admin/auth/mfa/test-nextsms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      phone: phone || undefined,
      channel,
      ...(typeof useTestEndpoint === 'boolean' ? { useTestEndpoint } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && data.ok === undefined) {
    throw new Error(data.error || 'NextSMS test request failed.');
  }
  return data;
}

export async function fetchOtpDeliveryLogs(
  token: string,
  limit = 30
): Promise<{ logs: OtpDeliveryLogDTO[] }> {
  const res = await fetch(`/api/admin/auth/mfa/delivery-logs?limit=${limit}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load OTP delivery logs.');
  return data;
}

export async function fetchNextSmsBalance(token: string): Promise<{ balance: NextSmsBalanceDTO }> {
  const res = await fetch('/api/admin/auth/mfa/nextsms-balance', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Imeshindikana kusoma salio la NextSMS.');
  return data;
}

export async function fetchNextSmsDashboard(
  token: string,
  params?: { limit?: number; from?: string; to?: string; sentSince?: string; sentUntil?: string }
): Promise<{ dashboard: NextSmsDashboardDTO }> {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  if (params?.sentSince) qs.set('sentSince', params.sentSince);
  if (params?.sentUntil) qs.set('sentUntil', params.sentUntil);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`/api/admin/auth/mfa/nextsms-dashboard${suffix}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Imeshindikana kupakia takwimu za NextSMS.');
  return data;
}

export async function loginAdminWithFirebase(
  idToken: string
): Promise<{ token: string; user: AdminSessionInfo }> {
  const res = await fetch('/api/admin/auth/firebase-login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ idToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Admin verification failed.');
  return data;
}

export async function loginAdminWithGoogleOAuth(
  accessToken: string
): Promise<{ token: string; user: AdminSessionInfo }> {
  const res = await fetch('/api/admin/auth/google-login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ accessToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Admin verification failed.');
  return data;
}

export async function fetchAdminMe(token: string): Promise<{ user: AdminSessionInfo }> {
  const res = await fetch('/api/admin/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unauthorized.');
  return data;
}

export async function logoutAdmin(token: string): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function setupTwoFactor(token: string): Promise<{
  secret: string;
  otpauthUri: string;
  qrDataUrl: string;
}> {
  const res = await fetch('/api/admin/auth/2fa/setup', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to start 2FA setup.');
  return data;
}

export async function verifyTwoFactor(token: string, code: string): Promise<void> {
  const res = await fetch('/api/admin/auth/2fa/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to verify 2FA code.');
}

export async function disableTwoFactor(token: string): Promise<void> {
  const res = await fetch('/api/admin/auth/2fa/disable', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to disable 2FA.');
}

export async function changeAdminPassword(token: string, newPassword: string): Promise<void> {
  const res = await fetch('/api/admin/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update password.');
}

export async function fetchAdminOverview(token: string): Promise<{
  totalUsers: number;
  activeUsers: number;
  totalCreditsPool: number;
  activeTemplates: number;
  totalPlans: number;
  roleCounts: Record<PlatformRole, number>;
  recentAudits: AuditLogEntry[];
  aiConfig: AIConfigSummary;
}> {
  const res = await fetch('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load admin overview.');
  return data;
}

export async function fetchAdminUsers(token: string): Promise<AdminUserRecord[]> {
  const res = await fetch('/api/admin/users', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load users.');
  return data.users;
}

export async function createAdminUser(
  token: string,
  payload: {
    email: string;
    fullName: string;
    role: PlatformRole;
    planTier: string;
    creditsBalance: number;
  }
): Promise<void> {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to create user.');
}

export async function updateAdminUserCredits(
  token: string,
  uid: string,
  payload: { delta?: number; creditsBalance?: number; planTier?: string; reason?: string }
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/credits`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update credits.');
}

export async function updateAdminUserRole(
  token: string,
  uid: string,
  role: PlatformRole
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ role }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update role.');
}

export async function updateAdminUserStatus(
  token: string,
  uid: string,
  status: 'active' | 'suspended'
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update status.');
}

export async function deleteAdminUser(token: string, uid: string): Promise<{ ok: boolean; deletedUid: string }> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete user.');
  return data;
}

export async function bulkDeleteAdminUsers(
  token: string,
  uids: string[]
): Promise<{ ok: boolean; deletedCount: number; deletedUids: string[]; skippedUids: string[] }> {
  const res = await fetch('/api/admin/users/bulk-delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ uids }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete selected users.');
  return data;
}

export async function updateAdminUserWatermark(
  token: string,
  uid: string,
  watermarkOverride: WatermarkOverride
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/watermark`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ watermarkOverride }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update watermark override.');
}

export async function updateAdminUserTemplatesAccess(
  token: string,
  uid: string,
  templatesEnabled: boolean
): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/templates`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ templatesEnabled }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update user template access.');
}

export async function fetchAdminTemplates(token: string): Promise<PlatformTemplateSummary[]> {
  const res = await fetch('/api/admin/templates', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load templates.');
  return data.templates;
}

export async function createAdminTemplate(
  token: string,
  payload: {
    name: string;
    category: string;
    tagline?: string;
    description?: string;
    targetUseCase?: string;
    previewImage?: string;
    isActive?: boolean;
    starterPresetId?: string;
    appCode?: string;
  }
): Promise<PlatformTemplateSummary> {
  const res = await fetch('/api/admin/templates', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to create template.');
  return data.template;
}

export async function updateAdminTemplate(
  token: string,
  id: string,
  patch: Partial<PlatformTemplateSummary>
): Promise<PlatformTemplateSummary> {
  const res = await fetch(`/api/admin/templates/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update template.');
  return data.template;
}

export async function deleteAdminTemplate(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/templates/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete template.');
}

export async function deleteAllAdminTemplates(
  token: string,
  ids?: string[]
): Promise<{ deletedCount: number }> {
  const res = await fetch('/api/admin/templates', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(ids && ids.length > 0 ? { ids } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete templates.');
  return { deletedCount: typeof data.deletedCount === 'number' ? data.deletedCount : 0 };
}

export async function restoreDefaultAdminTemplates(
  token: string
): Promise<{ templates: PlatformTemplateSummary[]; restoredCount: number }> {
  const res = await fetch('/api/admin/templates/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default templates.');
  return data;
}

export async function fetchAdminPlans(token: string): Promise<PlanConfigDTO[]> {
  const res = await fetch('/api/admin/plans', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load plans.');
  return data.plans;
}

export async function updateAdminPlan(
  token: string,
  id: string,
  patch: Partial<PlanConfigDTO>
): Promise<PlanConfigDTO> {
  const res = await fetch(`/api/admin/plans/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update plan.');
  return data.plan;
}

export async function fetchAdminAIConfig(token: string): Promise<AIConfigSummary> {
  const res = await fetch('/api/admin/ai-config', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load AI settings.');
  return data.config;
}

export async function updateAdminAIConfig(
  token: string,
  patch: {
    activeModel?: string;
    fallbackModel?: string;
    freeTierModel?: string;
    proTierModel?: string;
    architectModel?: string;
    coderModel?: string;
    debuggerModel?: string;
    multiAgentEnabled?: boolean;
    defaultWatermarkEnabled?: boolean;
    watermarkTargetUrl?: string | null;
    apiKeyOverride?: string;
    clearApiKeyOverride?: boolean;
    openrouterApiKey?: string;
    clearOpenrouterKey?: boolean;
    deepseekApiKey?: string;
    clearDeepseekKey?: boolean;
    groqApiKey?: string;
    clearGroqKey?: boolean;
    maxTokensPerRequest?: number;
    dailyFreeCredits?: number;
    maintenanceMode?: boolean;
  }
): Promise<AIConfigSummary> {
  const res = await fetch('/api/admin/ai-config', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update AI settings.');
  return data.config;
}

export async function testAdminAIConfig(token: string): Promise<{
  ok: boolean;
  model?: string;
  latencyMs?: number;
  reply?: string;
  error?: string;
}> {
  const res = await fetch('/api/admin/ai-config/test', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'AI connection test failed.');
  return data;
}

export async function testAdminAIProvider(
  token: string,
  provider: 'gemini' | 'openrouter' | 'deepseek' | 'groq'
): Promise<{ ok: boolean; provider: string; latencyMs?: number; detail?: string; error?: string }> {
  const res = await fetch('/api/admin/ai-config/test-provider', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ provider }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${provider} connection test failed.`);
  return data;
}

export async function fetchAdminDeployments(token: string): Promise<AdminDeploymentRecord[]> {
  const res = await fetch('/api/admin/deployments', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load published subdomains.');
  return data.deployments;
}

export async function moderateAdminDeployment(
  token: string,
  slug: string,
  patch: { status?: 'active' | 'suspended'; isFeatured?: boolean; showWatermark?: boolean }
): Promise<void> {
  const res = await fetch(`/api/admin/deployments/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update deployment.');
}

export async function fetchAdminProjects(token: string): Promise<AdminProjectRecord[]> {
  const res = await fetch('/api/admin/projects', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load user projects.');
  return data.projects ?? [];
}

export async function updateAdminProjectWatermark(
  token: string,
  projectId: string,
  watermarkOverride: WatermarkOverride
): Promise<{ projectId: string; watermarkOverride: WatermarkOverride; effectiveWatermark: boolean }> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}/watermark`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ watermarkOverride }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update project watermark.');
  return data;
}

export async function applyAdminWatermarkBulk(
  token: string,
  mode: 'disable_all' | 'enable_plan_policy' | 'force_on_all'
): Promise<{ ok: boolean; mode: string }> {
  const res = await fetch('/api/admin/watermark/bulk', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ mode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update global watermark policy.');
  return data;
}

export async function updateAdminWatermarkTargetUrl(
  token: string,
  watermarkTargetUrl: string
): Promise<{ ok: boolean; watermarkTargetUrl: string; config: AIConfigSummary }> {
  const res = await fetch('/api/admin/watermark/target-url', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ watermarkTargetUrl }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update watermark redirect link.');
  return data;
}

export async function fetchAdminIntegrations(token: string): Promise<IntegrationConfigSummary> {
  const res = await fetch('/api/admin/integrations', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load integrations.');
  return data.integrations;
}

export async function updateAdminIntegrations(
  token: string,
  patch: Record<string, unknown>
): Promise<IntegrationConfigSummary> {
  const res = await fetch('/api/admin/integrations', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save integrations.');
  return data.integrations;
}

export async function testAdminIntegration(
  token: string,
  provider: 'selvix_vps' | 'cloudflare' | 'stripe' | 'flutterwave' | 'resend'
): Promise<{ ok: boolean; provider: string; latencyMs?: number; detail?: string; error?: string }> {
  const res = await fetch('/api/admin/integrations/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ provider }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${provider} connection test failed.`);
  return data;
}

export async function fetchAdminTransactions(token: string): Promise<PaymentTransactionDTO[]> {
  const res = await fetch('/api/admin/transactions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load payment transactions.');
  return data.transactions;
}

export async function fetchAdminTransactionsWithSummary(token: string): Promise<{
  transactions: PaymentTransactionDTO[];
  summary: PaymentRevenueSummaryDTO;
}> {
  const res = await fetch('/api/admin/transactions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load payment transactions.');
  const empty = { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 };
  return {
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    summary: data.summary ?? { today: empty, lastWeek: empty, thisMonth: empty, allTime: empty },
  };
}

export async function updateAdminTransactionStatus(
  token: string,
  id: number,
  status: 'completed' | 'failed'
): Promise<PaymentTransactionDTO> {
  const res = await fetch(`/api/admin/transactions/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update transaction.');
  return data.transaction;
}

export async function fetchAdminAuditLogs(token: string): Promise<AuditLogEntry[]> {
  const res = await fetch('/api/admin/audit-logs', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load audit logs.');
  return data.logs;
}

export async function fetchAdminAnalytics(
  token: string,
  range: AnalyticsDateRange = '30d'
): Promise<AdminAnalyticsDTO> {
  const res = await fetch(`/api/admin/analytics?range=${encodeURIComponent(range)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load admin analytics.');
  return data.analytics;
}

export async function fetchAdminReferrals(token: string): Promise<{
  settings: ReferralSettingsDTO;
  referrals: ReferralRecordDTO[];
}> {
  const res = await fetch('/api/admin/referrals', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load referrals.');
  return data;
}

export async function updateAdminReferralSettings(
  token: string,
  patch: Partial<ReferralSettingsDTO>
): Promise<ReferralSettingsDTO> {
  const res = await fetch('/api/admin/referrals/settings', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update referral settings.');
  return data.settings;
}

export async function updateAdminReferralStatus(
  token: string,
  id: number,
  status: 'blocked' | 'pending' | 'rewarded'
): Promise<ReferralRecordDTO> {
  const res = await fetch(`/api/admin/referrals/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update referral status.');
  return data.referral;
}

export async function fetchAdminDomains(token: string): Promise<AdminDomainManagementDTO> {
  const res = await fetch('/api/admin/domains', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load domain management settings.');
  return data;
}

export async function updateAdminDomains(
  token: string,
  payload: { studioDomain: string; publishDomain: string; supportEmail?: string }
): Promise<AdminDomainManagementDTO> {
  const res = await fetch('/api/admin/domains', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save domain settings.');
  return data;
}

export async function checkAdminDomainHealth(
  token: string,
  customDomain?: string
): Promise<{ ok: boolean; checks: DomainHealthCheckDTO[] }> {
  const res = await fetch('/api/admin/domains/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(customDomain ? { customDomain } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to inspect domain DNS and SSL status.');
  return data;
}

export async function fetchAdminLegalDocuments(token: string): Promise<LegalDocumentsBundleDTO> {
  const res = await fetch('/api/admin/legal', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load legal documents.');
  return data.documents;
}

export async function updateAdminLegalDocument(
  token: string,
  id: LegalDocumentId,
  payload: {
    title: string;
    subtitle: string;
    lastUpdatedLabel: string;
    contentMarkdown: string;
  }
): Promise<LegalDocumentDTO> {
  const res = await fetch(`/api/admin/legal/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save legal document.');
  return data.document;
}

export async function resetAdminLegalDocument(
  token: string,
  id: LegalDocumentId
): Promise<LegalDocumentDTO> {
  const res = await fetch(`/api/admin/legal/${encodeURIComponent(id)}/reset`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to reset legal document.');
  return data.document;
}

export async function fetchAdminCustomerStories(token: string): Promise<CustomerStoryDTO[]> {
  const res = await fetch('/api/admin/stories', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load customer stories.');
  return data.stories ?? [];
}

export async function saveAdminCustomerStoryApi(
  token: string,
  payload: {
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
  }
): Promise<CustomerStoryDTO> {
  const url = payload.id ? `/api/admin/stories/${encodeURIComponent(payload.id)}` : '/api/admin/stories';
  const method = payload.id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save customer story.');
  return data.story;
}

export async function deleteAdminCustomerStoryApi(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/stories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete customer story.');
}

export async function restoreAdminCustomerStoriesApi(token: string): Promise<CustomerStoryDTO[]> {
  const res = await fetch('/api/admin/stories/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default customer stories.');
  return data.stories ?? [];
}

export async function fetchAdminWorkspaceIntegrations(
  token: string
): Promise<WorkspaceIntegrationCatalogItemDTO[]> {
  const res = await fetch('/api/admin/workspace-integrations', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load workspace integrations.');
  return data.integrations ?? [];
}

export async function saveAdminWorkspaceIntegrationApi(
  token: string,
  payload: {
    id?: string;
    name: string;
    category: string;
    authType: WorkspaceIntegrationAuthType;
    googleService?: GoogleWorkspaceServiceType | null;
    description: string;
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
  }
): Promise<WorkspaceIntegrationCatalogItemDTO> {
  const url = payload.id
    ? `/api/admin/workspace-integrations/${encodeURIComponent(payload.id)}`
    : '/api/admin/workspace-integrations';
  const method = payload.id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save integration.');
  return data.integration;
}

export async function deleteAdminWorkspaceIntegrationApi(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/admin/workspace-integrations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete integration.');
}

export async function restoreAdminWorkspaceIntegrationsApi(
  token: string
): Promise<WorkspaceIntegrationCatalogItemDTO[]> {
  const res = await fetch('/api/admin/workspace-integrations/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default integrations.');
  return data.integrations ?? [];
}

export async function fetchAdminSolutions(token: string): Promise<SolutionPageDTO[]> {
  const res = await fetch('/api/admin/solutions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load solutions pages.');
  return data.pages ?? [];
}

export async function saveAdminSolutionPageApi(
  token: string,
  payload: SolutionPageDTO,
  targetSlug?: string
): Promise<SolutionPageDTO> {
  const url = targetSlug
    ? `/api/admin/solutions/${encodeURIComponent(targetSlug)}`
    : '/api/admin/solutions';
  const method = targetSlug ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save solution page.');
  return data.page;
}

export async function deleteAdminSolutionPageApi(token: string, slug: string): Promise<void> {
  const res = await fetch(`/api/admin/solutions/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete solution page.');
}

export async function restoreAdminSolutionsApi(token: string): Promise<SolutionPageDTO[]> {
  const res = await fetch('/api/admin/solutions/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default solutions pages.');
  return data.pages ?? [];
}

export async function fetchAdminLandingMarquee(token: string): Promise<LandingMarqueeConfigDTO> {
  const res = await fetch('/api/admin/marquee', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load scrolling marquee.');
  return data.marquee;
}

export async function saveAdminLandingMarqueeApi(
  token: string,
  payload: LandingMarqueeConfigDTO
): Promise<LandingMarqueeConfigDTO> {
  const res = await fetch('/api/admin/marquee', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save scrolling marquee.');
  return data.marquee;
}

export async function restoreAdminLandingMarqueeApi(token: string): Promise<LandingMarqueeConfigDTO> {
  const res = await fetch('/api/admin/marquee/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default scrolling marquee.');
  return data.marquee;
}

export async function fetchAdminLandingStack(token: string): Promise<LandingStackConfigDTO> {
  const res = await fetch('/api/admin/stack', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load stack showcase cards.');
  return data.stack;
}

export async function saveAdminLandingStackApi(
  token: string,
  payload: LandingStackConfigDTO
): Promise<LandingStackConfigDTO> {
  const res = await fetch('/api/admin/stack', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save stack showcase cards.');
  return data.stack;
}

export async function restoreAdminLandingStackApi(token: string): Promise<LandingStackConfigDTO> {
  const res = await fetch('/api/admin/stack/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to restore default stack showcase cards.');
  return data.stack;
}

export async function fetchAdminStackLogos(token: string): Promise<StackStudioLogosConfigDTO> {
  const res = await fetch('/api/admin/stack-logos', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load Stack Studio custom logos.');
  return (
    data.logos ?? {
      stackLogos: {},
      databaseLogos: {},
      updatedBy: null,
      updatedAt: null,
    }
  );
}

export async function saveAdminStackLogosApi(
  token: string,
  payload: Pick<StackStudioLogosConfigDTO, 'stackLogos' | 'databaseLogos'>
): Promise<StackStudioLogosConfigDTO> {
  const res = await fetch('/api/admin/stack-logos', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to save Stack Studio logos.');
  return data.logos;
}

export async function resetAdminStackLogosApi(token: string): Promise<StackStudioLogosConfigDTO> {
  const res = await fetch('/api/admin/stack-logos/reset', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to reset Stack Studio logos.');
  return data.logos;
}

export async function fetchAdminEmailCenter(token: string): Promise<AdminEmailCenterDataDTO> {
  const res = await fetch('/api/admin/email-center', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load email notification center.');
  return data;
}

export async function updateAdminEmailBranding(
  token: string,
  payload: Partial<EmailBrandingConfigDTO>
): Promise<EmailBrandingConfigDTO> {
  const res = await fetch('/api/admin/email-center/branding', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update social media & email branding.');
  return data.branding;
}

export async function uploadAdminEmailImage(
  token: string,
  payload: { dataUrl: string; mimeType?: string }
): Promise<{ assetId: string; url: string }> {
  const res = await fetch('/api/admin/email-center/upload-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload notification image.');
  return data;
}

export async function sendAdminManualEmail(
  token: string,
  payload: {
    subject: string;
    heading?: string;
    messageBody: string;
    recipientMode: 'all' | 'selected';
    recipientEmails: string[];
    imageUrl?: string;
    ctaLabel?: string;
    ctaUrl?: string;
  }
): Promise<{
  ok: boolean;
  record: EmailCampaignRecordDTO;
  campaigns: EmailCampaignRecordDTO[];
  errors: string[];
}> {
  const res = await fetch('/api/admin/email-center/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to dispatch notification email.');
  return data;
}

export async function fetchAdminInAppNotifications(
  token: string
): Promise<AdminNotificationsOverviewDTO> {
  const res = await fetch('/api/admin/in-app-notifications', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load in-app notifications.');
  return {
    soundSettings: data.soundSettings,
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
    users: Array.isArray(data.users) ? data.users : [],
  };
}

export async function updateAdminNotificationSoundApi(
  token: string,
  soundEnabled: boolean
): Promise<NotificationSoundSettingsDTO> {
  const res = await fetch('/api/admin/in-app-notifications/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ soundEnabled }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update sound setting.');
  return data.soundSettings;
}

export async function uploadAdminNotificationImageApi(
  token: string,
  payload: { dataUrl: string; mimeType?: string; fileName?: string }
): Promise<{ assetId: string; url: string }> {
  const res = await fetch('/api/admin/in-app-notifications/upload-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload notification image.');
  return data;
}

export async function uploadAdminNotificationRingtoneApi(
  token: string,
  payload: { dataUrl: string; mimeType?: string; fileName?: string }
): Promise<NotificationSoundSettingsDTO> {
  const res = await fetch('/api/admin/in-app-notifications/upload-ringtone', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload ringtone.');
  return data.soundSettings;
}

export async function removeAdminNotificationRingtoneApi(
  token: string
): Promise<NotificationSoundSettingsDTO> {
  const res = await fetch('/api/admin/in-app-notifications/ringtone', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove ringtone.');
  return data.soundSettings;
}

export async function sendAdminInAppNotificationApi(
  token: string,
  payload: {
    title: string;
    message: string;
    imageUrl?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    targetMode: 'all' | 'selected';
    targetUids?: string[];
  }
): Promise<AdminNotificationsOverviewDTO & { record: AdminNotificationRecordDTO }> {
  const res = await fetch('/api/admin/in-app-notifications/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to send in-app notification.');
  return data;
}

export async function deleteAdminInAppNotificationApi(
  token: string,
  id: string
): Promise<AdminNotificationsOverviewDTO> {
  const res = await fetch(`/api/admin/in-app-notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete notification.');
  return {
    soundSettings: data.soundSettings,
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
    users: Array.isArray(data.users) ? data.users : [],
  };
}



