import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import os from 'node:os';
import { desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { checkDatabaseHealth, withRlsContext } from '../../../db/index.ts';
import {
  adminAlertStates,
  adminCredentials,
  adminSessions,
  aiBudgetSettings,
  aiSystemSettings,
  aiUsageLogs,
  analyticsEvents,
  auditLogs,
  databaseBackupLogs,
  deploymentRuns,
  discountCoupons,
  enterpriseRoleProfiles,
  paymentTransactions,
  planConfigs,
  platformAnnouncements,
  platformFeatureFlags,
  publishedDeployments,
  securityEvents,
  supportTicketMessages,
  supportTickets,
  userAuthAccounts,
  userProjects,
  userRoles,
  users,
} from '../../../db/schema.ts';
import {
  DEFAULT_MODEL_PRICING_USD_PER_1M,
  isValidPublicHostname,
  maskIpAddress,
} from './enterpriseTelemetryService.ts';
import { getEffectiveGeminiRuntimeConfig } from './platformCatalogService.ts';
import { maskEmailAddress } from '../nextsmsService.ts';

export type ExecutiveTimeframe = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type EnterpriseRoleKey =
  | 'super_admin'
  | 'system_admin'
  | 'support_admin'
  | 'finance_admin'
  | 'read_only_analyst';

export const ENTERPRISE_ROLE_MATRIX: Record<
  EnterpriseRoleKey,
  { label: string; description: string; permissions: string[] }
> = {
  super_admin: {
    label: 'Super Administrator',
    description: 'Full unrestricted control over platform, security, billing, backups, and RBAC.',
    permissions: ['*'],
  },
  system_admin: {
    label: 'System Administrator',
    description: 'Infrastructure, AI models, deployments, domains, announcements, and feature flags.',
    permissions: ['overview', 'analytics', 'ai_ops', 'deployments', 'server', 'security_read', 'config', 'users_read'],
  },
  support_admin: {
    label: 'Support Administrator',
    description: 'User assistance, ticket responses, account status moderation, and notifications.',
    permissions: ['overview', 'users_read', 'support', 'notifications', 'security_read'],
  },
  finance_admin: {
    label: 'Finance Administrator',
    description: 'Revenue, subscriptions, transactions, coupons, and AI cost budgets.',
    permissions: ['overview', 'analytics', 'revenue', 'coupons', 'ai_cost'],
  },
  read_only_analyst: {
    label: 'Read-Only Analyst',
    description: 'Read-only access to dashboards, analytics, and reports without mutation authority.',
    permissions: ['overview', 'analytics', 'map', 'ai_cost_read', 'reports_read'],
  },
};

function getTimeframeStart(tf: ExecutiveTimeframe): Date {
  const now = new Date();
  if (tf === 'daily') return new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (tf === 'weekly') return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  if (tf === 'yearly') return new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
}

export async function resolveEnterpriseRoleForAdmin(
  uid: string,
  baseRole: string
): Promise<EnterpriseRoleKey> {
  if (baseRole === 'super_admin') return 'super_admin';
  try {
    const profile = await withRlsContext(uid, baseRole, async (tx) => {
      const rows = await tx
        .select({ enterpriseRole: enterpriseRoleProfiles.enterpriseRole })
        .from(enterpriseRoleProfiles)
        .where(eq(enterpriseRoleProfiles.userUid, uid));
      return rows[0]?.enterpriseRole;
    });
    if (profile && profile in ENTERPRISE_ROLE_MATRIX) {
      return profile as EnterpriseRoleKey;
    }
  } catch {
    // Fallback cleanly to base role mapping
  }
  if (baseRole === 'admin') return 'system_admin';
  if (baseRole === 'support') return 'support_admin';
  return 'read_only_analyst';
}

export async function getExecutiveDashboardData(
  adminUid: string,
  adminRole: string,
  timeframe: ExecutiveTimeframe = 'monthly'
) {
  const start = getTimeframeStart(timeframe);
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const dbHealth = await checkDatabaseHealth();

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const allUsers = await tx.select().from(users);
    const allAuth = await tx.select({
      uid: userAuthAccounts.uid,
      authProvidersJson: userAuthAccounts.authProvidersJson,
      emailVerified: userAuthAccounts.emailVerified,
      createdAt: userAuthAccounts.createdAt,
    }).from(userAuthAccounts);
    const allProjects = await tx.select({
      projectId: userProjects.projectId,
      name: userProjects.name,
      ownerUid: userProjects.ownerUid,
      templateId: userProjects.templateId,
      publishedAt: userProjects.publishedAt,
      createdAt: userProjects.createdAt,
    }).from(userProjects);
    const allDeployments = await tx.select({
      slug: publishedDeployments.slug,
      title: publishedDeployments.title,
      status: publishedDeployments.status,
      framework: publishedDeployments.framework,
      visitsCount: publishedDeployments.visitsCount,
      publishedAt: publishedDeployments.publishedAt,
    }).from(publishedDeployments);
    const allPlans = await tx.select().from(planConfigs);
    const allPayments = await tx.select().from(paymentTransactions);
    const allAiLogs = await tx.select().from(aiUsageLogs).where(gte(aiUsageLogs.createdAt, start));
    const budgetRows = await tx.select().from(aiBudgetSettings).limit(1);
    const recentAudits = await tx.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(12);
    const recentSecurity = await tx.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(20);
    const openTicketsRows = await tx.select({ id: supportTickets.id, status: supportTickets.status }).from(supportTickets);
    const alertStatesRows = await tx.select().from(adminAlertStates);

    const activeToday = allUsers.filter((u) => u.lastActiveAt && new Date(u.lastActiveAt) >= dayAgo).length;
    const weeklyActive = allUsers.filter((u) => u.lastActiveAt && new Date(u.lastActiveAt) >= weekAgo).length;
    const monthlyActive = allUsers.filter((u) => u.lastActiveAt && new Date(u.lastActiveAt) >= monthAgo).length;
    const newRegistrations = allUsers.filter((u) => u.createdAt && new Date(u.createdAt) >= start).length;

    const googleRegistrations = allAuth.filter((a) =>
      Array.isArray(a.authProvidersJson) && a.authProvidersJson.includes('google')
    ).length;
    const emailRegistrations = Math.max(0, allUsers.length - googleRegistrations);

    const priceByPlan = new Map(allPlans.map((p) => [(p.name || '').toLowerCase(), p.monthlyPriceUsd || 0]));
    const activeSubscriptions = allUsers.filter(
      (u) => u.status === 'active' && (u.planTier || '').toLowerCase() !== 'free'
    ).length;
    const mrrUsd = allUsers.reduce((sum, u) => sum + (priceByPlan.get((u.planTier || '').toLowerCase()) ?? 0), 0);

    const completedTxs = allPayments.filter((p) => p.status === 'completed');
    const revenueByCurrency: Record<string, number> = {};
    for (const txRow of completedTxs) {
      revenueByCurrency[txRow.currency] = (revenueByCurrency[txRow.currency] ?? 0) + txRow.amount;
    }

    const totalWebsites = allDeployments.filter((d) =>
      /static|html|website|landing|portfolio|react/i.test(d.framework || '')
    ).length;
    const totalApplications = Math.max(0, allProjects.length - totalWebsites);

    const aiTotalCalls = allAiLogs.length;
    const aiFailedCalls = allAiLogs.filter((l) => l.status === 'failed').length;
    const aiTotalTokens = allAiLogs.reduce((s, l) => s + (l.totalTokens || 0), 0);
    const aiEstimatedCostUsd =
      allAiLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;

    // Monthly AI budget alert check
    const monthlyAiCostUsd =
      allAiLogs
        .filter((l) => new Date(l.createdAt) >= startOfMonth)
        .reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
    const budget = budgetRows[0];
    const monthlyBudgetUsd = budget?.monthlyBudgetUsd ?? 200;
    const alertThresholdPct = budget?.alertThresholdPct ?? 80;

    // Time-series buckets from real records
    const bucketCount = timeframe === 'daily' ? 12 : timeframe === 'weekly' ? 7 : timeframe === 'yearly' ? 12 : 10;
    const spanMs = Math.max(1, now.getTime() - start.getTime());
    const stepMs = spanMs / bucketCount;
    const series = Array.from({ length: bucketCount }, (_, i) => {
      const bStart = new Date(start.getTime() + i * stepMs);
      const bEnd = new Date(start.getTime() + (i + 1) * stepMs);
      const newUsers = allUsers.filter(
        (u) => u.createdAt && new Date(u.createdAt) >= bStart && new Date(u.createdAt) < bEnd
      ).length;
      const newProjects = allProjects.filter(
        (p) => p.createdAt && new Date(p.createdAt) >= bStart && new Date(p.createdAt) < bEnd
      ).length;
      const aiCalls = allAiLogs.filter(
        (l) => new Date(l.createdAt) >= bStart && new Date(l.createdAt) < bEnd
      ).length;
      const aiCostUsd =
        allAiLogs
          .filter((l) => new Date(l.createdAt) >= bStart && new Date(l.createdAt) < bEnd)
          .reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;

      const label =
        timeframe === 'daily'
          ? bEnd.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
          : timeframe === 'yearly'
          ? bEnd.toLocaleDateString('en-US', { month: 'short' })
          : bEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      return {
        label,
        newUsers,
        newProjects,
        aiCalls,
        aiCostUsd: Number(aiCostUsd.toFixed(4)),
      };
    });

    // Server health snapshot
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMemPct = totalMem > 0 ? Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)) : 0;
    const loadAvg1m = os.loadavg()[0] ?? 0;
    const cpuCount = Math.max(1, os.cpus().length);
    const uptimeSec = Math.round(process.uptime());

    // Centralized actionable alerts built strictly from real live signals
    const ackedMap = new Map(alertStatesRows.map((a) => [a.alertId, a]));
    const alerts: Array<{
      id: string;
      category: 'database' | 'ai' | 'security' | 'support' | 'payments';
      severity: 'info' | 'warning' | 'critical';
      title: string;
      description: string;
      acknowledged: boolean;
      createdAt: string;
    }> = [];

    if (!dbHealth.connected) {
      alerts.push({
        id: 'db-connectivity-alert',
        category: 'database',
        severity: 'critical',
        title: 'PostgreSQL Connectivity Issue',
        description: dbHealth.error || 'Database health check failed.',
        acknowledged: ackedMap.has('db-connectivity-alert'),
        createdAt: now.toISOString(),
      });
    }
    if (monthlyBudgetUsd > 0 && (monthlyAiCostUsd / monthlyBudgetUsd) * 100 >= alertThresholdPct) {
      alerts.push({
        id: `ai-budget-${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`,
        category: 'ai',
        severity: monthlyAiCostUsd >= monthlyBudgetUsd ? 'critical' : 'warning',
        title: 'AI Monthly Budget Threshold Reached',
        description: `Estimated spend $${monthlyAiCostUsd.toFixed(2)} of $${monthlyBudgetUsd} budget (${Math.round((monthlyAiCostUsd / monthlyBudgetUsd) * 100)}%).`,
        acknowledged: ackedMap.has(`ai-budget-${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`),
        createdAt: now.toISOString(),
      });
    }
    const openTickets = openTicketsRows.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
    if (openTickets > 0) {
      alerts.push({
        id: 'open-support-tickets',
        category: 'support',
        severity: openTickets >= 5 ? 'warning' : 'info',
        title: `${openTickets} Open Support Ticket${openTickets === 1 ? '' : 's'}`,
        description: 'Customer requests are waiting for review in the Support Center.',
        acknowledged: ackedMap.has('open-support-tickets'),
        createdAt: now.toISOString(),
      });
    }
    const flaggedSec = recentSecurity.filter((s) => s.severity === 'high' || s.severity === 'critical');
    if (flaggedSec.length > 0) {
      alerts.push({
        id: 'flagged-security-events',
        category: 'security',
        severity: flaggedSec.some((s) => s.severity === 'critical') ? 'critical' : 'warning',
        title: `${flaggedSec.length} High-Risk Security Event${flaggedSec.length === 1 ? '' : 's'}`,
        description: 'Review failed logins, rate-limit events, or suspicious activity in Security Ops.',
        acknowledged: ackedMap.has('flagged-security-events'),
        createdAt: flaggedSec[0].createdAt.toISOString(),
      });
    }
    const failedPayments = allPayments.filter((p) => p.status === 'failed').length;
    if (failedPayments > 0) {
      alerts.push({
        id: 'failed-payments-alert',
        category: 'payments',
        severity: 'warning',
        title: `${failedPayments} Failed Payment Record${failedPayments === 1 ? '' : 's'}`,
        description: 'Check Selvix Treasury for failed transaction details.',
        acknowledged: ackedMap.has('failed-payments-alert'),
        createdAt: now.toISOString(),
      });
    }

    return {
      timeframe,
      kpis: {
        totalUsers: allUsers.length,
        activeToday,
        weeklyActive,
        monthlyActive,
        newRegistrations,
        googleRegistrations,
        emailRegistrations,
        totalProjects: allProjects.length,
        totalWebsites,
        totalApplications,
        publishedProjects: allDeployments.length,
        activeSubscriptions,
        mrrUsd,
        completedTransactionsCount: completedTxs.length,
        revenueByCurrency,
        aiTotalCalls,
        aiFailedCalls,
        aiTotalTokens,
        aiEstimatedCostUsd: Number(aiEstimatedCostUsd.toFixed(4)),
        costLabel: 'estimate',
        openSupportTickets: openTickets,
      },
      serverHealth: {
        status: dbHealth.connected ? (usedMemPct > 90 ? 'degraded' : 'healthy') : 'critical',
        databaseConnected: dbHealth.connected,
        uptimeSec,
        memoryUsedPct: usedMemPct,
        loadAvg1m: Number(loadAvg1m.toFixed(2)),
        cpuCount,
      },
      series,
      alerts,
      recentActivities: recentAudits.map((a) => ({
        id: a.id,
        actorEmail: a.actorEmail,
        actorRole: a.actorRole,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  });
}

export async function getUserIntelligenceList(
  adminUid: string,
  adminRole: string,
  filters: {
    search?: string;
    status?: string;
    provider?: string;
    country?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  }
) {
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(filters.pageSize ?? 25)));
  const search = (filters.search || '').trim().toLowerCase();

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const allUsers = await tx.select().from(users).orderBy(desc(users.createdAt));
    const allAuth = await tx.select({
      uid: userAuthAccounts.uid,
      authProvidersJson: userAuthAccounts.authProvidersJson,
      emailVerified: userAuthAccounts.emailVerified,
      createdAt: userAuthAccounts.createdAt,
    }).from(userAuthAccounts);
    const allRoles = await tx.select().from(userRoles);
    const allProjects = await tx.select({ ownerUid: userProjects.ownerUid, filesCount: userProjects.filesCount, publishedAt: userProjects.publishedAt }).from(userProjects);
    const allDeployments = await tx.select({ ownerUid: publishedDeployments.ownerUid }).from(publishedDeployments);
    const allSec = await tx.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(500);
    const allAi = await tx.select({ userUid: aiUsageLogs.userUid, count: sql<number>`count(*)::int` }).from(aiUsageLogs).groupBy(aiUsageLogs.userUid);

    const authByUid = new Map(allAuth.map((a) => [a.uid, a]));
    const roleByUserId = new Map(allRoles.map((r) => [r.userId, r.role]));
    const projectCounts = new Map<string, { projects: number; files: number }>();
    for (const p of allProjects) {
      const c = projectCounts.get(p.ownerUid) ?? { projects: 0, files: 0 };
      c.projects += 1;
      c.files += p.filesCount || 0;
      projectCounts.set(p.ownerUid, c);
    }
    const pubCounts = new Map<string, number>();
    for (const d of allDeployments) {
      pubCounts.set(d.ownerUid, (pubCounts.get(d.ownerUid) ?? 0) + 1);
    }
    const aiCounts = new Map(allAi.map((a) => [a.userUid || '', a.count]));
    const lastSecByUid = new Map<string, typeof allSec[number]>();
    for (const s of allSec) {
      if (s.userUid && !lastSecByUid.has(s.userUid)) {
        lastSecByUid.set(s.userUid, s);
      }
    }

    const fromDate = filters.from ? new Date(filters.from) : null;
    const toDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : null;

    const enriched = allUsers.map((u) => {
      const auth = authByUid.get(u.uid);
      const providers = Array.isArray(auth?.authProvidersJson) && auth.authProvidersJson.length > 0
        ? auth.authProvidersJson
        : ['email'];
      const registrationMethod = providers.includes('google') ? 'google_oauth' : 'email_password';
      const sec = lastSecByUid.get(u.uid);
      const pStats = projectCounts.get(u.uid) ?? { projects: 0, files: 0 };
      return {
        id: u.id,
        uid: u.uid,
        fullName: u.fullName,
        email: u.email,
        workspaceName: u.workspaceName,
        region: u.region,
        planTier: u.planTier,
        status: u.status,
        role: roleByUserId.get(u.id) ?? 'user',
        creditsBalance: u.creditsBalance,
        registrationMethod,
        authProviders: providers,
        emailVerified: Boolean(auth?.emailVerified),
        lastIpMasked: maskIpAddress(sec?.ipAddress),
        countryCode: sec?.countryCode || null,
        countryName: sec?.countryName || null,
        city: sec?.city || null,
        deviceCategory: sec?.deviceCategory || 'Unknown',
        os: sec?.os || 'Unknown',
        browser: sec?.browser || 'Unknown',
        projectsCreated: pStats.projects,
        publishedSites: pubCounts.get(u.uid) ?? 0,
        aiRequests: aiCounts.get(u.uid) ?? 0,
        estimatedStorageFiles: pStats.files,
        createdAt: u.createdAt ? u.createdAt.toISOString() : null,
        lastActiveAt: u.lastActiveAt ? u.lastActiveAt.toISOString() : null,
      };
    });

    const filtered = enriched.filter((u) => {
      if (search && !(`${u.fullName} ${u.email} ${u.uid} ${u.countryName || ''}`.toLowerCase().includes(search))) {
        return false;
      }
      if (filters.status && filters.status !== 'all' && u.status !== filters.status) return false;
      if (filters.provider && filters.provider !== 'all' && u.registrationMethod !== filters.provider) return false;
      if (filters.country && filters.country !== 'all') {
        const c = (u.countryCode || u.region || '').toLowerCase();
        if (!c.includes(filters.country.toLowerCase())) return false;
      }
      if (fromDate && !Number.isNaN(fromDate.getTime()) && u.createdAt && new Date(u.createdAt) < fromDate) {
        return false;
      }
      if (toDate && !Number.isNaN(toDate.getTime()) && u.createdAt && new Date(u.createdAt) > toDate) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const startIdx = (page - 1) * pageSize;
    return {
      total,
      page,
      pageSize,
      privacyNote: 'IP addresses are masked in analytics lists. Approximate geolocation is derived from request metadata and is never a verified physical location.',
      users: filtered.slice(startIdx, startIdx + pageSize),
    };
  });
}

