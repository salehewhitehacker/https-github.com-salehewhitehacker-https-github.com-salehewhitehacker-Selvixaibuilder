import crypto from 'crypto';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  analyticsEvents,
  planConfigs,
  publishedDeployments,
  referrals,
  users,
} from '../../../db/schema.ts';
import type {
  AdminAnalyticsDTO,
  AnalyticsDateRange,
  AnalyticsOverviewDTO,
} from '../../../shared/types/models.ts';

const COUNTRY_FLAGS: Record<string, string> = {
  TZ: '🇹🇿',
  KE: '🇰🇪',
  NG: '🇳🇬',
  ZA: '🇿🇦',
  UG: '🇺🇬',
  GH: '🇬🇭',
  US: '🇺🇸',
  GB: '🇬🇧',
};

const SOURCE_COLORS: Record<string, string> = {
  Direct: '#155EEF',
  'Google / SEO': '#10B981',
  'Social Media': '#FF9500',
  Referral: '#7C3AED',
  'Paid Ads': '#94A3B8',
};

const DEVICE_COLORS: Record<string, string> = {
  Desktop: '#155EEF',
  Mobile: '#10B981',
  Tablet: '#FF9500',
};

export function hashVisitorId(ipAddress: string, userAgent: string): string {
  const daySalt = new Date().toISOString().slice(0, 10);
  return crypto
    .createHash('sha256')
    .update(`${daySalt}|${ipAddress}|${userAgent}`)
    .digest('hex')
    .slice(0, 24);
}

export function inferDeviceType(userAgent: string): 'Desktop' | 'Mobile' | 'Tablet' {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk/i.test(ua)) return 'Tablet';
  if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(ua)) {
    return 'Mobile';
  }
  return 'Desktop';
}

export function inferTrafficSource(referrer: string): string {
  const ref = referrer.toLowerCase();
  if (!ref) return 'Direct';
  if (ref.includes('google.') || ref.includes('bing.') || ref.includes('duckduckgo.')) {
    return 'Google / SEO';
  }
  if (
    ref.includes('t.co') ||
    ref.includes('twitter.') ||
    ref.includes('x.com') ||
    ref.includes('facebook.') ||
    ref.includes('instagram.') ||
    ref.includes('linkedin.') ||
    ref.includes('whatsapp.')
  ) {
    return 'Social Media';
  }
  if (ref.includes('utm_medium=cpc') || ref.includes('gclid') || ref.includes('fbclid')) {
    return 'Paid Ads';
  }
  if (ref.includes('invite/') || ref.includes('ref=')) {
    return 'Referral';
  }
  return 'Referral';
}

export async function recordAnalyticsEvent(params: {
  projectId: string;
  ownerUid: string;
  visitorHash: string;
  sessionId: string;
  eventType: 'page_view' | 'heartbeat';
  pagePath: string;
  source?: string;
  deviceType?: 'Desktop' | 'Mobile' | 'Tablet';
  countryCode?: string;
  countryName?: string;
  durationSec?: number;
  bounced?: boolean;
}): Promise<void> {
  await withRlsContext(params.ownerUid || 'platform', 'system_analytics', async (tx) => {
    await tx.insert(analyticsEvents).values({
      projectId: params.projectId || 'platform',
      ownerUid: params.ownerUid || 'platform',
      visitorHash: params.visitorHash,
      sessionId: params.sessionId,
      eventType: params.eventType,
      pagePath: params.pagePath.slice(0, 240) || '/',
      source: params.source || 'Direct',
      deviceType: params.deviceType || 'Desktop',
      countryCode: (params.countryCode || 'TZ').slice(0, 4).toUpperCase(),
      countryName: params.countryName || 'Tanzania',
      durationSec: Math.max(5, Math.min(3600, Math.round(params.durationSec ?? 60))),
      bounced: Boolean(params.bounced),
    });
  });
}

function getDateWindow(range: AnalyticsDateRange, from?: string, to?: string) {
  const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
  const safeEnd = Number.isNaN(end.getTime()) ? new Date() : end;
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  let start = new Date(safeEnd.getTime() - days * 24 * 60 * 60 * 1000);
  if (range === 'custom' && from) {
    const parsedFrom = new Date(`${from}T00:00:00.000Z`);
    if (!Number.isNaN(parsedFrom.getTime()) && parsedFrom < safeEnd) {
      start = parsedFrom;
    }
  }
  const spanMs = Math.max(24 * 60 * 60 * 1000, safeEnd.getTime() - start.getTime());
  const prevStart = new Date(start.getTime() - spanMs);
  return { start, end: safeEnd, prevStart };
}

