import os from 'node:os';
import { desc, gte, sql } from 'drizzle-orm';
import { checkDatabaseHealth, withRlsContext } from '../../../db/index.ts';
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
import { createGeminiClientWithKey } from '../ai/geminiClient.ts';
import { recordAiUsageLog } from './enterpriseTelemetryService.ts';
import { getEffectiveGeminiRuntimeConfig } from './platformCatalogService.ts';

export interface AssistantHistoryMessage {
  role: 'admin' | 'assistant';
  text: string;
}

export interface AiAdminAssistantStatus {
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

export interface AiAdminAssistantReply {
  answer: string;
  citations: Array<{ label: string; value: string }>;
  generatedAt: string;
  requiresConfirmation?: boolean;
  dataSource: 'live_postgresql';
  aiConnected: boolean;
  providerUsed: 'gemini' | 'openrouter' | 'deepseek' | 'groq' | 'postgresql_direct';
  modelUsed: string;
  fallbackNote?: string;
}

interface TelemetrySnapshot {
  totalUsers: number;
  usersToday: number;
  activeToday: number;
  googleUsers: number;
  emailUsers: number;
  totalProjects: number;
  publishedSites: number;
  publishedThisMonth: number;
  completedPayments: number;
  revenueByCurrency: Record<string, number>;
  monthAiCalls: number;
  monthAiFailed: number;
  monthAiFailRatePct: string;
  monthAiCostUsd: number;
  monthlyBudgetUsd: number;
  topModels: Array<{ key: string; calls: number; failed: number; costUsd: number }>;
  providerBreakdown: Array<{ provider: string; calls: number; failed: number; failRatePct: string; costUsd: number }>;
  topCountries: Array<{ country: string; events: number }>;
  failedRuns: Array<{ slug: string; error: string }>;
  openTickets: number;
  highRiskSecurityEvents: number;
  server: {
    databaseConnected: boolean;
    uptimeSec: number;
    memoryUsedPct: number;
    loadAvg1m: number;
  };
}

export async function getAdminAssistantStatus(): Promise<AiAdminAssistantStatus> {
  const cfg = await getEffectiveGeminiRuntimeConfig();
  const configuredProviders: AiAdminAssistantStatus['configuredProviders'] = [
    {
      id: 'gemini',
      name: 'Google Gemini',
      configured: Boolean(cfg.apiKey),
      model: cfg.activeModel,
    },
    {
      id: 'openrouter',
      name: 'OpenRouter',
      configured: Boolean(cfg.openrouterApiKey),
      model: cfg.coderModel && cfg.coderModel.includes('/') ? cfg.coderModel : 'deepseek/deepseek-chat-v3-0324',
    },
    {
      id: 'deepseek',
      name: 'DeepSeek',
      configured: Boolean(cfg.deepseekApiKey),
      model: 'deepseek-chat',
    },
    {
      id: 'groq',
      name: 'Groq',
      configured: Boolean(cfg.groqApiKey),
      model: 'llama-3.3-70b-versatile',
    },
  ];
  return {
    aiConnected: configuredProviders.some((p) => p.configured),
    configuredProviders,
    activeModel: cfg.activeModel,
    fallbackModel: cfg.fallbackModel,
    maintenanceMode: cfg.maintenanceMode,
  };
}

function buildOpenAiCompatibleEndpoint(provider: 'openrouter' | 'deepseek' | 'groq'): string {
  if (provider === 'deepseek') return 'https://api.deepseek.com/chat/completions';
  if (provider === 'openrouter') return 'https://openrouter.ai/api/v1/chat/completions';
  return 'https://api.groq.com/openai/v1/chat/completions';
}

function sanitizeHistory(raw?: AssistantHistoryMessage[]): AssistantHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m) =>
        m &&
        (m.role === 'admin' || m.role === 'assistant') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-8)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 1200),
    }));
}