export async function getUserIntelligenceDetail(
  adminUid: string,
  adminRole: string,
  targetUid: string
) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const userRows = await tx.select().from(users).where(eq(users.uid, targetUid));
    const u = userRows[0];
    if (!u) return null;

    const authRows = await tx.select({
      uid: userAuthAccounts.uid,
      authProvidersJson: userAuthAccounts.authProvidersJson,
      emailVerified: userAuthAccounts.emailVerified,
      createdAt: userAuthAccounts.createdAt,
    }).from(userAuthAccounts).where(eq(userAuthAccounts.uid, targetUid));
    const roleRows = await tx.select().from(userRoles).where(eq(userRoles.userId, u.id));
    const projRows = await tx.select({
      projectId: userProjects.projectId,
      name: userProjects.name,
      filesCount: userProjects.filesCount,
      publishedAt: userProjects.publishedAt,
      createdAt: userProjects.createdAt,
      updatedAt: userProjects.updatedAt,
    }).from(userProjects).where(eq(userProjects.ownerUid, targetUid)).orderBy(desc(userProjects.updatedAt));
    const depRows = await tx.select({
      slug: publishedDeployments.slug,
      title: publishedDeployments.title,
      status: publishedDeployments.status,
      visitsCount: publishedDeployments.visitsCount,
      publishedAt: publishedDeployments.publishedAt,
    }).from(publishedDeployments).where(eq(publishedDeployments.ownerUid, targetUid));
    const txRows = await tx.select().from(paymentTransactions).where(eq(paymentTransactions.userUid, targetUid)).orderBy(desc(paymentTransactions.createdAt));
    const secRows = await tx.select().from(securityEvents).where(eq(securityEvents.userUid, targetUid)).orderBy(desc(securityEvents.createdAt)).limit(30);
    const aiRows = await tx.select().from(aiUsageLogs).where(eq(aiUsageLogs.userUid, targetUid)).orderBy(desc(aiUsageLogs.createdAt)).limit(30);
    const sessRows = await tx.select({
      id: adminSessions.id,
      role: adminSessions.role,
      authMethod: adminSessions.authMethod,
      ipAddress: adminSessions.ipAddress,
      expiresAt: adminSessions.expiresAt,
      revokedAt: adminSessions.revokedAt,
      createdAt: adminSessions.createdAt,
    }).from(adminSessions).where(eq(adminSessions.userUid, targetUid)).orderBy(desc(adminSessions.createdAt)).limit(10);

    const auth = authRows[0];
    const totalAiCostUsd = aiRows.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;

    return {
      identity: {
        id: u.id,
        uid: u.uid,
        fullName: u.fullName,
        email: u.email,
        workspaceName: u.workspaceName,
        region: u.region,
        status: u.status,
        planTier: u.planTier,
        creditsBalance: u.creditsBalance,
        monthlyCreditsLimit: u.monthlyCreditsLimit,
        topUpCredits: u.topUpCredits,
        role: roleRows[0]?.role ?? 'user',
        authProviders: auth?.authProvidersJson ?? ['email'],
        emailVerified: Boolean(auth?.emailVerified),
        createdAt: u.createdAt?.toISOString() ?? null,
        lastActiveAt: u.lastActiveAt?.toISOString() ?? null,
      },
      deviceHistory: secRows.map((s) => ({
        id: s.id,
        eventType: s.eventType,
        severity: s.severity,
        ipMasked: maskIpAddress(s.ipAddress),
        countryName: s.countryName,
        region: s.region,
        city: s.city,
        deviceCategory: s.deviceCategory,
        os: s.os,
        browser: s.browser,
        userAgent: s.userAgent,
        createdAt: s.createdAt.toISOString(),
      })),
      projects: projRows.map((p) => ({
        projectId: p.projectId,
        name: p.name,
        filesCount: p.filesCount,
        publishedAt: p.publishedAt?.toISOString() ?? null,
        createdAt: p.createdAt.toISOString(),
      })),
      deployments: depRows.map((d) => ({
        slug: d.slug,
        title: d.title,
        status: d.status,
        visitsCount: d.visitsCount,
        publishedAt: d.publishedAt.toISOString(),
      })),
      subscriptions: txRows.map((t) => ({
        id: t.id,
        provider: t.provider,
        currency: t.currency,
        amount: t.amount,
        planTier: t.planTier,
        status: t.status,
        reference: t.reference,
        createdAt: t.createdAt.toISOString(),
      })),
      aiUsage: {
        recentRequests: aiRows.length,
        estimatedCostUsd: Number(totalAiCostUsd.toFixed(4)),
        items: aiRows.map((a) => ({
          id: a.id,
          provider: a.provider,
          model: a.model,
          status: a.status,
          totalTokens: a.totalTokens,
          latencyMs: a.latencyMs,
          estimatedCostUsd: Number(((a.estimatedCostMicroUsd || 0) / 1_000_000).toFixed(5)),
          createdAt: a.createdAt.toISOString(),
        })),
      },
      activeSessions: sessRows.map((s) => ({
        id: s.id,
        role: s.role,
        authMethod: s.authMethod,
        ipMasked: maskIpAddress(s.ipAddress),
        revoked: Boolean(s.revokedAt),
        expiresAt: s.expiresAt.toISOString(),
        createdAt: s.createdAt?.toISOString() ?? null,
      })),
      privacyNote:
        'IP addresses and device details are restricted to authorized administrators. Passwords and authentication tokens are never collected or displayed.',
    };
  });
}