function pctDelta(curr: number, prev: number): number {
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 100);
}

export async function getWorkspaceAnalytics(params: {
  ownerUid?: string;
  projectId?: string;
  range: AnalyticsDateRange;
  from?: string;
  to?: string;
}): Promise<AnalyticsOverviewDTO> {
  const { start, end, prevStart } = getDateWindow(params.range, params.from, params.to);
  const projectFilter = params.projectId && params.projectId !== 'all' ? params.projectId : 'all';

  return withRlsContext(params.ownerUid || 'platform', 'system_analytics', async (tx) => {
    const allPlatformUsers = await tx.select().from(users);
    const allDeployments = await tx.select().from(publishedDeployments);
    const allPlans = await tx.select().from(planConfigs);

    const priceByPlan = new Map(
      allPlans.map((p) => [p.name.toLowerCase(), p.monthlyPriceUsd])
    );
    const estimatedMrrUsd = allPlatformUsers.reduce((sum, u) => {
      return sum + (priceByPlan.get(u.planTier.toLowerCase()) ?? 0);
    }, 0);

    // Fetch current + previous window events
    const whereClause =
      projectFilter === 'all'
        ? and(gte(analyticsEvents.createdAt, prevStart), lte(analyticsEvents.createdAt, end))
        : and(
            eq(analyticsEvents.projectId, projectFilter),
            gte(analyticsEvents.createdAt, prevStart),
            lte(analyticsEvents.createdAt, end)
          );

    const rows = await tx.select().from(analyticsEvents).where(whereClause);

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const recentHeartbeats = await tx
      .select()
      .from(analyticsEvents)
      .where(gte(analyticsEvents.createdAt, fiveMinAgo));

    const currentRows = rows.filter((r) => new Date(r.createdAt) >= start);
    const previousRows = rows.filter((r) => new Date(r.createdAt) < start);

    const currentPageViews = currentRows.filter((r) => r.eventType === 'page_view');
    const prevPageViews = previousRows.filter((r) => r.eventType === 'page_view');

    const totalPageViews = currentPageViews.length;
    const uniqueSessions = new Set(currentPageViews.map((r) => r.sessionId));
    const uniqueVisitorsSet = new Set(currentPageViews.map((r) => r.visitorHash));
    const totalVisits = uniqueSessions.size;
    const uniqueVisitors = uniqueVisitorsSet.size;

    const prevSessions = new Set(prevPageViews.map((r) => r.sessionId)).size;
    const prevUnique = new Set(prevPageViews.map((r) => r.visitorHash)).size;

    const avgDurationSec =
      currentPageViews.length > 0
        ? Math.round(
            currentPageViews.reduce((s, r) => s + r.durationSec, 0) / currentPageViews.length
          )
        : 0;
    const prevAvgDur =
      prevPageViews.length > 0
        ? Math.round(prevPageViews.reduce((s, r) => s + r.durationSec, 0) / prevPageViews.length)
        : 0;

    const bounceCount = currentPageViews.filter((r) => r.bounced).length;
    const bounceRatePct =
      currentPageViews.length > 0
        ? Number(((bounceCount / currentPageViews.length) * 100).toFixed(1))
        : 0;
    const prevBouncePct =
      prevPageViews.length > 0
        ? Number(
            (
              (prevPageViews.filter((r) => r.bounced).length / prevPageViews.length) *
              100
            ).toFixed(1)
          )
        : 0;

    // Daily buckets
    const dailyMap = new Map<string, { visits: Set<string>; unique: Set<string> }>();
    const totalDays = Math.min(
      90,
      Math.max(7, Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)))
    );
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(end.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { visits: new Set(), unique: new Set() });
    }
    for (const r of currentPageViews) {
      const key = new Date(r.createdAt).toISOString().slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket) {
        bucket.visits.add(r.sessionId);
        bucket.unique.add(r.visitorHash);
      }
    }

    const daily = Array.from(dailyMap.entries()).map(([iso, data]) => {
      const dt = new Date(`${iso}T00:00:00Z`);
      return {
        label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        visits: data.visits.size,
        unique: data.unique.size,
      };
    });

    // Weekly buckets
    const weekly: Array<{ label: string; visits: number; unique: number }> = [];
    for (let i = 0; i < daily.length; i += 7) {
      const chunk = daily.slice(i, i + 7);
      weekly.push({
        label: chunk[0]?.label ?? `W${weekly.length + 1}`,
        visits: chunk.reduce((s, d) => s + d.visits, 0),
        unique: chunk.reduce((s, d) => s + d.unique, 0),
      });
    }

    // Monthly buckets
    const monthlyMap = new Map<string, { visits: number; unique: number }>();
    for (const d of daily) {
      const monthKey = d.label.split(' ')[0] || 'Month';
      const curr = monthlyMap.get(monthKey) ?? { visits: 0, unique: 0 };
      curr.visits += d.visits;
      curr.unique += d.unique;
      monthlyMap.set(monthKey, curr);
    }
    const monthly = Array.from(monthlyMap.entries()).map(([label, v]) => ({
      label,
      visits: v.visits,
      unique: v.unique,
    }));

    // Sources breakdown
    const sourceCounts = new Map<string, number>();
    for (const r of currentPageViews) {
      sourceCounts.set(r.source, (sourceCounts.get(r.source) ?? 0) + 1);
    }
    const sources = ['Direct', 'Google / SEO', 'Social Media', 'Referral', 'Paid Ads'].map(
      (name) => {
        const visitors = sourceCounts.get(name) ?? 0;
        return {
          name,
          visitors,
          percentage:
            totalPageViews > 0 ? Number(((visitors / totalPageViews) * 100).toFixed(1)) : 0,
          color: SOURCE_COLORS[name] ?? '#64748B',
        };
      }
    );

    // Top Pages
    const pageCounts = new Map<string, number>();
    for (const r of currentPageViews) {
      pageCounts.set(r.pagePath, (pageCounts.get(r.pagePath) ?? 0) + 1);
    }
    const topPages = Array.from(pageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([url, views]) => ({
        url,
        views,
        percentage: totalPageViews > 0 ? Number(((views / totalPageViews) * 100).toFixed(1)) : 0,
      }));

    // Devices
    const deviceCounts = new Map<string, number>();
    for (const r of currentPageViews) {
      deviceCounts.set(r.deviceType, (deviceCounts.get(r.deviceType) ?? 0) + 1);
    }
    const devices = ['Desktop', 'Mobile', 'Tablet'].map((name) => {
      const count = deviceCounts.get(name) ?? 0;
      return {
        name,
        count,
        percentage: totalPageViews > 0 ? Number(((count / totalPageViews) * 100).toFixed(1)) : 0,
        color: DEVICE_COLORS[name] ?? '#64748B',
      };
    });

    // Countries
    const countryMap = new Map<string, { code: string; name: string; count: number }>();
    for (const r of currentPageViews) {
      const existing = countryMap.get(r.countryCode) ?? {
        code: r.countryCode,
        name: r.countryName,
        count: 0,
      };
      existing.count += 1;
      countryMap.set(r.countryCode, existing);
    }
    const countries = Array.from(countryMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((c) => ({
        code: c.code,
        name: c.name,
        flag: COUNTRY_FLAGS[c.code] ?? '🌍',
        visitors: c.count,
        percentage:
          totalPageViews > 0 ? Number(((c.count / totalPageViews) * 100).toFixed(1)) : 0,
      }));

    const onlineNow = new Set(recentHeartbeats.map((r) => r.sessionId)).size;
    const activitySeries = Array.from({ length: 8 }, (_, idx) => {
      const slotStart = Date.now() - (8 - idx) * 60 * 1000;
      const slotEnd = slotStart + 60 * 1000;
      const active = new Set(
        recentHeartbeats
          .filter((h) => {
            const t = new Date(h.createdAt).getTime();
            return t >= slotStart && t < slotEnd;
          })
          .map((h) => h.sessionId)
      ).size;
      return { label: `${8 - idx}m`, active };
    });

    const totalPlatformEventViews = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(analyticsEvents);

    return {
      dataMode: totalPageViews > 0 ? 'live' : 'demo_preview',
      range: params.range,
      projectId: projectFilter,
      totalVisits,
      uniqueVisitors,
      pageViews: totalPageViews,
      avgDurationSec,
      bounceRatePct,
      deltas: {
        visitsPct: pctDelta(totalVisits, prevSessions),
        uniquePct: pctDelta(uniqueVisitors, prevUnique),
        pageViewsPct: pctDelta(totalPageViews, prevPageViews.length),
        durationPct: pctDelta(avgDurationSec, prevAvgDur),
        bouncePct: Number((bounceRatePct - prevBouncePct).toFixed(1)),
      },
      series: { daily, weekly, monthly },
      sources,
      topPages,
      devices,
      countries,
      liveVisitors: {
        onlineNow,
        activitySeries,
      },
      platformSummary: {
        totalRegisteredUsers: allPlatformUsers.length,
        totalPublishedProjects: allDeployments.length,
        platformVisits: totalPlatformEventViews[0]?.count ?? 0,
        estimatedMrrUsd,
      },
    };
  });
}

