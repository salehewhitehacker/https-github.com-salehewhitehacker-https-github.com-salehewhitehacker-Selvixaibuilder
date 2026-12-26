import crypto from 'crypto';
import { desc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { otpDeliveryLogs } from '../../db/schema.ts';
import { constantTimeCompare } from './admin/cryptoSecurity.ts';

const DEFAULT_NEXTSMS_BASE_URL = 'https://messaging-service.co.tz';
const DEFAULT_WHATSAPP_ENDPOINT_PATH = '/api/whatsapp/v2/text/single';
const ALLOWED_NEXTSMS_HOSTS = new Set(['messaging-service.co.tz', 'www.messaging-service.co.tz']);

export interface NextSmsConfigStatus {
  configured: boolean;
  baseUrlValid: boolean;
  hasAuthCredentials: boolean;
  authMode: 'bearer' | 'basic' | 'none';
  hasSender: boolean;
  hasAuthTemplate: boolean;
  templateLanguage: string;
  includeButtonParam: boolean;
  callbackTokenConfigured: boolean;
  testMode: boolean;
  hasTestPath: boolean;
}

export interface WhatsAppOtpSendResult {
  ok: boolean;
  status: 'sent' | 'failed' | 'test_mode';
  providerMessageId: string | null;
  errorCode: string | null;
  errorSummary: string | null;
  isTest: boolean;
}

/**
 * Normalizes a Tanzanian or international phone number into digits-only E.164 (no leading '+').
 * Examples:
 *  - "0750012345" -> "255750012345"
 *  - "+255 750 012 345" -> "255750012345"
 *  - "750012345" -> "255750012345"
 *  - "255750012345" -> "255750012345"
 */
export function normalizePhoneNumber(rawInput: string): string | null {
  if (typeof rawInput !== 'string') return null;
  const cleaned = rawInput.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;

  let normalized = cleaned;
  if (normalized.startsWith('00')) {
    normalized = normalized.slice(2);
  }
  if (normalized.startsWith('0') && normalized.length === 10) {
    normalized = `255${normalized.slice(1)}`;
  } else if (normalized.length === 9 && /^[67]/.test(normalized)) {
    normalized = `255${normalized}`;
  }

  if (normalized.length < 10 || normalized.length > 15) {
    return null;
  }
  return normalized;
}

/**
 * Masks a phone number strictly hiding trailing digits with stars.
 * Example: "255750012345" -> "07500***"
 * Never exposes the ending digits of the phone number.
 */
export function maskPhoneNumber(rawInput: string | null | undefined): string {
  if (!rawInput || typeof rawInput !== 'string') return '***';
  const normalized = normalizePhoneNumber(rawInput) || rawInput.replace(/\D/g, '');
  if (!normalized) return '***';

  // Prefer local leading format (e.g. 07500***) for Tanzania numbers
  const display = normalized.startsWith('255') && normalized.length === 12
    ? `0${normalized.slice(3)}`
    : normalized;

  if (display.length <= 4) {
    return `${display.slice(0, 2)}***`;
  }
  const visiblePrefixLen = Math.min(5, Math.max(3, display.length - 5));
  return `${display.slice(0, visiblePrefixLen)}***`;
}

/**
 * Masks an email address so attackers cannot enumerate or identify owner login emails.
 * Example: "admin@example.com" -> "ad***@ex***.com"
 */
export function maskEmailAddress(rawEmail: string | null | undefined): string {
  if (!rawEmail || typeof rawEmail !== 'string') return '***@***.***';
  const trimmed = rawEmail.trim().toLowerCase();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return '***@***.***';

  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const maskedLocal =
    local.length <= 2 ? `${local[0] || '*'}***` : `${local.slice(0, 2)}***`;

  const dotIdx = domain.lastIndexOf('.');
  if (dotIdx <= 0) {
    return `${maskedLocal}@${domain.slice(0, 2)}***`;
  }
  const domainName = domain.slice(0, dotIdx);
  const tld = domain.slice(dotIdx);
  const maskedDomainName =
    domainName.length <= 2 ? `${domainName[0] || '*'}***` : `${domainName.slice(0, 2)}***`;
  return `${maskedLocal}@${maskedDomainName}${tld}`;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // Check IPv4 private/loopback/link-local ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function resolveValidatedBaseUrl(): string | null {
  const raw = (process.env.NEXTSMS_BASE_URL || DEFAULT_NEXTSMS_BASE_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;

    const host = parsed.hostname.toLowerCase();
    const isDefaultAllowed =
      ALLOWED_NEXTSMS_HOSTS.has(host) || host.endsWith('.messaging-service.co.tz');
    const explicitOverrideAllowed = process.env.NEXTSMS_ALLOW_CUSTOM_HOST === 'true';

    if (!isDefaultAllowed && !explicitOverrideAllowed) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function resolveSafePath(rawPath: string | undefined, fallbackPath: string): string {
  const candidate = (rawPath || fallbackPath).trim();
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('..')) {
    return fallbackPath;
  }
  return candidate;
}

function getNextSmsAuthHeader(): { header: string | null; mode: 'bearer' | 'basic' | 'none' } {
  const apiToken = process.env.NEXTSMS_API_TOKEN?.trim();
  if (apiToken) {
    return { header: `Bearer ${apiToken}`, mode: 'bearer' };
  }
  const username = process.env.NEXTSMS_USERNAME?.trim();
  const password = process.env.NEXTSMS_PASSWORD?.trim();
  if (username && password) {
    const encoded = Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
    return { header: `Basic ${encoded}`, mode: 'basic' };
  }
  return { header: null, mode: 'none' };
}

export function isNextSmsConfigured(): boolean {
  const status = getNextSmsConfigStatus();
  return status.configured;
}

/**
 * Returns non-sensitive configuration booleans only. NEVER exposes keys, tokens, or passwords.
 */
export function getNextSmsConfigStatus(): NextSmsConfigStatus {
  const baseUrl = resolveValidatedBaseUrl();
  const auth = getNextSmsAuthHeader();
  const hasSender = Boolean(process.env.NEXTSMS_WHATSAPP_FROM?.trim());
  const hasAuthTemplate = Boolean(process.env.NEXTSMS_WA_AUTH_TEMPLATE?.trim());
  const templateLanguage = (process.env.NEXTSMS_WA_TEMPLATE_LANG || 'en').trim() || 'en';
  const includeButtonParam =
    (process.env.NEXTSMS_WA_INCLUDE_BUTTON_PARAM || 'true').trim().toLowerCase() !== 'false';
  const callbackTokenConfigured = Boolean(process.env.NEXTSMS_CALLBACK_TOKEN?.trim());
  const testMode =
    (process.env.NEXTSMS_TEST_MODE || 'false').trim().toLowerCase() === 'true';
  const hasTestPath = Boolean(process.env.NEXTSMS_TEST_PATH?.trim());

  return {
    configured: Boolean(baseUrl && auth.header && hasAuthTemplate),
    baseUrlValid: Boolean(baseUrl),
    hasAuthCredentials: Boolean(auth.header),
    authMode: auth.mode,
    hasSender,
    hasAuthTemplate,
    templateLanguage,
    includeButtonParam,
    callbackTokenConfigured,
    testMode,
    hasTestPath,
  };
}

/**
 * Verifies the incoming NextSMS delivery callback token using constant-time comparison.
 * Fails closed (returns false) when NEXTSMS_CALLBACK_TOKEN is not configured on the server.
 */
export function verifyNextSmsCallbackToken(candidateToken: string | null | undefined): boolean {
  const expected = process.env.NEXTSMS_CALLBACK_TOKEN?.trim();
  if (!expected || expected.length < 8) return false;
  if (!candidateToken || typeof candidateToken !== 'string') return false;
  const cleaned = candidateToken.trim();
  if (!cleaned) return false;
  return constantTimeCompare(cleaned, expected);
}

/**
 * Verifies optional HMAC-SHA256 webhook signature (`timestamp.rawBody`) using NEXTSMS_CALLBACK_TOKEN.
 * Rejects stale timestamps outside ±5 minutes and fails closed when unconfigured.
 */
export function verifyNextSmsCallbackSignature(params: {
  rawBody: Buffer | string | null | undefined;
  timestampHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  toleranceSeconds?: number;
}): boolean {
  const secret = process.env.NEXTSMS_CALLBACK_TOKEN?.trim();
  if (!secret || secret.length < 8) return false;
  if (!params.rawBody || !params.timestampHeader || !params.signatureHeader) return false;

  const tsStr = params.timestampHeader.trim();
  if (!/^\d{10,13}$/.test(tsStr)) return false;
  const tsMs = tsStr.length === 13 ? Number(tsStr) : Number(tsStr) * 1000;
  const toleranceMs = (params.toleranceSeconds ?? 300) * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > toleranceMs) {
    return false;
  }

  const sigCleaned = params.signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(sigCleaned)) return false;

  const bodyStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : params.rawBody;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${tsStr}.${bodyStr}`)
    .digest('hex');

  return constantTimeCompare(sigCleaned.toLowerCase(), expectedHex.toLowerCase());
}

/**
 * Removes any potentially sensitive OTP/secret fields and masks phone numbers before storing webhook payloads.
 */
export function sanitizeCallbackPayload(raw: unknown, depth = 0): Record<string, unknown> {
  if (depth > 3 || !raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const input = raw as Record<string, unknown>;
  const safe: Record<string, unknown> = {};
  const blockedKeys = /otp|code|pin|password|token|secret|authorization|credential|signature|apikey|api_key/i;
  const phoneKeys = /^(to|recipient|msisdn|phone|mobile|destination)$/i;

  for (const [key, value] of Object.entries(input).slice(0, 24)) {
    if (blockedKeys.test(key)) continue;
    if (phoneKeys.test(key) && typeof value === 'string') {
      safe[key] = maskPhoneNumber(value);
      continue;
    }
    if (typeof value === 'string') {
      safe[key] = value.slice(0, 200);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      safe[key] = value;
    } else if (Array.isArray(value)) {
      safe[key] = value
        .slice(0, 10)
        .map((item) =>
          item && typeof item === 'object' ? sanitizeCallbackPayload(item, depth + 1) : typeof item === 'string' ? item.slice(0, 120) : item
        );
    } else if (typeof value === 'object') {
      safe[key] = sanitizeCallbackPayload(value, depth + 1);
    }
  }
  return safe;
}

const DELIVERY_STATUS_RANK: Record<string, number> = {
  queued: 0,
  test_mode: 0,
  sent: 1,
  delivered: 2,
  failed: 2,
  read: 3,
};

export interface CallbackUpdateResult {
  matched: boolean;
  updated: boolean;
  duplicate: boolean;
  currentStatus?: string;
}

export async function recordOtpDeliveryLog(params: {
  challengeId?: string | null;
  provider: 'nextsms_whatsapp' | 'email';
  providerMessageId?: string | null;
  destinationMasked: string;
  purpose: string;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'test_mode';
  isTest?: boolean;
  errorCode?: string | null;
  errorSummary?: string | null;
  callbackPayloadJson?: Record<string, unknown>;
}): Promise<void> {
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx.insert(otpDeliveryLogs).values({
        challengeId: params.challengeId ?? null,
        provider: params.provider,
        providerMessageId: params.providerMessageId ?? null,
        destinationMasked: params.destinationMasked,
        purpose: params.purpose,
        status: params.status,
        isTest: Boolean(params.isTest),
        errorCode: params.errorCode ? params.errorCode.slice(0, 64) : null,
        errorSummary: params.errorSummary ? params.errorSummary.slice(0, 260) : null,
        callbackPayloadJson: params.callbackPayloadJson ?? {},
      });
    });
  } catch (err) {
    console.warn('[OTP Delivery Log Warning]', err instanceof Error ? err.message : err);
  }
}

export async function updateOtpDeliveryFromCallback(params: {
  providerMessageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  eventId: string;
  errorCode?: string | null;
  errorSummary?: string | null;
  sanitizedPayload: Record<string, unknown>;
}): Promise<CallbackUpdateResult> {
  const msgId = params.providerMessageId.trim();
  if (!msgId) return { matched: false, updated: false, duplicate: false };

  try {
    return await withRlsContext('system', 'system_auth', async (tx) => {
      const existingRows = await tx
        .select({
          id: otpDeliveryLogs.id,
          status: otpDeliveryLogs.status,
          callbackPayloadJson: otpDeliveryLogs.callbackPayloadJson,
        })
        .from(otpDeliveryLogs)
        .where(eq(otpDeliveryLogs.providerMessageId, msgId))
        .limit(1);

      const existing = existingRows[0];
      if (!existing) {
        return { matched: false, updated: false, duplicate: false };
      }

      const prevMeta = (existing.callbackPayloadJson ?? {}) as Record<string, unknown>;
      const prevEvents = Array.isArray(prevMeta.processedEventIds)
        ? prevMeta.processedEventIds.filter((e): e is string => typeof e === 'string')
        : [];

      // Exact event idempotency check
      if (prevEvents.includes(params.eventId)) {
        return {
          matched: true,
          updated: false,
          duplicate: true,
          currentStatus: existing.status,
        };
      }

      // Monotonic transition check: never downgrade delivered/read back to sent or failed
      const currentRank = DELIVERY_STATUS_RANK[existing.status] ?? 0;
      const incomingRank = DELIVERY_STATUS_RANK[params.status] ?? 0;
      const isSameStatus = existing.status === params.status;
      const isRegression =
        incomingRank < currentRank ||
        (existing.status === 'delivered' && params.status === 'failed');

      const nextEvents = [...prevEvents.slice(-24), params.eventId];
      if (isSameStatus || isRegression) {
        await tx
          .update(otpDeliveryLogs)
          .set({
            callbackPayloadJson: {
              ...prevMeta,
              processedEventIds: nextEvents,
            },
            updatedAt: new Date(),
          })
          .where(eq(otpDeliveryLogs.id, existing.id));

        return {
          matched: true,
          updated: false,
          duplicate: isSameStatus,
          currentStatus: existing.status,
        };
      }

      await tx
        .update(otpDeliveryLogs)
        .set({
          status: params.status,
          errorCode: params.errorCode ? params.errorCode.slice(0, 64) : null,
          errorSummary: params.errorSummary ? params.errorSummary.slice(0, 260) : null,
          callbackPayloadJson: {
            ...params.sanitizedPayload,
            processedEventIds: nextEvents,
            lastEventId: params.eventId,
          },
          updatedAt: new Date(),
        })
        .where(eq(otpDeliveryLogs.id, existing.id));

      return {
        matched: true,
        updated: true,
        duplicate: false,
        currentStatus: params.status,
      };
    });
  } catch (err) {
    console.warn('[OTP Delivery Callback Update Warning]', err instanceof Error ? err.message : err);
    return { matched: false, updated: false, duplicate: false };
  }
}

export async function listRecentOtpDeliveryLogs(limit = 30) {
  const safeLimit = Math.max(1, Math.min(100, Number.isFinite(limit) ? limit : 30));
  return withRlsContext('system', 'system_auth', async (tx) => {
    return tx
      .select({
        id: otpDeliveryLogs.id,
        challengeId: otpDeliveryLogs.challengeId,
        provider: otpDeliveryLogs.provider,
        providerMessageId: otpDeliveryLogs.providerMessageId,
        destinationMasked: otpDeliveryLogs.destinationMasked,
        purpose: otpDeliveryLogs.purpose,
        status: otpDeliveryLogs.status,
        isTest: otpDeliveryLogs.isTest,
        errorCode: otpDeliveryLogs.errorCode,
        errorSummary: otpDeliveryLogs.errorSummary,
        createdAt: otpDeliveryLogs.createdAt,
        updatedAt: otpDeliveryLogs.updatedAt,
      })
      .from(otpDeliveryLogs)
      .orderBy(desc(otpDeliveryLogs.createdAt))
      .limit(safeLimit);
  });
}

function extractMessageId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;

  if (typeof obj.messageId === 'string' && obj.messageId.trim()) return obj.messageId.trim();
  if (typeof obj.message_id === 'string' && obj.message_id.trim()) return obj.message_id.trim();
  if (typeof obj.id === 'string' && obj.id.trim()) return obj.id.trim();

  if (Array.isArray(obj.messages) && obj.messages.length > 0) {
    const first = obj.messages[0] as Record<string, unknown> | undefined;
    if (first && typeof first.messageId === 'string') return first.messageId;
    if (first && typeof first.id === 'string') return first.id;
  }
  if (obj.data && typeof obj.data === 'object') {
    return extractMessageId(obj.data);
  }
  return null;
}

/**
 * Dispatches an approved WhatsApp Authentication template message through NextSMS API v2.
 * Never logs or returns the OTP plaintext or API credentials.
 */
export async function sendWhatsAppAuthTemplate(params: {
  toPhone: string;
  otpCode: string;
  purpose: string;
  challengeId?: string;
  useTestEndpoint?: boolean;
}): Promise<WhatsAppOtpSendResult> {
  const normalizedTo = normalizePhoneNumber(params.toPhone);
  if (!normalizedTo) {
    return {
      ok: false,
      status: 'failed',
      providerMessageId: null,
      errorCode: 'INVALID_PHONE',
      errorSummary: 'Destination phone number is invalid.',
      isTest: Boolean(params.useTestEndpoint),
    };
  }

  const destinationMasked = maskPhoneNumber(normalizedTo);
  const baseUrl = resolveValidatedBaseUrl();
  const auth = getNextSmsAuthHeader();
  const fromSender = process.env.NEXTSMS_WHATSAPP_FROM?.trim() || '';
  const templateName = process.env.NEXTSMS_WA_AUTH_TEMPLATE?.trim() || '';
  const templateLanguage = (process.env.NEXTSMS_WA_TEMPLATE_LANG || 'en').trim() || 'en';
  const includeButtonParam =
    (process.env.NEXTSMS_WA_INCLUDE_BUTTON_PARAM || 'true').trim().toLowerCase() !== 'false';
  const envTestMode =
    (process.env.NEXTSMS_TEST_MODE || 'false').trim().toLowerCase() === 'true';
  const isTest = Boolean(params.useTestEndpoint || envTestMode);

  if (!baseUrl) {
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_whatsapp',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'NEXTSMS_BASE_URL must use HTTPS and an allowed NextSMS host.',
    });
    return {
      ok: false,
      status: 'failed',
      providerMessageId: null,
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'NextSMS base URL configuration is invalid.',
      isTest,
    };
  }

  if (!auth.header || !templateName) {
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_whatsapp',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode: 'NOT_CONFIGURED',
      errorSummary: 'NextSMS WhatsApp credentials or approved template name are not configured.',
    });
    return {
      ok: false,
      status: 'failed',
      providerMessageId: null,
      errorCode: 'NOT_CONFIGURED',
      errorSummary: 'NextSMS WhatsApp OTP is not configured on the server.',
      isTest,
    };
  }

  const endpointPath = isTest
    ? resolveSafePath(process.env.NEXTSMS_TEST_PATH, DEFAULT_WHATSAPP_ENDPOINT_PATH)
    : DEFAULT_WHATSAPP_ENDPOINT_PATH;

  const components: Array<Record<string, unknown>> = [
    {
      type: 'body',
      parameters: [{ type: 'text', text: params.otpCode }],
    },
  ];
  if (includeButtonParam) {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: params.otpCode }],
    });
  }

  // Official NextSMS WhatsApp v2 template payload (supports Meta-approved Authentication templates)
  const payload: Record<string, unknown> = {
    to: normalizedTo,
    messaging_product: 'whatsapp',
    type: 'template',
    template: {
      name: templateName,
      language: { code: templateLanguage },
      components,
    },
  };
  if (fromSender) {
    payload.from = fromSender;
  }

  try {
    const response = await fetch(`${baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        Authorization: auth.header,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    const rawText = await response.text().catch(() => '');
    let parsed: unknown = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errorCode = `HTTP_${response.status}`;
      const errorSummary = `NextSMS API rejected request with status ${response.status}.`;
      await recordOtpDeliveryLog({
        challengeId: params.challengeId,
        provider: 'nextsms_whatsapp',
        destinationMasked,
        purpose: params.purpose,
        status: 'failed',
        isTest,
        errorCode,
        errorSummary,
      });
      return {
        ok: false,
        status: 'failed',
        providerMessageId: null,
        errorCode,
        errorSummary,
        isTest,
      };
    }

    const messageId = extractMessageId(parsed);
    const finalStatus: 'sent' | 'test_mode' = isTest ? 'test_mode' : 'sent';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_whatsapp',
      providerMessageId: messageId,
      destinationMasked,
      purpose: params.purpose,
      status: finalStatus,
      isTest,
    });

    return {
      ok: true,
      status: finalStatus,
      providerMessageId: messageId,
      errorCode: null,
      errorSummary: null,
      isTest,
    };
  } catch (err) {
    const errorCode = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    const errorSummary = 'Unable to reach NextSMS WhatsApp API within timeout.';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_whatsapp',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode,
      errorSummary,
    });
    return {
      ok: false,
      status: 'failed',
      providerMessageId: null,
      errorCode,
      errorSummary,
      isTest,
    };
  }
}