async function collectTelemetrySnapshot(adminUid: string, adminRole: string): Promise<TelemetrySnapshot> {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const dbHealth = await checkDatabaseHealth();

  return withRlsContext(adminUid, adminRole, async (tx) => {
    const allUsers = await tx.select().from(users);
    const allAuth = await tx.select({
      uid: userAuthAccounts.uid,
      authProvidersJson: userAuthAccounts.authProvidersJson,
    }).from(userAuthAccounts);
    const allProjects = await tx.select({
      projectId: userProjects.projectId,
      createdAt: userProjects.createdAt,
    }).from(userProjects);
    const allDeployments = await tx.select({
      slug: publishedDeployments.slug,
      publishedAt: publishedDeployments.publishedAt,
      status: publishedDeployments.status,
    }).from(publishedDeployments);
    const recentDeploys = await tx
      .select({
        slug: deploymentRuns.slug,
        errorMessage: deploymentRuns.errorMessage,
        createdAt: deploymentRuns.createdAt,
      })
      .from(deploymentRuns)
      .orderBy(desc(deploymentRuns.createdAt))
      .limit(30);
    const monthAiLogs = await tx
      .select()
      .from(aiUsageLogs)
      .where(gte(aiUsageLogs.createdAt, startOfMonth));
    const allBudgetRows = await tx.select().from(aiBudgetSettings).limit(1);
    const allPayments = await tx.select().from(paymentTransactions);
    const countryRows = await tx
      .select({
        countryName: analyticsEvents.countryName,
        count: sql<number>`count(*)::int`,
      })
      .from(analyticsEvents)
      .groupBy(analyticsEvents.countryName)
      .orderBy(desc(sql`count(*)`))
      .limit(8);
    const allTickets = await tx.select({ status: supportTickets.status }).from(supportTickets);
    const recentSecurity = await tx
      .select({ severity: securityEvents.severity })
      .from(securityEvents)
      .orderBy(desc(securityEvents.createdAt))
      .limit(50);

    const usersToday = allUsers.filter((u) => u.createdAt && new Date(u.createdAt) >= startOfToday).length;
    const activeToday = allUsers.filter((u) => u.lastActiveAt && new Date(u.lastActiveAt) >= dayAgo).length;
    const googleUsers = allAuth.filter(
      (a) => Array.isArray(a.authProvidersJson) && a.authProvidersJson.includes('google')
    ).length;
    const publishedThisMonth = allDeployments.filter(
      (d) => d.publishedAt && new Date(d.publishedAt) >= startOfMonth
    ).length;

    const paidTxs = allPayments.filter((p) => p.status === 'completed');
    const revenueByCurrency: Record<string, number> = {};
    for (const p of paidTxs) {
      revenueByCurrency[p.currency] = (revenueByCurrency[p.currency] ?? 0) + (p.amount || 0);
    }

    const monthAiCostUsd =
      monthAiLogs.reduce((s, l) => s + (l.estimatedCostMicroUsd || 0), 0) / 1_000_000;
    const monthAiFailed = monthAiLogs.filter((l) => l.status === 'failed').length;
    const monthAiFailRatePct =
      monthAiLogs.length > 0 ? ((monthAiFailed / monthAiLogs.length) * 100).toFixed(1) : '0.0';
    const monthlyBudgetUsd = allBudgetRows[0]?.monthlyBudgetUsd ?? 200;

    const modelCosts = new Map<string, { costMicro: number; calls: number; failed: number }>();
    const providerStats = new Map<string, { costMicro: number; calls: number; failed: number }>();
    for (const log of monthAiLogs) {
      const mKey = `${log.provider}/${log.model}`;
      const mCur = modelCosts.get(mKey) ?? { costMicro: 0, calls: 0, failed: 0 };
      mCur.costMicro += log.estimatedCostMicroUsd || 0;
      mCur.calls += 1;
      if (log.status === 'failed') mCur.failed += 1;
      modelCosts.set(mKey, mCur);

      const pKey = (log.provider || 'unknown').toLowerCase();
      const pCur = providerStats.get(pKey) ?? { costMicro: 0, calls: 0, failed: 0 };
      pCur.costMicro += log.estimatedCostMicroUsd || 0;
      pCur.calls += 1;
      if (log.status === 'failed') pCur.failed += 1;
      providerStats.set(pKey, pCur);
    }

    const topModels = Array.from(modelCosts.entries())
      .sort((a, b) => b[1].costMicro - a[1].costMicro)
      .slice(0, 6)
      .map(([key, v]) => ({
        key,
        calls: v.calls,
        failed: v.failed,
        costUsd: Number((v.costMicro / 1_000_000).toFixed(5)),
      }));

    const providerBreakdown = Array.from(providerStats.entries())
      .sort((a, b) => b[1].calls - a[1].calls)
      .map(([provider, v]) => ({
        provider,
        calls: v.calls,
        failed: v.failed,
        failRatePct: v.calls > 0 ? ((v.failed / v.calls) * 100).toFixed(1) : '0.0',
        costUsd: Number((v.costMicro / 1_000_000).toFixed(5)),
      }));

    const totalMem = os.totalmem();
    const freeMem = os.freemem();

    return {
      totalUsers: allUsers.length,
      usersToday,
      activeToday,
      googleUsers,
      emailUsers: Math.max(0, allUsers.length - googleUsers),
      totalProjects: allProjects.length,
      publishedSites: allDeployments.length,
      publishedThisMonth,
      completedPayments: paidTxs.length,
      revenueByCurrency,
      monthAiCalls: monthAiLogs.length,
      monthAiFailed,
      monthAiFailRatePct,
      monthAiCostUsd: Number(monthAiCostUsd.toFixed(5)),
      monthlyBudgetUsd,
      topModels,
      providerBreakdown,
      topCountries: countryRows.map((c) => ({
        country: c.countryName || 'Unknown',
        events: c.count,
      })),
      failedRuns: recentDeploys
        .filter((r) => typeof r.errorMessage === 'string' && r.errorMessage.trim().length > 0)
        .slice(0, 5)
        .map((r) => ({ slug: r.slug, error: (r.errorMessage || '').slice(0, 120) })),
      openTickets: allTickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
      highRiskSecurityEvents: recentSecurity.filter(
        (e) => e.severity === 'high' || e.severity === 'critical'
      ).length,
      server: {
        databaseConnected: dbHealth.connected,
        uptimeSec: Math.round(process.uptime()),
        memoryUsedPct: totalMem > 0 ? Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)) : 0,
        loadAvg1m: Number((os.loadavg()[0] ?? 0).toFixed(2)),
      },
    };
  });
}

