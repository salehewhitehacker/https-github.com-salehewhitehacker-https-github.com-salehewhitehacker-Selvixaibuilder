import { desc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { aiBudgetSettings, aiUsageLogs, securityEvents } from '../../../db/schema.ts';

export interface ParsedDeviceInfo {
  deviceCategory: 'Desktop' | 'Mobile' | 'Tablet' | 'Bot' | 'Unknown';
  os: string;
  browser: string;
}

/**
 * Masks an IP address for general analytics views to protect user privacy.
 * IPv4: 197.250.34.81 -> 197.250.34.xxx
 * IPv6: 2001:db8:85a3::8a2e:370:7334 -> 2001:db8:85a3::xxxx
 */
export function maskIpAddress(ip: string | null | undefined): string {
  if (!ip) return 'unknown';
  const trimmed = ip.trim().replace(/^::ffff:/i, '');
  if (!trimmed || trimmed === 'unknown') return 'unknown';

  if (trimmed.includes('.')) {
    const parts = trimmed.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
    }
    return 'masked';
  }
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts.slice(0, 3).join(':')}::xxxx`;
    }
    return 'masked';
  }
  return 'masked';
}

export function parseUserAgent(uaRaw: string | null | undefined): ParsedDeviceInfo {
  const ua = (uaRaw || '').trim();
  if (!ua) {
    return { deviceCategory: 'Unknown', os: 'Unknown', browser: 'Unknown' };
  }
  const lower = ua.toLowerCase();

  let deviceCategory: ParsedDeviceInfo['deviceCategory'] = 'Desktop';
  if (/bot|crawl|spider|slurp|curl|wget/i.test(lower)) {
    deviceCategory = 'Bot';
  } else if (/ipad|tablet|playbook|silk/i.test(lower)) {
    deviceCategory = 'Tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|opera mini|iemobile/i.test(lower)) {
    deviceCategory = 'Mobile';
  }

  let os = 'Other';
  if (/windows nt 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/linux/i.test(ua)) os = 'Linux';
  else if (/cros/i.test(ua)) os = 'ChromeOS';

  let browser = 'Other';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/chrome\/|crios\//i.test(ua)) browser = 'Chrome';
  else if (/firefox\/|fxios\//i.test(ua)) browser = 'Firefox';
  else if (/safari\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';

  return { deviceCategory, os, browser };
}

/**
 * Default reference rates per 1M tokens (USD) used strictly for clearly labeled ESTIMATES
 * when the admin has not configured custom provider pricing in ai_budget_settings.
 */
export const DEFAULT_MODEL_PRICING_USD_PER_1M: Record<
  string,
  { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }
> = {
  gemini: { inputPer1MTokensUsd: 0.3, outputPer1MTokensUsd: 1.2 },
  openrouter: { inputPer1MTokensUsd: 0.5, outputPer1MTokensUsd: 1.5 },
  deepseek: { inputPer1MTokensUsd: 0.27, outputPer1MTokensUsd: 1.1 },
  groq: { inputPer1MTokensUsd: 0.2, outputPer1MTokensUsd: 0.6 },
};

export function estimateAiCostMicroUsd(
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number,
  customPricing?: Record<string, { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }>
): number {
  const safeIn = Math.max(0, Number.isFinite(inputTokens) ? inputTokens : 0);
  const safeOut = Math.max(0, Number.isFinite(outputTokens) ? outputTokens : 0);
  const normalizedProvider = provider.toLowerCase();
  const pricing =
    customPricing?.[model] ||
    customPricing?.[normalizedProvider] ||
    DEFAULT_MODEL_PRICING_USD_PER_1M[normalizedProvider] ||
    { inputPer1MTokensUsd: 0.3, outputPer1MTokensUsd: 1.2 };

  const costUsd =
    (safeIn / 1_000_000) * Math.max(0, pricing.inputPer1MTokensUsd) +
    (safeOut / 1_000_000) * Math.max(0, pricing.outputPer1MTokensUsd);
  return Math.max(0, Math.round(costUsd * 1_000_000));
}

export async function recordAiUsageLog(params: {
  provider: string;
  model: string;
  agentRole?: string;
  userUid?: string | null;
  projectId?: string | null;
  requestType?: string;
  status: 'success' | 'failed';
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    await withRlsContext('system', 'system_ai_runtime', async (tx) => {
      const budgetRows = await tx
        .select({ providerPricingJson: aiBudgetSettings.providerPricingJson })
        .from(aiBudgetSettings)
        .where(eq(aiBudgetSettings.id, 'default'));
      const customPricing = budgetRows[0]?.providerPricingJson ?? {};
      const inTok = Math.max(0, Math.round(params.inputTokens ?? 0));
      const outTok = Math.max(0, Math.round(params.outputTokens ?? 0));
      const totTok = Math.max(inTok + outTok, Math.round(params.totalTokens ?? 0));
      const estimatedCostMicroUsd = estimateAiCostMicroUsd(
        params.provider,
        params.model,
        inTok,
        outTok,
        customPricing
      );

      await tx.insert(aiUsageLogs).values({
        provider: params.provider.slice(0, 40),
        model: params.model.slice(0, 120),
        agentRole: (params.agentRole || 'coder').slice(0, 40),
        userUid: params.userUid ? params.userUid.slice(0, 120) : null,
        projectId: params.projectId ? params.projectId.slice(0, 120) : null,
        requestType: (params.requestType || 'build').slice(0, 40),
        status: params.status,
        latencyMs: Math.max(0, Math.round(params.latencyMs ?? 0)),
        inputTokens: inTok,
        outputTokens: outTok,
        totalTokens: totTok,
        estimatedCostMicroUsd,
        errorMessage: params.errorMessage ? params.errorMessage.slice(0, 400) : null,
      });
    });
  } catch (err) {
    console.warn('[AI Usage Log Warning]', err instanceof Error ? err.message : err);
  }
}

/**
 * Records a security/login/device event without ever storing passwords, tokens, or secrets.
 */
export async function recordSecurityEvent(params: {
  userUid?: string | null;
  email?: string | null;
  eventType:
    | 'login_success'
    | 'login_failed'
    | 'signup'
    | 'google_signup'
    | 'new_device'
    | 'ip_change'
    | 'session_revoked'
    | 'admin_action'
    | 'rate_limit';
  severity?: 'low' | 'medium' | 'high' | 'critical';
  riskScore?: number;
  ipAddress?: string | null;
  userAgent?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  region?: string | null;
  city?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const device = parseUserAgent(params.userAgent);
    let severity = params.severity ?? 'low';
    let riskScore = params.riskScore ?? 10;

    if (params.eventType === 'login_failed') {
      severity = params.severity ?? 'medium';
      riskScore = Math.max(riskScore, 45);
    } else if (params.eventType === 'rate_limit') {
      severity = 'high';
      riskScore = Math.max(riskScore, 75);
    } else if (params.eventType === 'ip_change' || params.eventType === 'new_device') {
      severity = 'medium';
      riskScore = Math.max(riskScore, 50);
    }

    await withRlsContext('system', 'system_auth', async (tx) => {
      // Detect new device / IP change heuristically on successful login
      if (params.userUid && params.eventType === 'login_success') {
        const recent = await tx
          .select({
            ipAddress: securityEvents.ipAddress,
            browser: securityEvents.browser,
            os: securityEvents.os,
          })
          .from(securityEvents)
          .where(eq(securityEvents.userUid, params.userUid))
          .orderBy(desc(securityEvents.createdAt))
          .limit(5);

        if (recent.length > 0) {
          const seenSameDevice = recent.some(
            (r) => r.browser === device.browser && r.os === device.os
          );
          if (!seenSameDevice) {
            riskScore = Math.max(riskScore, 40);
            severity = severity === 'low' ? 'medium' : severity;
          }
          const seenSameIp =
            params.ipAddress && recent.some((r) => r.ipAddress === params.ipAddress);
          if (params.ipAddress && !seenSameIp) {
            riskScore = Math.max(riskScore, 35);
          }
        }
      }

      await tx.insert(securityEvents).values({
        userUid: params.userUid ? params.userUid.slice(0, 120) : null,
        email: params.email ? params.email.toLowerCase().slice(0, 160) : null,
        eventType: params.eventType,
        severity,
        riskScore: Math.min(100, Math.max(0, riskScore)),
        ipAddress: params.ipAddress ? params.ipAddress.slice(0, 80) : null,
        countryCode: params.countryCode ? params.countryCode.slice(0, 4).toUpperCase() : null,
        countryName: params.countryName ? params.countryName.slice(0, 80) : null,
        region: params.region ? params.region.slice(0, 80) : null,
        city: params.city ? params.city.slice(0, 80) : null,
        deviceCategory: device.deviceCategory,
        os: device.os,
        browser: device.browser,
        userAgent: params.userAgent ? params.userAgent.slice(0, 260) : null,
        status: severity === 'high' || severity === 'critical' ? 'flagged' : 'recorded',
        detailsJson: params.details ?? {},
      });
    });
  } catch (err) {
    console.warn('[Security Event Log Warning]', err instanceof Error ? err.message : err);
  }
}

export function isValidPublicHostname(hostname: string): boolean {
  const cleaned = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!cleaned || cleaned.length > 253) return false;
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned) ||
    cleaned.includes(':')
  ) {
    return false;
  }
  return /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z]{2,}$/.test(cleaned);
}