export async function revokeUserAdminSessions(
  adminUid: string,
  adminRole: string,
  targetUid: string
): Promise<number> {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const updated = await tx
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(sql`${adminSessions.userUid} = ${targetUid} AND ${adminSessions.revokedAt} IS NULL`)
      .returning({ id: adminSessions.id });
    return updated.length;
  });
}

export async function getGlobalUserDistribution(adminUid: string, adminRole: string) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const countryEvents = await tx
      .select({
        countryCode: analyticsEvents.countryCode,
        countryName: analyticsEvents.countryName,
        visits: sql<number>`count(*)::int`,
        uniqueVisitors: sql<number>`count(distinct ${analyticsEvents.visitorHash})::int`,
        lastActivityAt: sql<string | null>`max(${analyticsEvents.createdAt})::text`,
      })
      .from(analyticsEvents)
      .groupBy(analyticsEvents.countryCode, analyticsEvents.countryName)
      .orderBy(desc(sql`count(*)`))
      .limit(100);

    const recentEvents = await tx
      .select({
        countryCode: analyticsEvents.countryCode,
        createdAt: analyticsEvents.createdAt,
      })
      .from(analyticsEvents)
      .where(gte(analyticsEvents.createdAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)));

    const cityEvents = await tx
      .select({
        countryCode: securityEvents.countryCode,
        countryName: securityEvents.countryName,
        city: securityEvents.city,
        events: sql<number>`count(*)::int`,
        uniqueUsers: sql<number>`count(distinct ${securityEvents.userUid})::int`,
        lastActivityAt: sql<string | null>`max(${securityEvents.createdAt})::text`,
      })
      .from(securityEvents)
      .where(sql`${securityEvents.city} IS NOT NULL AND btrim(${securityEvents.city}) <> ''`)
      .groupBy(securityEvents.countryCode, securityEvents.countryName, securityEvents.city)
      .orderBy(desc(sql`count(*)`))
      .limit(150);

    const allUsers = await tx.select({ region: users.region, createdAt: users.createdAt }).from(users);

    const regionsMap = new Map<string, number>();
    for (const u of allUsers) {
      const key = (u.region || 'Unspecified').trim() || 'Unspecified';
      regionsMap.set(key, (regionsMap.get(key) ?? 0) + 1);
    }

    const totalVisits = countryEvents.reduce((s, c) => s + c.visits, 0);

    return {
      totalCountries: countryEvents.length,
      totalEvents: totalVisits,
      totalRegisteredUsers: allUsers.length,
      countries: countryEvents.map((c) => ({
        code: (c.countryCode || 'XX').toUpperCase(),
        name: c.countryName || 'Unknown',
        visits: c.visits,
        uniqueVisitors: c.uniqueVisitors,
        sharePct: totalVisits > 0 ? Number(((c.visits / totalVisits) * 100).toFixed(1)) : 0,
        lastActivityAt: c.lastActivityAt || null,
      })),
      cities: cityEvents
        .filter((row) => row.city && row.city.trim().length > 0)
        .map((row) => ({
          countryCode: (row.countryCode || 'XX').toUpperCase(),
          countryName: row.countryName || 'Unknown',
          city: row.city!.trim(),
          events: row.events,
          uniqueUsers: row.uniqueUsers,
          lastActivityAt: row.lastActivityAt || null,
        })),
      userRegions: Array.from(regionsMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([region, count]) => ({ region, count })),
      recent30dEvents: recentEvents.length,
      disclaimer:
        'Locations reflect approximate telemetry derived from real request records only. Country pins mark country-level centers unless a real city was recorded. No synthetic or fabricated coordinates are displayed.',
    };
  });
}