function buildDirectAnswer(questionRaw: string, snap: TelemetrySnapshot): {
  answer: string;
  citations: Array<{ label: string; value: string }>;
} {
  const question = questionRaw.trim().toLowerCase();
  const isSwahili = /(watumiaji|mapato|gharama|miradi|nchi|leo|mwezi|ngapi|vipi|habari|samahani|tuma|lipa|tiketi|usalama|tatizo|makosa|server|kiasi)/i.test(question);
  const citations: Array<{ label: string; value: string }> = [];
  const parts: string[] = [];

  const mostExpensive = snap.topModels[0];
  const topCountry = snap.topCountries[0];
  const revenueStr =
    Object.entries(snap.revenueByCurrency)
      .map(([c, a]) => `${c} ${a.toLocaleString()}`)
      .join(', ') || 'None settled yet';

  if (/(user|register|signup|google|active|watumiaji|leo)/i.test(question)) {
    parts.push(
      isSwahili
        ? `Watumiaji waliosajiliwa: jumla ${snap.totalUsers} (${snap.usersToday} wamejisajili leo, ${snap.activeToday} wapo active masaa 24 yaliyopita, ${snap.googleUsers} kupitia Google OAuth na ${snap.emailUsers} kupitia Email/Password).`
        : `Registered users: ${snap.totalUsers} total (${snap.usersToday} registered today, ${snap.activeToday} active in the last 24h, ${snap.googleUsers} Google OAuth, ${snap.emailUsers} Email/Password).`
    );
    citations.push({ label: 'Total Users', value: String(snap.totalUsers) });
    citations.push({ label: 'New Today', value: String(snap.usersToday) });
    citations.push({ label: 'Google OAuth', value: String(snap.googleUsers) });
  }

  if (/(model|expensive|cost|spend|ai|token|ghali|gharama|fail|provider)/i.test(question)) {
    if (snap.monthAiCalls === 0) {
      parts.push(
        isSwahili
          ? 'Hakuna rekodi za matumizi ya AI zilizorekodiwa mwezi huu bado. Maombi mapya ya AI yataingia moja kwa moja kwenye ai_usage_logs.'
          : 'No AI usage telemetry rows have been recorded yet this month. New requests are automatically logged in ai_usage_logs.'
      );
    } else {
      parts.push(
        isSwahili
          ? `Mwezi huu: maombi ${snap.monthAiCalls} ya AI, makadirio ya gharama $${snap.monthAiCostUsd.toFixed(4)} USD (bajeti $${snap.monthlyBudgetUsd}), kiwango cha kufeli ${snap.monthAiFailRatePct}%.` +
            (mostExpensive
              ? ` Model yenye gharama kubwa zaidi: ${mostExpensive.key} ($${mostExpensive.costUsd.toFixed(4)} kwa maombi ${mostExpensive.calls}).`
              : '')
          : `This month: ${snap.monthAiCalls} AI requests, est. API cost $${snap.monthAiCostUsd.toFixed(4)} USD (budget $${snap.monthlyBudgetUsd}), failure rate ${snap.monthAiFailRatePct}%.` +
            (mostExpensive
              ? ` Highest estimated spend model: ${mostExpensive.key} ($${mostExpensive.costUsd.toFixed(4)} across ${mostExpensive.calls} calls).`
              : '')
      );
    }
    citations.push({ label: 'AI Calls (Month)', value: String(snap.monthAiCalls) });
    citations.push({ label: 'Est. Monthly Cost', value: `$${snap.monthAiCostUsd.toFixed(4)}` });
    citations.push({ label: 'Failure Rate', value: `${snap.monthAiFailRatePct}%` });
  }

  if (/(country|region|map|global|nchi|location)/i.test(question)) {
    if (topCountry) {
      parts.push(
        isSwahili
          ? `Nchi inayoongoza kwa matukio yaliyorekodiwa: ${topCountry.country} (${topCountry.events} events).`
          : `Top active country by recorded analytics events: ${topCountry.country} (${topCountry.events} events).`
      );
      citations.push({ label: 'Top Country', value: `${topCountry.country} (${topCountry.events})` });
    } else {
      parts.push(
        isSwahili
          ? 'Hakuna rekodi za nchi zilizohifadhiwa bado.'
          : 'No country analytics events are recorded yet.'
      );
    }
  }

  if (/(project|website|deploy|publish|fail|miradi|makosa)/i.test(question)) {
    parts.push(
      isSwahili
        ? `Miradi na deployments: miradi ${snap.totalProjects}, tovuti zilizochapishwa ${snap.publishedSites} (${snap.publishedThisMonth} mwezi huu).` +
          (snap.failedRuns.length > 0
            ? ` Makosa ya karibuni: ${snap.failedRuns.map((r) => `${r.slug} (${r.error.slice(0, 60)})`).join('; ')}.`
            : ' Hakuna makosa ya deployment kwenye runs 30 za mwisho.')
        : `Projects & deployments: ${snap.totalProjects} projects, ${snap.publishedSites} published sites (${snap.publishedThisMonth} this month).` +
          (snap.failedRuns.length > 0
            ? ` Latest deployment errors: ${snap.failedRuns.map((r) => `${r.slug} (${r.error.slice(0, 60)})`).join('; ')}.`
            : ' Zero recent deployment errors found in the latest 30 runs.')
    );
    citations.push({ label: 'Total Projects', value: String(snap.totalProjects) });
    citations.push({ label: 'Published Sites', value: String(snap.publishedSites) });
    citations.push({ label: 'Published This Month', value: String(snap.publishedThisMonth) });
  }

  if (/(revenue|payment|money|sub|ticket|support|security|risk|mapato|tiketi|usalama|lipa)/i.test(question)) {
    parts.push(
      isSwahili
        ? `Malipo: miamala ${snap.completedPayments} imekamilika (${revenueStr}). Support: tiketi ${snap.openTickets} zipo wazi. Usalama: matukio ${snap.highRiskSecurityEvents} ya hatari kubwa kwenye rekodi 50 za mwisho.`
        : `Payments: ${snap.completedPayments} completed transaction(s) (${revenueStr}). Support: ${snap.openTickets} open/in-progress ticket(s). Security: ${snap.highRiskSecurityEvents} high/critical event(s) in latest 50 records.`
    );
    citations.push({ label: 'Completed Payments', value: String(snap.completedPayments) });
    citations.push({ label: 'Open Tickets', value: String(snap.openTickets) });
    citations.push({ label: 'High-Risk Events', value: String(snap.highRiskSecurityEvents) });
  }

  if (parts.length === 0) {
    parts.push(
      isSwahili
        ? `Muhtasari wa mfumo sasa: watumiaji ${snap.totalUsers} (${snap.usersToday} leo), miradi ${snap.totalProjects}, tovuti zilizochapishwa ${snap.publishedSites} (${snap.publishedThisMonth} mwezi huu), malipo yaliyokamilika ${snap.completedPayments} (${revenueStr}), maombi ya AI mwezi huu ${snap.monthAiCalls} (makadirio $${snap.monthAiCostUsd.toFixed(4)} USD, kufeli ${snap.monthAiFailRatePct}%), tiketi zilizo wazi ${snap.openTickets}.`
        : `Live platform snapshot: ${snap.totalUsers} total users (${snap.usersToday} today), ${snap.totalProjects} projects, ${snap.publishedSites} published sites (${snap.publishedThisMonth} this month), ${snap.completedPayments} completed payments (${revenueStr}), ${snap.monthAiCalls} AI calls this month (est. $${snap.monthAiCostUsd.toFixed(4)} USD, ${snap.monthAiFailRatePct}% failure rate), ${snap.openTickets} open support tickets.` +
          (topCountry ? ` Top country: ${topCountry.country} (${topCountry.events} events).` : '')
    );
    citations.push({ label: 'Total Users', value: String(snap.totalUsers) });
    citations.push({ label: 'Projects / Published', value: `${snap.totalProjects} / ${snap.publishedSites}` });
    citations.push({ label: 'Est. AI Spend (Month)', value: `$${snap.monthAiCostUsd.toFixed(4)}` });
    citations.push({ label: 'Open Tickets', value: String(snap.openTickets) });
  }

  return { answer: parts.join('\n\n'), citations };
}

