export type ExecutiveTimeframe = 'daily' | 'weekly' | 'monthly' | 'yearly';

async function enterpriseFetch<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`/api/admin/enterprise${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface ExecutiveDashboardDTO {
  enterpriseRole: string;
  timeframe: ExecutiveTimeframe;
  kpis: {
    totalUsers: number;
    activeToday: number;
    weeklyActive: number;
    monthlyActive: number;
    newRegistrations: number;
    googleRegistrations: number;
    emailRegistrations: number;
    totalProjects: number;
    totalWebsites: number;
    totalApplications: number;
    publishedProjects: number;
    activeSubscriptions: number;
    mrrUsd: number;
    completedTransactionsCount: number;
    revenueByCurrency: Record<string, number>;
    aiTotalCalls: number;
    aiFailedCalls: number;
    aiTotalTokens: number;
    aiEstimatedCostUsd: number;
    costLabel: string;
    openSupportTickets: number;
  };
  serverHealth: {
    status: 'healthy' | 'degraded' | 'critical';
    databaseConnected: boolean;
    uptimeSec: number;
    memoryUsedPct: number;
    loadAvg1m: number;
    cpuCount: number;
  };
  series: Array<{
    label: string;
    newUsers: number;
    newProjects: number;
    aiCalls: number;
    aiCostUsd: number;
  }>;
  alerts: Array<{
    id: string;
    category: string;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    description: string;
    acknowledged: boolean;
    createdAt: string;
  }>;
  recentActivities: Array<{
    id: number;
    actorEmail: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    createdAt: string;
  }>;
}

export function fetchExecutiveDashboard(token: string, timeframe: ExecutiveTimeframe) {
  return enterpriseFetch<ExecutiveDashboardDTO>(token, `/executive?timeframe=${encodeURIComponent(timeframe)}`);
}

export function acknowledgeEnterpriseAlert(token: string, alertId: string) {
  return enterpriseFetch<{ ok: boolean }>(token, `/alerts/${encodeURIComponent(alertId)}/ack`, {
    method: 'POST',
  });
}

export interface UserIntelRow {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  workspaceName: string;
  region: string;
  planTier: string;
  status: string;
  role: string;
  creditsBalance: number;
  registrationMethod: string;
  authProviders: string[];
  emailVerified: boolean;
  lastIpMasked: string;
  countryCode: string | null;
  countryName: string | null;
  city: string | null;
  deviceCategory: string;
  os: string;
  browser: string;
  projectsCreated: number;
  publishedSites: number;
  aiRequests: number;
  estimatedStorageFiles: number;
  createdAt: string | null;
  lastActiveAt: string | null;
}

export function fetchUsersIntelligence(
  token: string,
  params: {
    search?: string;
    status?: string;
    provider?: string;
    country?: string;
    from?: string;
    to?: string;
    page?: number;
  }
) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.provider && params.provider !== 'all') qs.set('provider', params.provider);
  if (params.country && params.country !== 'all') qs.set('country', params.country);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.page) qs.set('page', String(params.page));
  return enterpriseFetch<{
    total: number;
    page: number;
    pageSize: number;
    privacyNote: string;
    users: UserIntelRow[];
  }>(token, `/users-intelligence?${qs.toString()}`);
}

export function fetchUserIntelligenceDetail(token: string, uid: string) {
  return enterpriseFetch<{
    identity: {
      id: number;
      uid: string;
      fullName: string;
      email: string;
      workspaceName: string;
      region: string;
      status: string;
      planTier: string;
      creditsBalance: number;
      monthlyCreditsLimit: number;
      topUpCredits: number;
      role: string;
      authProviders: string[];
      emailVerified: boolean;
      createdAt: string | null;
      lastActiveAt: string | null;
    };
    deviceHistory: Array<{
      id: number;
      eventType: string;
      severity: string;
      ipMasked: string;
      countryName: string | null;
      region: string | null;
      city: string | null;
      deviceCategory: string | null;
      os: string | null;
      browser: string | null;
      createdAt: string;
    }>;
    projects: Array<{ projectId: string; name: string; filesCount: number; publishedAt: string | null; createdAt: string }>;
    deployments: Array<{ slug: string; title: string; status: string; visitsCount: number; publishedAt: string }>;
    subscriptions: Array<{ id: number; provider: string; currency: string; amount: number; planTier: string; status: string; reference: string; createdAt: string }>;
    aiUsage: {
      recentRequests: number;
      estimatedCostUsd: number;
      items: Array<{ id: number; provider: string; model: string; status: string; totalTokens: number; latencyMs: number; estimatedCostUsd: number; createdAt: string }>;
    };
    activeSessions: Array<{ id: number; role: string; authMethod: string; ipMasked: string; revoked: boolean; expiresAt: string; createdAt: string | null }>;
    privacyNote: string;
  }>(token, `/users-intelligence/${encodeURIComponent(uid)}`);
}

export function revokeUserSessionsApi(token: string, uid: string) {
  return enterpriseFetch<{ ok: boolean; revokedCount: number }>(
    token,
    `/users-intelligence/${encodeURIComponent(uid)}/revoke-sessions`,
    { method: 'POST' }
  );
}

export interface GlobalMapCountryRow {
  code: string;
  name: string;
  visits: number;
  uniqueVisitors: number;
  sharePct: number;
  lastActivityAt?: string | null;
}

export interface GlobalMapCityRow {
  countryCode: string;
  countryName: string;
  city: string;
  events: number;
  uniqueUsers: number;
  lastActivityAt?: string | null;
}

export interface GlobalMapConfigDTO {
  ok: boolean;
  hasArcGisKey: boolean;
  provider: 'arcgis_authenticated_proxy' | 'esri_public_raster';
  maxNativeZoom: number;
  maxZoom: number;
}

export function fetchGlobalMapData(token: string) {
  return enterpriseFetch<{
    totalCountries: number;
    totalEvents: number;
    totalRegisteredUsers: number;
    countries: GlobalMapCountryRow[];
    cities?: GlobalMapCityRow[];
    userRegions: Array<{ region: string; count: number }>;
    recent30dEvents: number;
    disclaimer: string;
  }>(token, '/global-map');
}

export function fetchGlobalMapConfig(token: string) {
  return enterpriseFetch<GlobalMapConfigDTO>(token, '/map-config');
}

export function fetchAiOpsData(token: string) {
  return enterpriseFetch<{
    costDisclaimer: string;
    systemSettings: {
      activeModel: string;
      fallbackModel: string;
      architectModel: string;
      coderModel: string;
      debuggerModel: string;
      maxTokensPerRequest: number;
      maintenanceMode: boolean;
    } | null;
    budget: {
      monthlyBudgetUsd: number;
      alertThresholdPct: number;
      perUserDailyLimit: number;
      requestTimeoutMs: number;
      disabledModels: string[];
      fallbackOrder: string[];
      providerPricing: Record<string, { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }>;
    };
    summary: {
      totalRecordedCalls: number;
      dailySpendUsd: number;
      monthlySpendUsd: number;
      failedGenerationCostUsd: number;
      forecastedMonthlyUsd: number;
      budgetUsedPct: number;
    };
    providers: Array<{
      id: string;
      name: string;
      configured: boolean;
      status: string;
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
      avgLatencyMs: number;
      totalTokens: number;
      estimatedCostUsd: number;
    }>;
    models: Array<{
      provider: string;
      model: string;
      calls: number;
      failed: number;
      avgLatencyMs: number;
      tokens: number;
      estimatedCostUsd: number;
    }>;
    topUsersByCost: Array<{ userUid: string; calls: number; tokens: number; estimatedCostUsd: number }>;
    topProjectsByCost: Array<{ projectId: string; calls: number; tokens: number; estimatedCostUsd: number }>;
    errorLogs: Array<{ id: number; provider: string; model: string; errorMessage: string; latencyMs: number; createdAt: string }>;
    recentHistory: Array<{
      id: number;
      provider: string;
      model: string;
      agentRole: string;
      requestType: string;
      status: string;
      latencyMs: number;
      totalTokens: number;
      estimatedCostUsd: number;
      createdAt: string;
    }>;
  }>(token, '/ai-ops');
}

export function saveAiBudgetApi(
  token: string,
  payload: {
    monthlyBudgetUsd: number;
    alertThresholdPct: number;
    perUserDailyLimit: number;
    requestTimeoutMs: number;
    disabledModels?: string[];
  }
) {
  return enterpriseFetch<{ ok: boolean }>(token, '/ai-budget', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchSecurityCenterData(token: string) {
  return enterpriseFetch<{
    summary: {
      totalEvents: number;
      failedLogins: number;
      highRiskEvents: number;
      rateLimitAlerts: number;
      activeAdminSessions: number;
      twoFactorConfiguredCount: number;
    };
    events: Array<{
      id: number;
      userUid: string | null;
      email: string | null;
      eventType: string;
      severity: string;
      riskScore: number;
      ipMasked: string;
      countryName: string | null;
      city: string | null;
      deviceCategory: string | null;
      os: string | null;
      browser: string | null;
      status: string;
      createdAt: string;
    }>;
    activeSessions: Array<{
      id: number;
      userUid: string;
      role: string;
      authMethod: string;
      ipMasked: string;
      expiresAt: string;
      createdAt: string | null;
    }>;
    twoFactorAccounts: Array<{ username: string; ownerEmail: string; twoFactorEnabled: boolean }>;
    auditTimeline: Array<{
      id: number;
      actorEmail: string;
      actorRole: string;
      action: string;
      targetType: string;
      targetId: string;
      ipMasked: string;
      createdAt: string;
    }>;
    rbacMatrix: Record<string, { label: string; description: string; permissions: string[] }>;
    adminTeam: Array<{ uid: string; email: string; fullName: string; baseRole: string; enterpriseRole: string }>;
    lockdown?: {
      lockdownEnabled: boolean;
      lockdownReason: string;
      lockdownStartedBy: string | null;
      lockdownStartedAt: string | null;
      updatedAt: string | null;
    };
    delegatablePermissions?: Array<{
      key: string;
      label: string;
      description: string;
    }>;
    customPermissionsByUid?: Record<string, string[]>;
  }>(token, '/security-center');
}

export function toggleEmergencyLockdownApi(
  token: string,
  payload: { enabled: boolean; reason?: string }
) {
  return enterpriseFetch<{
    ok: boolean;
    lockdown: {
      lockdownEnabled: boolean;
      lockdownReason: string;
      lockdownStartedBy: string | null;
      lockdownStartedAt: string | null;
      updatedAt: string | null;
    };
    revokedSessions: number;
  }>(token, '/security/lockdown', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function saveCustomPermissionsApi(
  token: string,
  uid: string,
  permissions: string[]
) {
  return enterpriseFetch<{ ok: boolean; userUid: string; permissions: string[] }>(
    token,
    `/rbac/${encodeURIComponent(uid)}/permissions`,
    {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    }
  );
}

export function revokeAdminSessionByIdApi(token: string, sessionId: number) {
  return enterpriseFetch<{ ok: boolean; sessionId: number }>(
    token,
    `/sessions/${sessionId}/revoke`,
    { method: 'POST' }
  );
}

export function resolveSecurityEventApi(token: string, id: number) {
  return enterpriseFetch<{ ok: boolean }>(token, `/security-events/${id}/resolve`, {
    method: 'PATCH',
  });
}

export function assignEnterpriseRoleApi(token: string, uid: string, enterpriseRole: string) {
  return enterpriseFetch<{ ok: boolean }>(token, `/rbac/${encodeURIComponent(uid)}`, {
    method: 'PUT',
    body: JSON.stringify({ enterpriseRole }),
  });
}

export function fetchSystemHealthData(token: string) {
  return enterpriseFetch<{
    server: {
      hostname: string;
      platform: string;
      nodeVersion: string;
      uptimeSec: number;
      osUptimeSec: number;
      cpuCores: number;
      loadAvg1m: number;
      loadAvg5m: number;
      loadAvg15m: number;
      memoryTotalMb: number;
      memoryUsedMb: number;
      memoryUsedPct: number;
      processRssMb: number;
      processHeapUsedMb: number;
    };
    database: {
      connected: boolean;
      latencyMs: number;
      error: string | null;
      counts: {
        users: number;
        projects: number;
        deployments: number;
        payments: number;
        analyticsEvents: number;
        aiUsageLogs: number;
      };
    };
    deploymentHealth: { sampledRuns: number; failedRuns: number; errorRatePct: number };
    backups: Array<{
      id: string;
      backupType: string;
      status: string;
      sizeBytes: number;
      retentionDays: number;
      notes: string;
      initiatedBy: string;
      createdAt: string;
      completedAt: string | null;
    }>;
    announcements: Array<{
      id: string;
      title: string;
      body: string;
      severity: string;
      isActive: boolean;
      showBanner: boolean;
      createdBy: string;
      createdAt: string;
    }>;
    featureFlags: Array<{
      key: string;
      label: string;
      description: string;
      category: string;
      enabled: boolean;
      updatedBy: string | null;
      updatedAt: string;
    }>;
  }>(token, '/system-health');
}

export function createBackupSnapshotApi(token: string, notes: string) {
  return enterpriseFetch<{ ok: boolean }>(token, '/backups/snapshot', {
    method: 'POST',
    body: JSON.stringify({ confirmed: true, notes }),
  });
}

export function createAnnouncementApi(
  token: string,
  payload: { title: string; body: string; severity: string; showBanner: boolean }
) {
  return enterpriseFetch<{ ok: boolean }>(token, '/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteAnnouncementApi(token: string, id: string) {
  return enterpriseFetch<{ ok: boolean }>(token, `/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function upsertFeatureFlagApi(
  token: string,
  payload: { key: string; label: string; description: string; category: string; enabled: boolean }
) {
  return enterpriseFetch<{ ok: boolean }>(token, '/feature-flags', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchSupportTicketsApi(token: string) {
  return enterpriseFetch<{
    stats: {
      total: number;
      open: number;
      inProgress: number;
      resolved: number;
      avgCsat: number | null;
      ratedCount: number;
    };
    tickets: Array<{
      id: string;
      userUid: string;
      userEmail: string;
      userName: string;
      category: string;
      priority: string;
      status: string;
      subject: string;
      description: string;
      assignedTo: string | null;
      rating: number | null;
      createdAt: string;
      updatedAt: string;
      messages: Array<{ id: string; senderEmail: string; senderRole: string; message: string; createdAt: string }>;
    }>;
  }>(token, '/support/tickets');
}

export function updateSupportTicketApi(
  token: string,
  id: string,
  payload: { status?: string; priority?: string }
) {
  return enterpriseFetch<{ ok: boolean }>(token, `/support/tickets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function replySupportTicketApi(token: string, id: string, message: string) {
  return enterpriseFetch<{ ok: boolean }>(token, `/support/tickets/${encodeURIComponent(id)}/reply`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function fetchCouponsApi(token: string) {
  return enterpriseFetch<{
    coupons: Array<{
      id: number;
      code: string;
      description: string;
      discountType: string;
      discountValue: number;
      maxUses: number;
      usedCount: number;
      isActive: boolean;
      createdBy: string;
      createdAt: string;
    }>;
  }>(token, '/coupons');
}

export function createCouponApi(
  token: string,
  payload: { code: string; description: string; discountType: string; discountValue: number; maxUses: number }
) {
  return enterpriseFetch<{ ok: boolean }>(token, '/coupons', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleCouponApi(token: string, id: number, isActive: boolean) {
  return enterpriseFetch<{ ok: boolean }>(token, `/coupons/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export interface AiAssistantStatusDTO {
  aiConnected: boolean;
  configuredProviders: Array<{
    id: 'gemini' | 'openrouter' | 'deepseek' | 'groq';
    name: string;
    configured: boolean;
    model: string;
  }>;
  activeModel: string;
  fallbackModel: string;
  maintenanceMode: boolean;
}

export function fetchAiAdminAssistantStatus(token: string) {
  return enterpriseFetch<AiAssistantStatusDTO>(token, '/assistant/status');
}

export function askAiAdminAssistantApi(
  token: string,
  question: string,
  history?: Array<{ role: 'admin' | 'assistant'; text: string }>
) {
  return enterpriseFetch<{
    answer: string;
    citations: Array<{ label: string; value: string }>;
    generatedAt: string;
    requiresConfirmation?: boolean;
    dataSource: string;
    aiConnected?: boolean;
    providerUsed?: string;
    modelUsed?: string;
    fallbackNote?: string;
  }>(token, '/assistant/ask', {
    method: 'POST',
    body: JSON.stringify({ question, history }),
  });
}

export function checkSslTxtRecordApi(token: string, domain: string) {
  return enterpriseFetch<{
    recordName: string;
    found: boolean;
    values: string[];
    error?: string;
  }>(token, '/ssl/check-txt', {
    method: 'POST',
    body: JSON.stringify({ domain }),
  });
}