export async function getAiOpsAndCostData(adminUid: string, adminRole: string) {
  const cfg = await getEffectiveGeminiRuntimeConfig().catch(() => null);
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const logs = await tx.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(500);
    const budgetRows = await tx.select().from(aiBudgetSettings).limit(1);
    const sysRows = await tx.select({
      activeModel: aiSystemSettings.activeModel,
      fallbackModel: aiSystemSettings.fallbackModel,
      architectModel: aiSystemSettings.architectModel,
      coderModel: aiSystemSettings.coderModel,
      debuggerModel: aiSystemSettings.debuggerModel,
      maxTokensPerRequest: aiSystemSettings.maxTokensPerRequest,
      maintenanceMode: aiSystemSettings.maintenanceMode,
    }).from(aiSystemSettings).limit(1);

    const budget = budgetRows[0] ?? {
      id: 'default',
      monthlyBudgetUsd: 200,
      alertThresholdPct: 80,
      perUserDailyLimit: 100,
      requestTimeoutMs: 60000,
      disabledModelsJson: [] as string[],
      fallbackOrderJson: ['gemini', 'openrouter', 'deepseek', 'groq'],
      providerPricingJson: DEFAULT_MODEL_PRICING_USD_PER_1M,
    };

    const providersMeta = [
      { id: 'gemini', name: 'Google Gemini', configured: Boolean(cfg?.apiKey || process.env.GEMINI_API_KEY?.trim()) },
      { id: 'openrouter', name: 'OpenRouter', configured: Boolean(cfg?.openrouterApiKey || process.env.OPENROUTER_API_KEY?.trim()) },
      { id: 'deepseek', name: 'DeepSeek', configured: Boolean(cfg?.deepseekApiKey || process.env.DEEPSEEK_API_KEY?.trim()) },
      { id: 'groq', name: 'Groq', configured: Boolean(cfg?.groqApiKey || process.env.GROQ_API_KEY?.trim()) },
    ];

    const providerStats = providersMeta.map((p) => {
      const pLogs = logs.filter((l) => l.provider.toLowerCase() === p.id);
      const ok = pLogs.filter((l) => l.status === 'success').length;
      const fail = pLogs.filter((l) => l.status === 'failed').length;
      const totalTokens = pLogs.reduce((s, l) => s + (l.totalTokens || 0), 0);
      const estCostUsd = pLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
      const avgLatencyMs = pLogs.length > 0 ? Math.round(pLogs.reduce((s, l) => s + (l.latencyMs || 0), 0) / pLogs.length) : 0;
      return {
        ...p,
        status: p.configured ? 'connected' : 'not_configured',
        totalRequests: pLogs.length,
        successfulRequests: ok,
        failedRequests: fail,
        avgLatencyMs,
        totalTokens,
        estimatedCostUsd: Number(estCostUsd.toFixed(5)),
      };
    });

    const modelMap = new Map<string, { provider: string; model: string; calls: number; failed: number; tokens: number; costMicro: number; latencySum: number }>();
    const userMap = new Map<string, { userUid: string; calls: number; tokens: number; costMicro: number }>();
    const projectMap = new Map<string, { projectId: string; calls: number; tokens: number; costMicro: number }>();

    for (const l of logs) {
      const mk = `${l.provider}::${l.model}`;
      const m = modelMap.get(mk) ?? { provider: l.provider, model: l.model, calls: 0, failed: 0, tokens: 0, costMicro: 0, latencySum: 0 };
      m.calls += 1;
      if (l.status === 'failed') m.failed += 1;
      m.tokens += l.totalTokens || 0;
      m.costMicro += l.estimatedCostMicroUsd || 0;
      m.latencySum += l.latencyMs || 0;
      modelMap.set(mk, m);

      if (l.userUid) {
        const u = userMap.get(l.userUid) ?? { userUid: l.userUid, calls: 0, tokens: 0, costMicro: 0 };
        u.calls += 1;
        u.tokens += l.totalTokens || 0;
        u.costMicro += l.estimatedCostMicroUsd || 0;
        userMap.set(l.userUid, u);
      }
      if (l.projectId) {
        const pr = projectMap.get(l.projectId) ?? { projectId: l.projectId, calls: 0, tokens: 0, costMicro: 0 };
        pr.calls += 1;
        pr.tokens += l.totalTokens || 0;
        pr.costMicro += l.estimatedCostMicroUsd || 0;
        projectMap.set(l.projectId, pr);
      }
    }

    const monthLogs = logs.filter((l) => new Date(l.createdAt) >= startOfMonth);
    const todayLogs = logs.filter((l) => new Date(l.createdAt) >= startOfToday);
    const monthlySpendUsd = monthLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
    const dailySpendUsd = todayLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
    const failedCostUsd =
      monthLogs.filter((l) => l.status === 'failed').reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) /
      1_000_000;

    // Linear monthly forecast from current month-to-date rate
    const dayOfMonth = Math.max(1, now.getUTCDate());
    const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const forecastedMonthlyUsd = (monthlySpendUsd / dayOfMonth) * daysInMonth;

    return {
      costDisclaimer:
        'All API costs shown are estimates calculated from recorded token usage and configured provider pricing rates.',
      systemSettings: sysRows[0] ?? null,
      budget: {
        monthlyBudgetUsd: budget.monthlyBudgetUsd,
        alertThresholdPct: budget.alertThresholdPct,
        perUserDailyLimit: budget.perUserDailyLimit,
        requestTimeoutMs: budget.requestTimeoutMs,
        disabledModels: budget.disabledModelsJson ?? [],
        fallbackOrder: budget.fallbackOrderJson ?? ['gemini', 'openrouter', 'deepseek', 'groq'],
        providerPricing:
          budget.providerPricingJson && Object.keys(budget.providerPricingJson).length > 0
            ? budget.providerPricingJson
            : DEFAULT_MODEL_PRICING_USD_PER_1M,
      },
      summary: {
        totalRecordedCalls: logs.length,
        dailySpendUsd: Number(dailySpendUsd.toFixed(5)),
        monthlySpendUsd: Number(monthlySpendUsd.toFixed(5)),
        failedGenerationCostUsd: Number(failedCostUsd.toFixed(5)),
        forecastedMonthlyUsd: Number(forecastedMonthlyUsd.toFixed(4)),
        budgetUsedPct:
          budget.monthlyBudgetUsd > 0
            ? Number(((monthlySpendUsd / budget.monthlyBudgetUsd) * 100).toFixed(1))
            : 0,
      },
      providers: providerStats,
      models: Array.from(modelMap.values())
        .sort((a, b) => b.costMicro - a.costMicro)
        .map((m) => ({
          provider: m.provider,
          model: m.model,
          calls: m.calls,
          failed: m.failed,
          avgLatencyMs: m.calls > 0 ? Math.round(m.latencySum / m.calls) : 0,
          tokens: m.tokens,
          estimatedCostUsd: Number((m.costMicro / 1_000_000).toFixed(5)),
        })),
      topUsersByCost: Array.from(userMap.values())
        .sort((a, b) => b.costMicro - a.costMicro)
        .slice(0, 10)
        .map((u) => ({
          userUid: u.userUid,
          calls: u.calls,
          tokens: u.tokens,
          estimatedCostUsd: Number((u.costMicro / 1_000_000).toFixed(5)),
        })),
      topProjectsByCost: Array.from(projectMap.values())
        .sort((a, b) => b.costMicro - a.costMicro)
        .slice(0, 10)
        .map((p) => ({
          projectId: p.projectId,
          calls: p.calls,
          tokens: p.tokens,
          estimatedCostUsd: Number((p.costMicro / 1_000_000).toFixed(5)),
        })),
      errorLogs: logs
        .filter((l) => l.status === 'failed')
        .slice(0, 20)
        .map((l) => ({
          id: l.id,
          provider: l.provider,
          model: l.model,
          errorMessage: l.errorMessage || 'Generation failed',
          latencyMs: l.latencyMs,
          createdAt: l.createdAt.toISOString(),
        })),
      recentHistory: logs.slice(0, 30).map((l) => ({
        id: l.id,
        provider: l.provider,
        model: l.model,
        agentRole: l.agentRole,
        requestType: l.requestType,
        status: l.status,
        latencyMs: l.latencyMs,
        totalTokens: l.totalTokens,
        estimatedCostUsd: Number(((l.estimatedCostMicroUsd || 0) / 1_000_000).toFixed(5)),
        createdAt: l.createdAt.toISOString(),
      })),
    };
  });
}