function buildCompactCitations(snap: TelemetrySnapshot): Array<{ label: string; value: string }> {
  return [
    { label: 'Total Users', value: `${snap.totalUsers} (${snap.usersToday} today)` },
    { label: 'Projects / Live', value: `${snap.totalProjects} / ${snap.publishedSites}` },
    { label: 'AI Calls (Month)', value: `${snap.monthAiCalls} ($${snap.monthAiCostUsd.toFixed(4)} est.)` },
    { label: 'Open Tickets', value: String(snap.openTickets) },
  ];
}

async function callOpenAiCompatibleProvider(params: {
  provider: 'openrouter' | 'deepseek' | 'groq';
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: AssistantHistoryMessage[];
  question: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; totalTokens: number }> {
  const endpoint = buildOpenAiCompatibleEndpoint(params.provider);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const messages = [
      { role: 'system', content: params.systemPrompt },
      ...params.history.map((m) => ({
        role: m.role === 'admin' ? 'user' : 'assistant',
        content: m.text,
      })),
      { role: 'user', content: params.question },
    ];
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        ...(params.provider === 'openrouter'
          ? {
              'HTTP-Referer': (process.env.APP_URL || 'https://builder.selvixtech.online').replace(/\/+$/, ''),
              'X-Title': 'SELVIX AI Admin Assistant',
            }
          : {}),
      },
      body: JSON.stringify({
        model: params.model,
        messages,
        temperature: 0.2,
        max_tokens: 900,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(json.error?.message || `${params.provider} returned HTTP ${res.status}`);
    }
    const text = json.choices?.[0]?.message?.content?.trim() || '';
    if (!text) {
      throw new Error(`${params.provider} returned an empty response.`);
    }
    const inputTokens = json.usage?.prompt_tokens ?? 0;
    const outputTokens = json.usage?.completion_tokens ?? 0;
    const totalTokens = json.usage?.total_tokens ?? inputTokens + outputTokens;
    return { text, inputTokens, outputTokens, totalTokens };
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiProvider(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: AssistantHistoryMessage[];
  question: string;
}): Promise<{ text: string; inputTokens: number; outputTokens: number; totalTokens: number }> {
  const ai = createGeminiClientWithKey(params.apiKey);
  const conversationText = params.history
    .map((m) => `${m.role === 'admin' ? 'Admin' : 'Assistant'}: ${m.text}`)
    .join('\n');
  const contents = conversationText
    ? `${conversationText}\nAdmin: ${params.question}`
    : params.question;

  const response = await ai.models.generateContent({
    model: params.model,
    contents,
    config: {
      systemInstruction: params.systemPrompt,
      temperature: 0.2,
      maxOutputTokens: 900,
    },
  });
  const text = (response.text || '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  const usage = response.usageMetadata;
  const inputTokens = usage?.promptTokenCount ?? 0;
  const outputTokens = usage?.candidatesTokenCount ?? 0;
  const totalTokens = usage?.totalTokenCount ?? inputTokens + outputTokens;
  return { text, inputTokens, outputTokens, totalTokens };
}

/**
 * Answers authorized admin questions using the platform's configured AI provider APIs
 * (Gemini, OpenRouter, DeepSeek, Groq) grounded strictly in real PostgreSQL production records.
 * Never fabricates statistics, never leaks API keys, and falls back gracefully to live DB summaries.
 */
export async function answerAdminAssistantQuestion(
  adminUid: string,
  adminRole: string,
  questionRaw: string,
  rawHistory?: AssistantHistoryMessage[]
): Promise<AiAdminAssistantReply> {
  const question = questionRaw.trim();
  const now = new Date();

  // Safety guard: never run destructive actions from assistant chat
  if (/(delete all|drop table|truncate|wipe database|suspend all|reset database|ban all|futa wote|futa database)/i.test(question)) {
    return {
      answer:
        'For platform safety, the AI Admin Assistant cannot execute destructive actions (delete, drop, wipe, or bulk suspend) directly. Please use the dedicated Admin Controls with explicit confirmation.',
      citations: [{ label: 'Safety Guard', value: 'Read-only intelligence mode' }],
      generatedAt: now.toISOString(),
      requiresConfirmation: true,
      dataSource: 'live_postgresql',
      aiConnected: true,
      providerUsed: 'postgresql_direct',
      modelUsed: 'safety-guard',
    };
  }

  const snap = await collectTelemetrySnapshot(adminUid, adminRole);
  const cfg = await getEffectiveGeminiRuntimeConfig();
  const history = sanitizeHistory(rawHistory);

  const candidates: Array<
    | { provider: 'gemini'; apiKey: string; model: string }
    | { provider: 'openrouter' | 'deepseek' | 'groq'; apiKey: string; model: string }
  > = [];

  if (cfg.apiKey) {
    candidates.push({ provider: 'gemini', apiKey: cfg.apiKey, model: cfg.activeModel });
    if (cfg.fallbackModel && cfg.fallbackModel !== cfg.activeModel) {
      candidates.push({ provider: 'gemini', apiKey: cfg.apiKey, model: cfg.fallbackModel });
    }
  }
  if (cfg.openrouterApiKey) {
    candidates.push({
      provider: 'openrouter',
      apiKey: cfg.openrouterApiKey,
      model: cfg.coderModel && cfg.coderModel.includes('/') ? cfg.coderModel : 'deepseek/deepseek-chat-v3-0324',
    });
  }
  if (cfg.deepseekApiKey) {
    candidates.push({
      provider: 'deepseek',
      apiKey: cfg.deepseekApiKey,
      model: 'deepseek-chat',
    });
  }
  if (cfg.groqApiKey) {
    candidates.push({
      provider: 'groq',
      apiKey: cfg.groqApiKey,
      model: 'llama-3.3-70b-versatile',
    });
  }

  if (candidates.length === 0) {
    const direct = buildDirectAnswer(question, snap);
    return {
      answer: direct.answer,
      citations: direct.citations,
      generatedAt: now.toISOString(),
      dataSource: 'live_postgresql',
      aiConnected: false,
      providerUsed: 'postgresql_direct',
      modelUsed: 'postgresql-telemetry',
      fallbackNote: 'No AI provider API key is configured yet. Add Gemini, OpenRouter, DeepSeek, or Groq in Multi-Agent AI & Keys to enable full conversational AI answers.',
    };
  }

  const systemPrompt = [
    'You are the SELVIX AI Admin Assistant for the SELVIX AI BUILDER Enterprise Super Admin Console.',
    'Answer strictly using the verified LIVE POSTGRESQL TELEMETRY JSON provided below.',
    'Rules:',
    '1. Never invent, guess, or fabricate numbers, users, revenue, errors, or timestamps.',
    '2. Clearly label AI API cost figures as estimates.',
    '3. Respond in the same language as the admin (English or Swahili).',
    '4. Be concise, crisp, and actionable for an executive administrator.',
    '5. You are read-only and never perform destructive actions or reveal API keys/secrets.',
    '',
    'LIVE_POSTGRESQL_TELEMETRY:',
    JSON.stringify(snap),
  ].join('\n');

  let lastErr = '';
  for (const cand of candidates) {
    const startedAt = Date.now();
    try {
      const result =
        cand.provider === 'gemini'
          ? await callGeminiProvider({
              apiKey: cand.apiKey,
              model: cand.model,
              systemPrompt,
              history,
              question,
            })
          : await callOpenAiCompatibleProvider({
              provider: cand.provider,
              apiKey: cand.apiKey,
              model: cand.model,
              systemPrompt,
              history,
              question,
            });

      void recordAiUsageLog({
        provider: cand.provider,
        model: cand.model,
        agentRole: 'admin_assistant',
        userUid: adminUid,
        requestType: 'admin_assistant',
        status: 'success',
        latencyMs: Date.now() - startedAt,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        totalTokens: result.totalTokens,
      });

      return {
        answer: result.text,
        citations: buildCompactCitations(snap),
        generatedAt: new Date().toISOString(),
        dataSource: 'live_postgresql',
        aiConnected: true,
        providerUsed: cand.provider,
        modelUsed: cand.model,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
      void recordAiUsageLog({
        provider: cand.provider,
        model: cand.model,
        agentRole: 'admin_assistant',
        userUid: adminUid,
        requestType: 'admin_assistant',
        status: 'failed',
        latencyMs: Date.now() - startedAt,
        errorMessage: lastErr,
      });
    }
  }

  // Graceful fallback to deterministic live PostgreSQL answer if all provider calls failed
  const direct = buildDirectAnswer(question, snap);
  return {
    answer: direct.answer,
    citations: direct.citations,
    generatedAt: new Date().toISOString(),
    dataSource: 'live_postgresql',
    aiConnected: true,
    providerUsed: 'postgresql_direct',
    modelUsed: 'postgresql-telemetry',
    fallbackNote: `Live AI provider fallback used (${lastErr.slice(0, 140)}). Answer above is pulled directly from PostgreSQL.`,
  };
}