/**
 * Dispatches a lightweight WhatsApp security alert via NextSMS v2 single text endpoint.
 * Used for login alerts and suspicious-activity notifications. Never includes secrets or OTPs.
 */
export async function sendWhatsAppSecurityAlert(params: {
  toPhone: string;
  messageText: string;
  purpose: string;
}): Promise<boolean> {
  const normalizedTo = normalizePhoneNumber(params.toPhone);
  if (!normalizedTo) return false;

  const baseUrl = resolveValidatedBaseUrl();
  const auth = getNextSmsAuthHeader();
  if (!baseUrl || !auth.header) return false;

  const envTestMode =
    (process.env.NEXTSMS_TEST_MODE || 'false').trim().toLowerCase() === 'true';
  const endpointPath = envTestMode
    ? resolveSafePath(process.env.NEXTSMS_TEST_PATH, DEFAULT_WHATSAPP_ENDPOINT_PATH)
    : DEFAULT_WHATSAPP_ENDPOINT_PATH;

  const payload: Record<string, unknown> = {
    to: normalizedTo,
    messaging_product: 'whatsapp',
    type: 'text',
    text: { body: params.messageText.slice(0, 600) },
  };
  const fromSender = process.env.NEXTSMS_WHATSAPP_FROM?.trim();
  if (fromSender) {
    payload.from = fromSender;
  }

  try {
    const response = await fetch(`${baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        Authorization: auth.header,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    await recordOtpDeliveryLog({
      provider: 'nextsms_whatsapp',
      destinationMasked: maskPhoneNumber(normalizedTo),
      purpose: params.purpose,
      status: response.ok ? (envTestMode ? 'test_mode' : 'sent') : 'failed',
      isTest: envTestMode,
      errorCode: response.ok ? null : `HTTP_${response.status}`,
      errorSummary: response.ok ? null : `Alert dispatch returned HTTP ${response.status}.`,
    });

    return response.ok;
  } catch {
    return false;
  }
}