export async function updateAiBudgetSettings(
  adminUid: string,
  adminRole: string,
  patch: {
    monthlyBudgetUsd?: number;
    alertThresholdPct?: number;
    perUserDailyLimit?: number;
    requestTimeoutMs?: number;
    disabledModels?: string[];
    fallbackOrder?: string[];
    providerPricing?: Record<string, { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }>;
  }
) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const existing = await tx.select().from(aiBudgetSettings).where(eq(aiBudgetSettings.id, 'default'));
    const current = existing[0];
    const nextValues = {
      id: 'default',
      monthlyBudgetUsd: Math.max(1, Math.min(1_000_000, Math.round(patch.monthlyBudgetUsd ?? current?.monthlyBudgetUsd ?? 200))),
      alertThresholdPct: Math.max(10, Math.min(100, Math.round(patch.alertThresholdPct ?? current?.alertThresholdPct ?? 80))),
      perUserDailyLimit: Math.max(1, Math.min(10_000, Math.round(patch.perUserDailyLimit ?? current?.perUserDailyLimit ?? 100))),
      requestTimeoutMs: Math.max(5_000, Math.min(300_000, Math.round(patch.requestTimeoutMs ?? current?.requestTimeoutMs ?? 60_000))),
      disabledModelsJson: Array.isArray(patch.disabledModels)
        ? patch.disabledModels.map((m) => String(m).trim()).filter(Boolean).slice(0, 50)
        : current?.disabledModelsJson ?? [],
      fallbackOrderJson: Array.isArray(patch.fallbackOrder)
        ? patch.fallbackOrder.filter((p) => ['gemini', 'openrouter', 'deepseek', 'groq'].includes(p))
        : current?.fallbackOrderJson ?? ['gemini', 'openrouter', 'deepseek', 'groq'],
      providerPricingJson: patch.providerPricing ?? current?.providerPricingJson ?? DEFAULT_MODEL_PRICING_USD_PER_1M,
      updatedBy: adminUid,
      updatedAt: new Date(),
    };
    const [saved] = await tx
      .insert(aiBudgetSettings)
      .values(nextValues)
      .onConflictDoUpdate({
        target: aiBudgetSettings.id,
        set: nextValues,
      })
      .returning();
    return saved;
  });
}

