import { desc, gte, sql } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  aiBudgetSettings,
  aiUsageLogs,
  analyticsEvents,
  deploymentRuns,
  paymentTransactions,
  publishedDeployments,
  securityEvents,
  supportTickets,
  userAuthAccounts,
  userProjects,
  users,
} from '../../../db/schema.ts';

export interface AiAdminAssistantReply {
  answer: string;
  citations: Array<{ label: string; value: string }>;
  generatedAt: string;
  requiresConfirmation?: boolean;
  dataSource: 'live_postgresql';
}

/**
 * Answers authorized admin questions strictly from real PostgreSQL production records.
 * Never fabricates statistics, clearly labels cost estimates, and never runs destructive actions.
 */
export async function answerAdminAssistantQuestion(
  adminUid: string,
  adminRole: string,
  questionRaw: string
): Promise<AiAdminAssistantReply> {
  const question = questionRaw.trim().toLowerCase();
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  // Block destructive requests without explicit confirmation workflow
  if (/(delete|drop|truncate|wipe|suspend all|reset database|ban all)/i.test(question)) {
    return {
      answer:
        'For platform safety, the AI Admin Assistant cannot execute destructive actions (delete, drop, wipe, or bulk suspend) directly. Please use the dedicated Admin Controls with explicit confirmation.',
      citations: [{ label: 'Safety Guard', value: 'Read-only intelligence mode' }],
      generatedAt: now.toISOString(),
      requiresConfirmation: true,
      dataSource: 'live_postgresql',
    };
  }

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const [
      allUsers,
      allAuth,
      allProjects,
      allDeployments,
      recentFailedDeploys,
      monthAiLogs,
      allBudgetRows,
      completedPayments,
      countryRows,
      openTickets,
      highRiskEvents,
    ] = await Promise.all([
      tx.select().from(users),
      tx.select().from(userAuthAccounts),
      tx.select({ projectId: userProjects.projectId, createdAt: userProjects.createdAt }).from(userProjects),
      tx.select({ slug: publishedDeployments.slug, publishedAt: publishedDeployments.publishedAt, status: publishedDeployments.status }).from(publishedDeployments),
      tx
        .select({
          slug: deploymentRuns.slug,
          errorMessage: deploymentRuns.errorMessage,
          createdAt: deploymentRuns.createdAt,
        })
        .from(deploymentRuns)
        .orderBy(desc(deploymentRuns.createdAt))
        .limit(30),
      tx
        .select()
        .from(aiUsageLogs)
        .where(gte(aiUsageLogs.createdAt, startOfMonth)),
      tx.select().from(aiBudgetSettings).limit(1),
      tx.select().from(paymentTransactions),
      tx
        .select({
          countryName: analyticsEvents.countryName,
          count: sql<number>`count(*)::int`,
        })
        .from(analyticsEvents)
        .groupBy(analyticsEvents.countryName)
        .orderBy(desc(sql`count(*)`))
        .limit(5),
      tx.select().from(supportTickets),
      tx
        .select()
        .from(securityEvents)
        .orderBy(desc(securityEvents.createdAt))
        .limit(50),
    ]);

    const citations: Array<{ label: string; value: string }> = [];
    const parts: string[] = [];

    const usersToday = allUsers.filter((u) => u.createdAt && new Date(u.createdAt) >= startOfToday).length;
    const googleUsers = allAuth.filter((a) => (a.authProvidersJson || []).includes('google')).length;
    const publishedThisMonth = allDeployments.filter(
      (d) => d.publishedAt && new Date(d.publishedAt) >= startOfMonth
    ).length;

    const totalMonthCostUsd =
      monthAiLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
    const failedAi = monthAiLogs.filter((l) => l.status === 'failed').length;
    const failRatePct =
      monthAiLogs.length > 0 ? ((failedAi / monthAiLogs.length) * 100).toFixed(1) : '0.0';
    const budgetUsd = allBudgetRows[0]?.monthlyBudgetUsd ?? 200;

    // Group cost by model
    const modelCosts = new Map<string, { costMicro: number; calls: number; failed: number }>();
    for (const log of monthAiLogs) {
      const key = `${log.provider}/${log.model}`;
      const cur = modelCosts.get(key) ?? { costMicro: 0, calls: 0, failed: 0 };
      cur.costMicro += log.estimatedCostMicroUsd || 0;
      cur.calls += 1;
      if (log.status === 'failed') cur.failed += 1;
      modelCosts.set(key, cur);
    }
    const sortedModels = Array.from(modelCosts.entries()).sort((a, b) => b[1].costMicro - a[1].costMicro);
    const mostExpensiveModel = sortedModels[0];

    const topCountry = countryRows[0];
    const openTicketCount = openTickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
    const paidTxs = completedPayments.filter((p) => p.status === 'completed');
    const failedRuns = recentFailedDeploys.filter((r) => !r.errorMessage ? false : r.errorMessage.length > 0).slice(0, 5);
    const highRiskCount = highRiskEvents.filter(
      (e) => e.severity === 'high' || e.severity === 'critical'
    ).length;

    if (/(user|register|signup|google|active|watumiaji)/i.test(question)) {
      parts.push(
        `Registered users: ${allUsers.length} total (${usersToday} registered today, ${googleUsers} linked with Google OAuth).`
      );
      citations.push({ label: 'Total Users', value: String(allUsers.length) });
      citations.push({ label: 'New Today', value: String(usersToday) });
      citations.push({ label: 'Google OAuth Accounts', value: String(googleUsers) });
    }

    if (/(model|expensive|cost|spend|ai|token|ghali|fail)/i.test(question)) {
      if (monthAiLogs.length === 0) {
        parts.push(
          'No AI usage telemetry rows have been recorded yet this month. New generation requests are now automatically tracked in ai_usage_logs.'
        );
      } else {
        parts.push(
          `This month: ${monthAiLogs.length} AI requests recorded, estimated API cost $${totalMonthCostUsd.toFixed(4)} USD (budget $${budgetUsd}), failure rate ${failRatePct}%.` +
            (mostExpensiveModel
              ? ` Highest estimated spend model: ${mostExpensiveModel[0]} ($${(mostExpensiveModel[1].costMicro / 1_000_000).toFixed(4)} across ${mostExpensiveModel[1].calls} calls).`
              : '')
        );
      }
      citations.push({ label: 'AI Calls (Month)', value: String(monthAiLogs.length) });
      citations.push({ label: 'Est. Monthly Cost', value: `$${totalMonthCostUsd.toFixed(4)} (estimate)` });
      citations.push({ label: 'Failure Rate', value: `${failRatePct}%` });
    }

    if (/(country|region|map|global|nchi|location)/i.test(question)) {
      if (topCountry) {
        parts.push(
          `Top active country by recorded analytics events: ${topCountry.countryName} (${topCountry.count} events). Note: geolocation is approximate based on request telemetry.`
        );
        citations.push({ label: 'Top Country', value: `${topCountry.countryName} (${topCountry.count})` });
      } else {
        parts.push('No country analytics events are recorded yet.');
      }
    }

    if (/(project|website|deploy|publish|fail|miradi)/i.test(question)) {
      parts.push(
        `Projects & deployments: ${allProjects.length} user projects, ${allDeployments.length} published sites (${publishedThisMonth} published this month).` +
          (failedRuns.length > 0
            ? ` Latest deployment errors: ${failedRuns.map((r) => `${r.slug} (${(r.errorMessage || '').slice(0, 60)})`).join('; ')}.`
            : ' Zero recent deployment errors found in the latest 30 runs.')
      );
      citations.push({ label: 'Total Projects', value: String(allProjects.length) });
      citations.push({ label: 'Published Sites', value: String(allDeployments.length) });
      citations.push({ label: 'Published This Month', value: String(publishedThisMonth) });
    }

    if (/(revenue|payment|money|sub|ticket|support|security|risk|mapato)/i.test(question)) {
      parts.push(
        `Payments: ${paidTxs.length} completed transaction(s) recorded in PostgreSQL. Support: ${openTicketCount} open/in-progress ticket(s). Security: ${highRiskCount} high/critical event(s) in latest 50 records.`
      );
      citations.push({ label: 'Completed Payments', value: String(paidTxs.length) });
      citations.push({ label: 'Open Tickets', value: String(openTicketCount) });
      citations.push({ label: 'High-Risk Events', value: String(highRiskCount) });
    }

    if (parts.length === 0) {
      parts.push(
        `Live platform snapshot: ${allUsers.length} total users (${usersToday} today), ${allProjects.length} projects, ${allDeployments.length} published sites (${publishedThisMonth} this month), ${paidTxs.length} completed payments, ${monthAiLogs.length} AI calls this month (est. $${totalMonthCostUsd.toFixed(4)} USD, ${failRatePct}% failure rate), ${openTicketCount} open support tickets.` +
          (topCountry ? ` Top country: ${topCountry.countryName} (${topCountry.count} events).` : '')
      );
      citations.push({ label: 'Total Users', value: String(allUsers.length) });
      citations.push({ label: 'Projects / Published', value: `${allProjects.length} / ${allDeployments.length}` });
      citations.push({ label: 'Est. AI Spend (Month)', value: `$${totalMonthCostUsd.toFixed(4)}` });
      citations.push({ label: 'Open Tickets', value: String(openTicketCount) });
    }

    return {
      answer: parts.join('\n\n'),
      citations,
      generatedAt: now.toISOString(),
      dataSource: 'live_postgresql',
    };
  });
}