export async function getAdminPlatformAnalytics(
  adminUid: string,
  adminRole: string,
  range: AnalyticsDateRange
): Promise<AdminAnalyticsDTO> {
  const { start } = getDateWindow(range);

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const allUsers = await tx.select().from(users);
    const allDeployments = await tx
      .select()
      .from(publishedDeployments)
      .orderBy(desc(publishedDeployments.updatedAt));
    const allPlans = await tx.select().from(planConfigs);
    const allReferrals = await tx.select().from(referrals);
    const allEvents = await tx
      .select()
      .from(analyticsEvents)
      .where(gte(analyticsEvents.createdAt, start));

    const priceByPlan = new Map(allPlans.map((p) => [p.name.toLowerCase(), p.monthlyPriceUsd]));

    const activeUsers = allUsers.filter(
      (u) => u.status === 'active' && u.lastActiveAt && new Date(u.lastActiveAt) >= start
    ).length;
    const newRegistrations = allUsers.filter(
      (u) => u.createdAt && new Date(u.createdAt) >= start
    ).length;

    const planCounts = new Map<string, { users: number; mrrUsd: number }>();
    let mrrUsd = 0;
    for (const u of allUsers) {
      const price = priceByPlan.get(u.planTier.toLowerCase()) ?? 0;
      mrrUsd += price;
      const entry = planCounts.get(u.planTier) ?? { users: 0, mrrUsd: 0 };
      entry.users += 1;
      entry.mrrUsd += price;
      planCounts.set(u.planTier, entry);
    }

    const rewardedReferrals = allReferrals.filter((r) => r.status === 'rewarded');
    const totalReferralCreditsIssued = rewardedReferrals.reduce(
      (s, r) => s + r.rewardCredits + r.inviteeBonusGranted,
      0
    );

    // Estimate credits consumed across users (allocated minus remaining)
    const creditsConsumed = allUsers.reduce((sum, u) => {
      const totalAllocated = u.monthlyCreditsLimit + u.topUpCredits;
      return sum + Math.max(0, totalAllocated - u.creditsBalance);
    }, 0);

    // Build 7-bucket growth series across users & events
    const buckets = 7;
    const endMs = Date.now();
    const startMs = start.getTime();
    const stepMs = Math.max(1, (endMs - startMs) / buckets);
    const growthSeries = Array.from({ length: buckets }, (_, idx) => {
      const bEnd = new Date(startMs + (idx + 1) * stepMs);
      const bStart = new Date(startMs + idx * stepMs);
      const bucketUsers = allUsers.filter(
        (u) => u.createdAt && new Date(u.createdAt) <= bEnd
      ).length;
      const bucketVisits = allEvents.filter((e) => {
        const t = new Date(e.createdAt);
        return t >= bStart && t <= bEnd;
      }).length;
      return {
        label: bEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        users: bucketUsers,
        visits: bucketVisits,
        revenueUsd: mrrUsd,
      };
    });

    return {
      totalUsers: allUsers.length,
      activeUsers,
      newRegistrations,
      projectsCreated: allDeployments.length,
      publishedProjects: allDeployments.length,
      aiGenerations: creditsConsumed,
      apiUsageTokens: creditsConsumed * 1000,
      subscriptionRevenueUsd: mrrUsd,
      mrrUsd,
      totalReferralsRewarded: rewardedReferrals.length,
      totalReferralCreditsIssued,
      growthSeries,
      planBreakdown: Array.from(planCounts.entries()).map(([plan, v]) => ({
        plan,
        users: v.users,
        mrrUsd: v.mrrUsd,
      })),
      recentDeployments: allDeployments.slice(0, 8).map((d) => ({
        slug: d.slug,
        title: d.title,
        ownerUid: d.ownerUid,
        visitsCount: d.visitsCount,
        publishedAt: d.publishedAt.toISOString(),
      })),
    };
  });
}