export async function getSecurityCenterData(adminUid: string, adminRole: string) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const events = await tx.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(100);
    const activeSessions = await tx.select().from(adminSessions).where(isNull(adminSessions.revokedAt)).orderBy(desc(adminSessions.createdAt)).limit(30);
    const creds = await tx.select({ username: adminCredentials.username, ownerEmail: adminCredentials.ownerEmail, twoFactorEnabled: adminCredentials.twoFactorEnabled }).from(adminCredentials);
    const audits = await tx.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50);
    const profiles = await tx.select().from(enterpriseRoleProfiles);
    const adminRoleUsers = await tx
      .select({
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: userRoles.role,
      })
      .from(users)
      .innerJoin(userRoles, eq(users.id, userRoles.userId));

    const profileMap = new Map(profiles.map((p) => [p.userUid, p.enterpriseRole]));
    const protectedOwnerEmails = new Set(
      creds
        .map((c) => (typeof c.ownerEmail === 'string' ? c.ownerEmail.trim().toLowerCase() : ''))
        .filter(Boolean)
    );
    const maskIfProtectedEmail = (raw: string | null | undefined): string | null => {
      if (!raw || typeof raw !== 'string') return raw ?? null;
      return protectedOwnerEmails.has(raw.trim().toLowerCase()) ? maskEmailAddress(raw) : raw;
    };
    const maskAdminUsername = (raw: string | null | undefined): string => {
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed) return '***';
      return trimmed.length <= 2 ? `${trimmed[0]}***` : `${trimmed.slice(0, 2)}***`;
    };

    return {
      summary: {
        totalEvents: events.length,
        failedLogins: events.filter((e) => e.eventType === 'login_failed').length,
        highRiskEvents: events.filter((e) => e.severity === 'high' || e.severity === 'critical').length,
        rateLimitAlerts: events.filter((e) => e.eventType === 'rate_limit').length,
        activeAdminSessions: activeSessions.length,
        twoFactorConfiguredCount: creds.filter((c) => c.twoFactorEnabled).length,
      },
      events: events.map((e) => ({
        id: e.id,
        userUid: e.userUid,
        email: maskIfProtectedEmail(e.email),
        eventType: e.eventType,
        severity: e.severity,
        riskScore: e.riskScore,
        ipMasked: maskIpAddress(e.ipAddress),
        countryName: e.countryName,
        city: e.city,
        deviceCategory: e.deviceCategory,
        os: e.os,
        browser: e.browser,
        status: e.status,
        createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : String(e.createdAt || ''),
      })),
      activeSessions: activeSessions.map((s) => ({
        id: s.id,
        userUid: s.userUid,
        role: s.role,
        authMethod: s.authMethod,
        ipMasked: maskIpAddress(s.ipAddress),
        expiresAt: s.expiresAt instanceof Date ? s.expiresAt.toISOString() : String(s.expiresAt || ''),
        createdAt: s.createdAt ? (s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt)) : null,
      })),
      twoFactorAccounts: creds.map((c) => ({
        username: maskAdminUsername(c.username),
        ownerEmail: maskEmailAddress(c.ownerEmail),
        twoFactorEnabled: Boolean(c.twoFactorEnabled),
      })),
      auditTimeline: audits.map((a) => ({
        id: a.id,
        actorEmail:
          a.actorRole === 'super_admin'
            ? maskEmailAddress(a.actorEmail)
            : maskIfProtectedEmail(a.actorEmail) || '***@***.***',
        actorRole: a.actorRole,
        action: a.action,
        targetType: a.targetType,
        targetId: maskIfProtectedEmail(a.targetId) || a.targetId,
        ipMasked: maskIpAddress(a.ipAddress),
        createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt || ''),
      })),
      rbacMatrix: ENTERPRISE_ROLE_MATRIX,
      adminTeam: adminRoleUsers
        .filter((u) => u.role !== 'user')
        .map((u) => ({
          uid: u.uid,
          email:
            u.role === 'super_admin'
              ? maskEmailAddress(u.email)
              : maskIfProtectedEmail(u.email) || '***@***.***',
          fullName: u.fullName,
          baseRole: u.role,
          enterpriseRole:
            u.role === 'super_admin'
              ? 'super_admin'
              : profileMap.get(u.uid) || (u.role === 'admin' ? 'system_admin' : 'support_admin'),
        })),
    };
  });
}

export async function getServerAndBackupHealth(adminUid: string, adminRole: string) {
  const dbStart = Date.now();
  const dbHealth = await checkDatabaseHealth();
  const dbLatencyMs = Date.now() - dbStart;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memUsage = process.memoryUsage();
  const cpus = os.cpus();

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const backups = await tx.select().from(databaseBackupLogs).orderBy(desc(databaseBackupLogs.createdAt)).limit(25);
    const tableCountsRes = await tx.execute(sql`
      SELECT
        (SELECT count(*)::int FROM users) AS users_count,
        (SELECT count(*)::int FROM user_projects) AS projects_count,
        (SELECT count(*)::int FROM published_deployments) AS deployments_count,
        (SELECT count(*)::int FROM payment_transactions) AS payments_count,
        (SELECT count(*)::int FROM analytics_events) AS analytics_count,
        (SELECT count(*)::int FROM ai_usage_logs) AS ai_logs_count
    `);
    const deployStats = await tx.select({ status: deploymentRuns.status }).from(deploymentRuns).limit(100);
    const announcements = await tx.select().from(platformAnnouncements).orderBy(desc(platformAnnouncements.createdAt)).limit(20);
    const flags = await tx.select().from(platformFeatureFlags).orderBy(platformFeatureFlags.category);

    const row = (tableCountsRes.rows?.[0] ?? {}) as Record<string, number>;
    const failedDeploys = deployStats.filter((d) => d.status === 'failed').length;

    return {
      server: {
        hostname: os.hostname(),
        platform: `${os.type()} ${os.release()} (${os.arch()})`,
        nodeVersion: process.version,
        uptimeSec: Math.round(process.uptime()),
        osUptimeSec: Math.round(os.uptime()),
        cpuCores: cpus.length,
        loadAvg1m: Number((os.loadavg()[0] ?? 0).toFixed(2)),
        loadAvg5m: Number((os.loadavg()[1] ?? 0).toFixed(2)),
        loadAvg15m: Number((os.loadavg()[2] ?? 0).toFixed(2)),
        memoryTotalMb: Math.round(totalMem / (1024 * 1024)),
        memoryUsedMb: Math.round((totalMem - freeMem) / (1024 * 1024)),
        memoryUsedPct: totalMem > 0 ? Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)) : 0,
        processRssMb: Math.round(memUsage.rss / (1024 * 1024)),
        processHeapUsedMb: Math.round(memUsage.heapUsed / (1024 * 1024)),
      },
      database: {
        connected: dbHealth.connected,
        latencyMs: dbLatencyMs,
        error: dbHealth.error ?? null,
        counts: {
          users: Number(row.users_count ?? 0),
          projects: Number(row.projects_count ?? 0),
          deployments: Number(row.deployments_count ?? 0),
          payments: Number(row.payments_count ?? 0),
          analyticsEvents: Number(row.analytics_count ?? 0),
          aiUsageLogs: Number(row.ai_logs_count ?? 0),
        },
      },
      deploymentHealth: {
        sampledRuns: deployStats.length,
        failedRuns: failedDeploys,
        errorRatePct:
          deployStats.length > 0 ? Number(((failedDeploys / deployStats.length) * 100).toFixed(1)) : 0,
      },
      backups: backups.map((b) => ({
        id: b.id,
        backupType: b.backupType,
        status: b.status,
        sizeBytes: b.sizeBytes,
        retentionDays: b.retentionDays,
        notes: b.notes,
        initiatedBy: b.initiatedBy,
        createdAt: b.createdAt.toISOString(),
        completedAt: b.completedAt?.toISOString() ?? null,
      })),
      announcements: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        severity: a.severity,
        isActive: a.isActive,
        showBanner: a.showBanner,
        createdBy: a.createdBy,
        createdAt: a.createdAt.toISOString(),
      })),
      featureFlags: flags.map((f) => ({
        key: f.key,
        label: f.label,
        description: f.description,
        category: f.category,
        enabled: f.enabled,
        updatedBy: f.updatedBy,
        updatedAt: f.updatedAt.toISOString(),
      })),
    };
  });
}

export async function createMetadataBackupLog(
  adminUid: string,
  adminRole: string,
  notes: string
) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const countsRes = await tx.execute(sql`
      SELECT
        (SELECT count(*)::int FROM users) AS u,
        (SELECT count(*)::int FROM user_projects) AS p,
        (SELECT count(*)::int FROM published_deployments) AS d,
        (SELECT count(*)::int FROM payment_transactions) AS t
    `);
    const row = (countsRes.rows?.[0] ?? {}) as Record<string, number>;
    const summaryText = `Snapshot verified: ${row.u ?? 0} users, ${row.p ?? 0} projects, ${row.d ?? 0} deployments, ${row.t ?? 0} payments. ${notes}`.trim();
    const id = `bkp-${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date();
    const [created] = await tx
      .insert(databaseBackupLogs)
      .values({
        id,
        backupType: 'metadata_snapshot',
        status: 'completed',
        sizeBytes: Buffer.byteLength(summaryText, 'utf8'),
        retentionDays: 30,
        notes: summaryText.slice(0, 500),
        initiatedBy: adminUid,
        completedAt: now,
      })
      .returning();
    return created;
  });
}

export async function getAdminSupportTickets(adminUid: string, adminRole: string) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    const tickets = await tx.select().from(supportTickets).orderBy(desc(supportTickets.updatedAt)).limit(200);
    const messages = await tx.select().from(supportTicketMessages).orderBy(supportTicketMessages.createdAt);
    const msgMap = new Map<string, typeof messages>();
    for (const m of messages) {
      const list = msgMap.get(m.ticketId) ?? [];
      list.push(m);
      msgMap.set(m.ticketId, list);
    }

    const rated = tickets.filter((t) => typeof t.rating === 'number' && t.rating >= 1 && t.rating <= 5);
    const avgCsat =
      rated.length > 0
        ? Number((rated.reduce((s, t) => s + (t.rating ?? 0), 0) / rated.length).toFixed(2))
        : null;

    return {
      stats: {
        total: tickets.length,
        open: tickets.filter((t) => t.status === 'open').length,
        inProgress: tickets.filter((t) => t.status === 'in_progress').length,
        resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
        avgCsat,
        ratedCount: rated.length,
      },
      tickets: tickets.map((t) => ({
        id: t.id,
        userUid: t.userUid,
        userEmail: t.userEmail,
        userName: t.userName,
        category: t.category,
        priority: t.priority,
        status: t.status,
        subject: t.subject,
        description: t.description,
        assignedTo: t.assignedTo,
        rating: t.rating,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        messages: (msgMap.get(t.id) ?? []).map((m) => ({
          id: m.id,
          senderEmail: m.senderEmail,
          senderRole: m.senderRole,
          message: m.message,
          createdAt: m.createdAt.toISOString(),
        })),
      })),
    };
  });
}

/**
 * Safely checks public DNS TXT records for _acme-challenge.<domain> to help verify
 * cPanel DNS-01 wildcard SSL validation before running Certbot installation.
 */
export async function checkPublicDnsTxtRecord(rawDomain: string): Promise<{
  recordName: string;
  found: boolean;
  values: string[];
  error?: string;
}> {
  const cleaned = rawDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '');
  if (!isValidPublicHostname(cleaned)) {
    return {
      recordName: '',
      found: false,
      values: [],
      error: 'Please enter a valid public domain name (e.g. selvixtech.online).',
    };
  }
  const recordName = cleaned.startsWith('_acme-challenge.') ? cleaned : `_acme-challenge.${cleaned}`;
  try {
    const records = await dns.resolveTxt(recordName);
    const values = records.map((chunks) => chunks.join(''));
    return { recordName, found: values.length > 0, values };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    return {
      recordName,
      found: false,
      values: [],
      error:
        code === 'ENOTFOUND' || code === 'ENODATA'
          ? 'No _acme-challenge TXT record published yet.'
          : 'Unable to query public DNS right now.',
    };
  }
}

export async function listCoupons(adminUid: string, adminRole: string) {
  return withRlsContext(adminUid, adminRole, async (tx) => {
    return tx.select().from(discountCoupons).orderBy(desc(discountCoupons.createdAt));
  });
}
