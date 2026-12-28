import crypto from 'crypto';
import { desc, eq } from 'drizzle-orm';
import { ensureAdminMfaNextSmsColumn, withRlsContext } from '../../db/index.ts';
import { adminMfaSettings, otpDeliveryLogs } from '../../db/schema.ts';
import {
  constantTimeCompare,
  decryptSecret,
  encryptSecret,
  maskApiKey,
} from './admin/cryptoSecurity.ts';

const DEFAULT_NEXTSMS_BASE_URL = 'https://messaging-service.co.tz';
const DEFAULT_WHATSAPP_ENDPOINT_PATH = '/api/whatsapp/v2/text/single';
const DEFAULT_TEST_ENDPOINT_PATH = '/api/whatsapp/v2/test/text/single';
const DEFAULT_SMS_LIVE_PATH = '/api/sms/v2/text/single';
const DEFAULT_SMS_TEST_PATH = '/api/sms/v2/test/text/single';
const LEGACY_SMS_LIVE_PATH = '/api/sms/v1/text/single';
const LEGACY_SMS_TEST_PATH = '/api/sms/v1/test/text/single';
const DEFAULT_SMS_MESSAGE_TEMPLATE =
  'Selvix AI Builder: Code yako ya uthibitisho ni {{code}}. Itaisha baada ya dakika 5. Usimpe mtu yeyote.';
const DEFAULT_CALLBACK_WEBHOOK_URL = 'https://builder.selvixtech.online/api/webhooks/nextsms/delivery';
const ALLOWED_NEXTSMS_HOSTS = new Set(['messaging-service.co.tz', 'www.messaging-service.co.tz']);

export interface NextSmsStoredConfig {
  baseUrl?: string;
  allowCustomHost?: boolean;
  apiToken?: string;
  username?: string;
  password?: string;
  // SMS OTP (Sender ID) — ready to use immediately while WhatsApp template is pending
  smsOtpEnabled?: boolean;
  smsSenderId?: string;
  smsLivePath?: string;
  smsTestPath?: string;
  smsMessageTemplate?: string;
  // WhatsApp API v2
  whatsappFrom?: string;
  waAuthTemplate?: string;
  waTemplateLang?: string;
  waIncludeButtonParam?: boolean;
  callbackToken?: string;
  testPath?: string;
  testMode?: boolean;
}

export interface NextSmsEffectiveConfig {
  baseUrl: string;
  allowCustomHost: boolean;
  apiToken: string;
  username: string;
  password: string;
  smsOtpEnabled: boolean;
  smsSenderId: string;
  smsLivePath: string;
  smsTestPath: string;
  smsMessageTemplate: string;
  whatsappFrom: string;
  waAuthTemplate: string;
  waTemplateLang: string;
  waIncludeButtonParam: boolean;
  callbackToken: string;
  testPath: string;
  testMode: boolean;
  source: 'admin_db' | 'env' | 'mixed' | 'none';
}

export interface NextSmsConfigStatus {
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

export interface NextSmsCredentialsPatch {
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

export interface WhatsAppOtpSendResult {
  ok: boolean;
  status: 'sent' | 'failed' | 'test_mode';
  channel?: 'sms' | 'whatsapp';
  providerMessageId: string | null;
  smsCount?: number;
  errorCode: string | null;
  errorSummary: string | null;
  isTest: boolean;
}

export interface NextSmsBalanceResult {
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

export interface NextSmsRemoteLogItem {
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

export interface NextSmsRemoteLogsResult {
  ok: boolean;
  endpointUsed: string | null;
  items: NextSmsRemoteLogItem[];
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
}

export interface NextSmsLocalMetrics {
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
}

export interface NextSmsDashboardSnapshot {
  config: NextSmsConfigStatus;
  balance: NextSmsBalanceResult;
  remoteLogs: NextSmsRemoteLogsResult;
  localMetrics: NextSmsLocalMetrics;
  recentDeliveryLogs: Array<{
    id: number;
    challengeId: string | null;
    provider: string;
    providerMessageId: string | null;
    destinationMasked: string;
    purpose: string;
    status: string;
    isTest: boolean;
    smsCount: number;
    senderId: string | null;
    statusGroup: string | null;
    errorCode: string | null;
    errorSummary: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  generatedAt: string;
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

function validateBaseUrlValue(rawInput: string, allowCustomHost: boolean): string | null {
  const raw = (rawInput || DEFAULT_NEXTSMS_BASE_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;

    const host = parsed.hostname.toLowerCase();
    const isDefaultAllowed =
      ALLOWED_NEXTSMS_HOSTS.has(host) || host.endsWith('.messaging-service.co.tz');

    if (!isDefaultAllowed && !allowCustomHost) {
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

// Short in-memory cache so high-volume OTP/webhook traffic avoids redundant DB reads.
// Immediately invalidated on saveNextSmsCredentials().
const CONFIG_CACHE_TTL_MS = 15_000;
let cachedDbConfig: { value: NextSmsStoredConfig | null; fetchedAt: number } | null = null;

export function invalidateNextSmsConfigCache(): void {
  cachedDbConfig = null;
}

function isMissingNextSmsColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  if (record.code === '42703') return true;
  if (
    typeof record.message === 'string' &&
    record.message.toLowerCase().includes('nextsms_config_encrypted')
  ) {
    return true;
  }
  return record.cause ? isMissingNextSmsColumnError(record.cause) : false;
}

async function loadStoredNextSmsConfigFromDb(): Promise<NextSmsStoredConfig | null> {
  const now = Date.now();
  if (cachedDbConfig && now - cachedDbConfig.fetchedAt < CONFIG_CACHE_TTL_MS) {
    return cachedDbConfig.value;
  }
  try {
    const rows = await withRlsContext('system', 'system_auth', async (tx) => {
      return tx
        .select({ nextsmsConfigEncrypted: adminMfaSettings.nextsmsConfigEncrypted })
        .from(adminMfaSettings)
        .where(eq(adminMfaSettings.id, 'default'))
        .limit(1);
    });
    const cipher = rows[0]?.nextsmsConfigEncrypted;
    if (!cipher) {
      cachedDbConfig = { value: null, fetchedAt: now };
      return null;
    }
    const plain = decryptSecret(cipher);
    if (!plain) {
      cachedDbConfig = { value: null, fetchedAt: now };
      return null;
    }
    const parsed = JSON.parse(plain) as unknown;
    const result =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as NextSmsStoredConfig)
        : null;
    cachedDbConfig = { value: result, fetchedAt: now };
    return result;
  } catch (err) {
    if (isMissingNextSmsColumnError(err)) {
      await ensureAdminMfaNextSmsColumn();
    }
    return null;
  }
}

export async function getEffectiveNextSmsConfig(): Promise<NextSmsEffectiveConfig> {
  const db = await loadStoredNextSmsConfigFromDb();

  let usedDb = false;
  let usedEnv = false;

  const pickStr = (dbVal: string | undefined, envVal: string | undefined, fallback = ''): string => {
    const d = typeof dbVal === 'string' ? dbVal.trim() : '';
    if (d) {
      usedDb = true;
      return d;
    }
    const e = typeof envVal === 'string' ? envVal.trim() : '';
    if (e) {
      usedEnv = true;
      return e;
    }
    return fallback;
  };

  const baseUrl = pickStr(db?.baseUrl, process.env.NEXTSMS_BASE_URL, DEFAULT_NEXTSMS_BASE_URL);
  const allowCustomHost =
    typeof db?.allowCustomHost === 'boolean'
      ? db.allowCustomHost
      : process.env.NEXTSMS_ALLOW_CUSTOM_HOST === 'true';
  const apiToken = pickStr(db?.apiToken, process.env.NEXTSMS_API_TOKEN);
  const username = pickStr(db?.username, process.env.NEXTSMS_USERNAME);
  const password = pickStr(db?.password, process.env.NEXTSMS_PASSWORD);
  const smsOtpEnabled =
    typeof db?.smsOtpEnabled === 'boolean'
      ? db.smsOtpEnabled
      : (process.env.NEXTSMS_SMS_OTP_ENABLED || 'false').trim().toLowerCase() === 'true';
  const smsSenderId = pickStr(db?.smsSenderId, process.env.NEXTSMS_SMS_SENDER_ID);
  const smsLivePath = pickStr(db?.smsLivePath, process.env.NEXTSMS_SMS_LIVE_PATH, DEFAULT_SMS_LIVE_PATH);
  const smsTestPath = pickStr(db?.smsTestPath, process.env.NEXTSMS_SMS_TEST_PATH, DEFAULT_SMS_TEST_PATH);
  const smsMessageTemplate = pickStr(
    db?.smsMessageTemplate,
    process.env.NEXTSMS_SMS_OTP_TEMPLATE,
    DEFAULT_SMS_MESSAGE_TEMPLATE
  );
  const whatsappFrom = pickStr(db?.whatsappFrom, process.env.NEXTSMS_WHATSAPP_FROM);
  const waAuthTemplate = pickStr(db?.waAuthTemplate, process.env.NEXTSMS_WA_AUTH_TEMPLATE);
  const waTemplateLang = pickStr(db?.waTemplateLang, process.env.NEXTSMS_WA_TEMPLATE_LANG, 'en');
  const waIncludeButtonParam =
    typeof db?.waIncludeButtonParam === 'boolean'
      ? db.waIncludeButtonParam
      : (process.env.NEXTSMS_WA_INCLUDE_BUTTON_PARAM || 'true').trim().toLowerCase() !== 'false';
  const callbackToken = pickStr(db?.callbackToken, process.env.NEXTSMS_CALLBACK_TOKEN);
  const testPath = pickStr(db?.testPath, process.env.NEXTSMS_TEST_PATH, DEFAULT_TEST_ENDPOINT_PATH);
  const testMode =
    typeof db?.testMode === 'boolean'
      ? db.testMode
      : (process.env.NEXTSMS_TEST_MODE || 'false').trim().toLowerCase() === 'true';

  const source: NextSmsEffectiveConfig['source'] =
    usedDb && usedEnv ? 'mixed' : usedDb ? 'admin_db' : usedEnv ? 'env' : 'none';

  return {
    baseUrl,
    allowCustomHost,
    apiToken,
    username,
    password,
    smsOtpEnabled,
    smsSenderId,
    smsLivePath,
    smsTestPath,
    smsMessageTemplate,
    whatsappFrom,
    waAuthTemplate,
    waTemplateLang,
    waIncludeButtonParam,
    callbackToken,
    testPath,
    testMode,
    source,
  };
}

function sanitizeBearerToken(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^bearer\s+/i, '')
    .trim();
}

function getAuthHeaderCandidates(cfg: NextSmsEffectiveConfig): Array<{
  header: string;
  mode: 'bearer' | 'basic';
}> {
  const candidates: Array<{ header: string; mode: 'bearer' | 'basic' }> = [];
  const token = sanitizeBearerToken(cfg.apiToken);
  if (token) {
    candidates.push({ header: `Bearer ${token}`, mode: 'bearer' });
  }
  const user = cfg.username.trim();
  const pass = cfg.password;
  if (user && pass) {
    const encoded = Buffer.from(`${user}:${pass}`, 'utf8').toString('base64');
    candidates.push({ header: `Basic ${encoded}`, mode: 'basic' });
  }
  return candidates;
}

function getAuthHeaderFromConfig(cfg: NextSmsEffectiveConfig): {
  header: string | null;
  mode: 'bearer' | 'basic' | 'none';
} {
  const candidates = getAuthHeaderCandidates(cfg);
  if (candidates[0]) {
    return candidates[0];
  }
  return { header: null, mode: 'none' };
}

/**
 * Estimates SMS credit parts (segments) using GSM-7 (160/153) vs UCS-2 (70/67).
 */
export function estimateSmsSegments(text: string): number {
  if (!text) return 1;
  // Standard GSM-7 basic character set + common extended characters
  const isGsm7 = /^[\x0A\x0D\x20-\x5F\x61-\x7E€£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉäöñüà¡¿§^{}\\[~\]|]*$/.test(text);
  const len = text.length;
  if (isGsm7) {
    return len <= 160 ? 1 : Math.ceil(len / 153);
  }
  return len <= 70 ? 1 : Math.ceil(len / 67);
}

function redactOtpFromText(text: string): string {
  if (!text) return '';
  return text
    .replace(/Bearer\s+\S+/gi, '[redacted]')
    .replace(/\b\d{4,8}\b/g, '••••••')
    .slice(0, 180);
}

function parseNextSmsJsonSafe(rawText: string): unknown {
  if (!rawText) return null;
  try {
    // Preserve 64-bit NextSMS messageId integers exactly (avoid JS float rounding)
    const safeText = rawText.replace(
      /"(messageId|message_id)"\s*:\s*(\d{10,})/g,
      '"$1":"$2"'
    );
    return JSON.parse(safeText);
  } catch {
    return null;
  }
}

function extractProviderErrorHint(parsed: unknown): string {
  if (!parsed || typeof parsed !== 'object') return '';
  const pObj = parsed as Record<string, unknown>;
  const reqErr =
    pObj.requestError && typeof pObj.requestError === 'object'
      ? (pObj.requestError as Record<string, unknown>)
      : null;
  const svcExc =
    reqErr?.serviceException && typeof reqErr.serviceException === 'object'
      ? (reqErr.serviceException as Record<string, unknown>)
      : null;
  const polExc =
    reqErr?.policyException && typeof reqErr.policyException === 'object'
      ? (reqErr.policyException as Record<string, unknown>)
      : null;

  let fieldErrors = '';
  if (pObj.errors && typeof pObj.errors === 'object' && !Array.isArray(pObj.errors)) {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(pObj.errors as Record<string, unknown>).slice(0, 4)) {
      if (typeof v === 'string' && v) parts.push(`${k}: ${v}`);
      else if (Array.isArray(v) && typeof v[0] === 'string') parts.push(`${k}: ${v[0]}`);
    }
    if (parts.length > 0) fieldErrors = parts.join('; ');
  }

  const rawMsg =
    fieldErrors ||
    (typeof pObj.message === 'string' && pObj.message
      ? pObj.message
      : typeof pObj.error === 'string' && pObj.error
        ? pObj.error
        : typeof pObj.error_description === 'string' && pObj.error_description
          ? pObj.error_description
          : typeof svcExc?.text === 'string' && svcExc.text
            ? svcExc.text
            : typeof polExc?.text === 'string' && polExc.text
              ? polExc.text
              : '');
  return rawMsg ? rawMsg.replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 180) : '';
}

function formatNextSmsHttpError(status: number, hint: string, contextLabel: string): string {
  const cleanHint = hint ? ` (${hint})` : '';
  if (status === 401) {
    return `${contextLabel}: Uthibitisho umekataliwa (HTTP 401). Hakikisha API Token au Username/Password ya NextSMS ni sahihi${cleanHint}.`;
  }
  if (status === 402) {
    return `${contextLabel}: Salio la SMS limeisha kwenye akaunti ya NextSMS (HTTP 402)${cleanHint}.`;
  }
  if (status === 403) {
    return `${contextLabel}: Ruhusa imekataliwa (HTTP 403). Kagua Sender ID na ruhusa za API kwenye NextSMS${cleanHint}.`;
  }
  if (status === 404) {
    return `${contextLabel}: Endpoint haijapatikana (HTTP 404). Kagua URL/Path ya NextSMS API${cleanHint}.`;
  }
  if (status === 429) {
    return `${contextLabel}: Maombi mengi mno kwa muda mfupi (HTTP 429). Jaribu tena baada ya sekunde chache${cleanHint}.`;
  }
  return `${contextLabel}: NextSMS API imerudisha HTTP ${status}${cleanHint}.`;
}

async function fetchNextSmsWithAuth(params: {
  baseUrl: string;
  path: string;
  method: 'GET' | 'POST';
  cfg: NextSmsEffectiveConfig;
  body?: unknown;
  timeoutMs?: number;
}): Promise<{
  response: Response;
  parsed: unknown;
  rawText: string;
  authModeUsed: 'bearer' | 'basic';
}> {
  const candidates = getAuthHeaderCandidates(params.cfg);
  if (candidates.length === 0) {
    throw new Error('NO_AUTH_CREDENTIALS');
  }

  let lastResult: {
    response: Response;
    parsed: unknown;
    rawText: string;
    authModeUsed: 'bearer' | 'basic';
  } | null = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const auth = candidates[i]!;
    const response = await fetch(`${params.baseUrl}${params.path}`, {
      method: params.method,
      headers: {
        Authorization: auth.header,
        Accept: 'application/json',
        ...(params.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      signal: AbortSignal.timeout(params.timeoutMs ?? 10000),
    });

    const rawText = await response.text().catch(() => '');
    const parsed = parseNextSmsJsonSafe(rawText);

    lastResult = { response, parsed, rawText, authModeUsed: auth.mode };
    // Auto-retry once with alternate auth header (Bearer <-> Basic) on 401/403
    if ((response.status === 401 || response.status === 403) && i < candidates.length - 1) {
      continue;
    }
    break;
  }

  return lastResult!;
}

function maskShortSecret(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
}

export async function isNextSmsConfigured(): Promise<boolean> {
  const status = await getNextSmsConfigStatus();
  return status.configured;
}

export async function isNextSmsSmsConfigured(): Promise<boolean> {
  const status = await getNextSmsConfigStatus();
  return status.smsConfigured;
}

export async function isAnyNextSmsOtpConfigured(): Promise<boolean> {
  const status = await getNextSmsConfigStatus();
  return status.activeOtpChannel !== 'none';
}

/**
 * Returns non-sensitive configuration fields & masked secret indicators only.
 * NEVER exposes plaintext tokens, passwords, or callback secrets.
 */
export async function getNextSmsConfigStatus(): Promise<NextSmsConfigStatus> {
  const cfg = await getEffectiveNextSmsConfig();
  const validatedBaseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const auth = getAuthHeaderFromConfig(cfg);
  const hasSender = Boolean(cfg.whatsappFrom);
  const hasAuthTemplate = Boolean(cfg.waAuthTemplate);
  const hasSmsSenderId = Boolean(cfg.smsSenderId);
  const whatsappConfigured = Boolean(validatedBaseUrl && auth.header && hasAuthTemplate);
  const smsConfigured = Boolean(validatedBaseUrl && auth.header && hasSmsSenderId);
  const activeOtpChannel: 'sms' | 'whatsapp' | 'none' =
    cfg.smsOtpEnabled && smsConfigured
      ? 'sms'
      : whatsappConfigured
        ? 'whatsapp'
        : 'none';
  const callbackTokenConfigured = Boolean(cfg.callbackToken);

  return {
    configured: whatsappConfigured,
    smsConfigured,
    smsOtpEnabled: cfg.smsOtpEnabled,
    hasSmsSenderId,
    smsSenderId: cfg.smsSenderId,
    smsLivePath: cfg.smsLivePath || DEFAULT_SMS_LIVE_PATH,
    smsTestPath: cfg.smsTestPath || DEFAULT_SMS_TEST_PATH,
    smsMessageTemplate: cfg.smsMessageTemplate || DEFAULT_SMS_MESSAGE_TEMPLATE,
    activeOtpChannel,
    baseUrlValid: Boolean(validatedBaseUrl),
    baseUrl: cfg.baseUrl,
    allowCustomHost: cfg.allowCustomHost,
    hasAuthCredentials: Boolean(auth.header),
    authMode: auth.mode,
    hasApiToken: Boolean(cfg.apiToken),
    apiTokenMasked: cfg.apiToken ? maskApiKey(cfg.apiToken) : null,
    hasUsername: Boolean(cfg.username),
    usernameMasked: cfg.username ? maskShortSecret(cfg.username) : null,
    hasPassword: Boolean(cfg.password),
    hasSender,
    whatsappFrom: cfg.whatsappFrom,
    hasAuthTemplate,
    waAuthTemplate: cfg.waAuthTemplate,
    templateLanguage: cfg.waTemplateLang || 'en',
    includeButtonParam: cfg.waIncludeButtonParam,
    callbackTokenConfigured,
    callbackTokenMasked: cfg.callbackToken ? maskApiKey(cfg.callbackToken) : null,
    callbackWebhookUrl: DEFAULT_CALLBACK_WEBHOOK_URL,
    testMode: cfg.testMode,
    testPath: cfg.testPath || DEFAULT_TEST_ENDPOINT_PATH,
    hasTestPath: Boolean(cfg.testPath),
    source: cfg.source,
  };
}

/**
 * Saves NextSMS API v2 credentials encrypted with AES-256-GCM inside admin_mfa_settings.
 * Semantics per field:
 *  - `undefined`: leave existing stored value unchanged
 *  - `null`: explicitly clear stored value (falls back to env var if set)
 *  - non-empty string: validate & overwrite stored value
 *  - empty string for secrets (`apiToken`, `username`, `password`, `callbackToken`): keep existing value
 */
export async function saveNextSmsCredentials(
  actorUid: string,
  patch: NextSmsCredentialsPatch
): Promise<{ status: NextSmsConfigStatus; updatedFields: string[] }> {
  const existingDb = (await loadStoredNextSmsConfigFromDb()) ?? {};
  const next: NextSmsStoredConfig = { ...existingDb };
  const updatedFields: string[] = [];

  if (typeof patch.allowCustomHost === 'boolean') {
    next.allowCustomHost = patch.allowCustomHost;
    updatedFields.push('allowCustomHost');
  }
  const effectiveAllowCustom =
    typeof next.allowCustomHost === 'boolean'
      ? next.allowCustomHost
      : process.env.NEXTSMS_ALLOW_CUSTOM_HOST === 'true';

  if (patch.baseUrl !== undefined) {
    const cleaned = patch.baseUrl.trim();
    if (cleaned === '') {
      delete next.baseUrl;
      updatedFields.push('baseUrl');
    } else {
      const validated = validateBaseUrlValue(cleaned, effectiveAllowCustom);
      if (!validated) {
        throw new Error(
          'Base URL lazima iwe HTTPS na host sahihi ya NextSMS (mfano: https://messaging-service.co.tz).'
        );
      }
      next.baseUrl = validated;
      updatedFields.push('baseUrl');
    }
  } else if (next.baseUrl && !validateBaseUrlValue(next.baseUrl, effectiveAllowCustom)) {
    throw new Error(
      'Base URL iliyohifadhiwa si halali kwa mipangilio mipya ya host.'
    );
  }

  const applySecret = (
    key: 'apiToken' | 'username' | 'password' | 'callbackToken',
    val: string | null | undefined,
    minLen = 1
  ) => {
    if (val === undefined) return;
    if (val === null) {
      delete next[key];
      updatedFields.push(`${key}:cleared`);
      return;
    }
    let trimmed = val.trim();
    if (key === 'apiToken') {
      trimmed = sanitizeBearerToken(trimmed);
    }
    if (trimmed === '') return; // Blank secret input means keep existing
    if (trimmed.length < minLen) {
      throw new Error(`${key} ni fupi mno (angalau herufi ${minLen}).`);
    }
    if (trimmed.length > 1024) {
      throw new Error(`${key} ni ndefu mno.`);
    }
    next[key] = trimmed;
    updatedFields.push(key);
  };

  applySecret('apiToken', patch.apiToken, 8);
  applySecret('username', patch.username, 2);
  applySecret('password', patch.password, 3);
  applySecret('callbackToken', patch.callbackToken, 8);

  if (typeof patch.smsOtpEnabled === 'boolean') {
    next.smsOtpEnabled = patch.smsOtpEnabled;
    updatedFields.push('smsOtpEnabled');
  }

  if (patch.smsSenderId !== undefined) {
    if (patch.smsSenderId === null || patch.smsSenderId.trim() === '') {
      delete next.smsSenderId;
    } else {
      const cleaned = patch.smsSenderId.trim();
      if (!/^[a-zA-Z0-9 ._-]{1,32}$/.test(cleaned)) {
        throw new Error('SMS Sender ID ina herufi zisizoruhusiwa (tumia herufi, namba, -, _ au nafasi; max 32).');
      }
      next.smsSenderId = cleaned;
    }
    updatedFields.push('smsSenderId');
  }

  if (patch.smsLivePath !== undefined) {
    if (patch.smsLivePath === null || patch.smsLivePath.trim() === '') {
      delete next.smsLivePath;
    } else {
      const cleaned = patch.smsLivePath.trim();
      if (!cleaned.startsWith('/') || cleaned.startsWith('//') || cleaned.includes('..')) {
        throw new Error('SMS live path lazima ianze na "/" (mfano: /api/sms/v1/text/single).');
      }
      next.smsLivePath = cleaned.slice(0, 160);
    }
    updatedFields.push('smsLivePath');
  }

  if (patch.smsTestPath !== undefined) {
    if (patch.smsTestPath === null || patch.smsTestPath.trim() === '') {
      delete next.smsTestPath;
    } else {
      const cleaned = patch.smsTestPath.trim();
      if (!cleaned.startsWith('/') || cleaned.startsWith('//') || cleaned.includes('..')) {
        throw new Error('SMS test path lazima ianze na "/" (mfano: /api/sms/v1/test/text/single).');
      }
      next.smsTestPath = cleaned.slice(0, 160);
    }
    updatedFields.push('smsTestPath');
  }

  if (patch.smsMessageTemplate !== undefined) {
    if (patch.smsMessageTemplate === null || patch.smsMessageTemplate.trim() === '') {
      delete next.smsMessageTemplate;
    } else {
      const cleaned = patch.smsMessageTemplate.trim();
      if (!cleaned.includes('{{code}}')) {
        throw new Error('SMS OTP template lazima iwe na {{code}} (mfano: Code yako ni {{code}}).');
      }
      next.smsMessageTemplate = cleaned.slice(0, 320);
    }
    updatedFields.push('smsMessageTemplate');
  }

  if (patch.whatsappFrom !== undefined) {
    if (patch.whatsappFrom === null || patch.whatsappFrom.trim() === '') {
      delete next.whatsappFrom;
    } else {
      next.whatsappFrom = patch.whatsappFrom.trim().slice(0, 64);
    }
    updatedFields.push('whatsappFrom');
  }

  if (patch.waAuthTemplate !== undefined) {
    if (patch.waAuthTemplate === null || patch.waAuthTemplate.trim() === '') {
      delete next.waAuthTemplate;
    } else {
      const cleaned = patch.waAuthTemplate.trim();
      if (!/^[a-zA-Z0-9_.\-]{2,128}$/.test(cleaned)) {
        throw new Error('Jina la WhatsApp Template lina herufi zisizoruhusiwa (tumia herufi, namba, _ au -).');
      }
      next.waAuthTemplate = cleaned;
    }
    updatedFields.push('waAuthTemplate');
  }

  if (patch.waTemplateLang !== undefined) {
    if (patch.waTemplateLang === null || patch.waTemplateLang.trim() === '') {
      delete next.waTemplateLang;
    } else {
      const cleaned = patch.waTemplateLang.trim();
      if (!/^[a-zA-Z]{2}(_[a-zA-Z0-9]{2,4})?$/.test(cleaned)) {
        throw new Error('Lugha ya Template si sahihi (mfano: en, en_US, sw).');
      }
      next.waTemplateLang = cleaned;
    }
    updatedFields.push('waTemplateLang');
  }

  if (typeof patch.waIncludeButtonParam === 'boolean') {
    next.waIncludeButtonParam = patch.waIncludeButtonParam;
    updatedFields.push('waIncludeButtonParam');
  }

  if (patch.testPath !== undefined) {
    if (patch.testPath === null || patch.testPath.trim() === '') {
      delete next.testPath;
    } else {
      const cleaned = patch.testPath.trim();
      if (!cleaned.startsWith('/') || cleaned.startsWith('//') || cleaned.includes('..')) {
        throw new Error('Test endpoint path lazima ianze na "/" (mfano: /api/whatsapp/v2/test/text/single).');
      }
      next.testPath = cleaned.slice(0, 160);
    }
    updatedFields.push('testPath');
  }

  if (typeof patch.testMode === 'boolean') {
    next.testMode = patch.testMode;
    updatedFields.push('testMode');
  }

  const columnReady = await ensureAdminMfaNextSmsColumn();
  if (!columnReady) {
    throw new Error(
      'Safu ya database "nextsms_config_encrypted" haipo bado kwenye table admin_mfa_settings. Endesha migration 0003_admin_mfa_nextsms_config.sql (ALTER TABLE IF EXISTS public.admin_mfa_settings ADD COLUMN IF NOT EXISTS nextsms_config_encrypted TEXT;) kwenye database yako kisha jaribu tena.'
    );
  }

  const encrypted = encryptSecret(JSON.stringify(next));

  await withRlsContext(actorUid, 'super_admin', async (tx) => {
    const rows = await tx
      .select({ id: adminMfaSettings.id })
      .from(adminMfaSettings)
      .where(eq(adminMfaSettings.id, 'default'))
      .limit(1);

    if (rows[0]) {
      await tx
        .update(adminMfaSettings)
        .set({
          nextsmsConfigEncrypted: encrypted,
          updatedBy: actorUid,
          updatedAt: new Date(),
        })
        .where(eq(adminMfaSettings.id, 'default'));
    } else {
      await tx.insert(adminMfaSettings).values({
        id: 'default',
        whatsappOtpEnabled: false,
        emailOtpEnabled: true,
        requireBothChannels: true,
        otpExpiryMinutes: 5,
        resendCooldownSec: 60,
        loginAlertWhatsappEnabled: true,
        loginAlertEmailEnabled: true,
        nextsmsConfigEncrypted: encrypted,
        updatedBy: actorUid,
        updatedAt: new Date(),
      });
    }
  });

  invalidateNextSmsConfigCache();
  const status = await getNextSmsConfigStatus();
  return { status, updatedFields };
}

/**
 * Verifies the incoming NextSMS delivery callback token using constant-time comparison.
 * Fails closed (returns false) when callback token is not configured in Admin Panel or env.
 */
export async function verifyNextSmsCallbackToken(
  candidateToken: string | null | undefined
): Promise<boolean> {
  const cfg = await getEffectiveNextSmsConfig();
  const expected = cfg.callbackToken.trim();
  if (!expected || expected.length < 8) return false;
  if (!candidateToken || typeof candidateToken !== 'string') return false;
  const cleaned = candidateToken.trim();
  if (!cleaned) return false;
  return constantTimeCompare(cleaned, expected);
}

/**
 * Verifies optional HMAC-SHA256 webhook signature (`timestamp.rawBody`) using effective callback token.
 * Rejects stale timestamps outside ±5 minutes and fails closed when unconfigured.
 */
export async function verifyNextSmsCallbackSignature(params: {
  rawBody: Buffer | string | null | undefined;
  timestampHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  toleranceSeconds?: number;
}): Promise<boolean> {
  const cfg = await getEffectiveNextSmsConfig();
  const secret = cfg.callbackToken.trim();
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
  provider: 'nextsms_whatsapp' | 'nextsms_sms' | 'email';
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
  const rows = await withRlsContext('system', 'system_auth', async (tx) => {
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
        callbackPayloadJson: otpDeliveryLogs.callbackPayloadJson,
        createdAt: otpDeliveryLogs.createdAt,
        updatedAt: otpDeliveryLogs.updatedAt,
      })
      .from(otpDeliveryLogs)
      .orderBy(desc(otpDeliveryLogs.createdAt))
      .limit(safeLimit);
  });

  return rows.map((row) => {
    const meta = (row.callbackPayloadJson ?? {}) as Record<string, unknown>;
    const rawCount = Number(meta.smsCount);
    const smsCount =
      Number.isFinite(rawCount) && rawCount > 0
        ? Math.floor(rawCount)
        : row.provider === 'nextsms_sms' && !row.isTest && row.status !== 'failed'
          ? 1
          : 0;
    return {
      id: row.id,
      challengeId: row.challengeId,
      provider: row.provider,
      providerMessageId: row.providerMessageId,
      destinationMasked: row.destinationMasked,
      purpose: row.purpose,
      status: row.status,
      isTest: row.isTest,
      smsCount,
      senderId: typeof meta.senderId === 'string' ? meta.senderId : null,
      statusGroup: typeof meta.statusGroup === 'string' ? meta.statusGroup : null,
      errorCode: row.errorCode,
      errorSummary: row.errorSummary,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}

function normalizeMessageIdValue(val: unknown): string | null {
  if (typeof val === 'string' && val.trim()) return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return null;
}

function extractMessageId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;

  const direct =
    normalizeMessageIdValue(obj.messageId) ||
    normalizeMessageIdValue(obj.message_id) ||
    normalizeMessageIdValue(obj.id);
  if (direct) return direct;

  if (Array.isArray(obj.messages) && obj.messages.length > 0) {
    const first = obj.messages[0] as Record<string, unknown> | undefined;
    if (first) {
      const m =
        normalizeMessageIdValue(first.messageId) ||
        normalizeMessageIdValue(first.message_id) ||
        normalizeMessageIdValue(first.id);
      if (m) return m;
    }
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

  const cfg = await getEffectiveNextSmsConfig();
  const destinationMasked = maskPhoneNumber(normalizedTo);
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const auth = getAuthHeaderFromConfig(cfg);
  const fromSender = cfg.whatsappFrom;
  const templateName = cfg.waAuthTemplate;
  const templateLanguage = cfg.waTemplateLang || 'en';
  const includeButtonParam = cfg.waIncludeButtonParam;
  const isTest = Boolean(params.useTestEndpoint || cfg.testMode);

  if (!baseUrl) {
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_whatsapp',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'Base URL must use HTTPS and an allowed NextSMS host.',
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
    ? resolveSafePath(cfg.testPath, DEFAULT_WHATSAPP_ENDPOINT_PATH)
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
    const { response, parsed } = await fetchNextSmsWithAuth({
      baseUrl,
      path: endpointPath,
      method: 'POST',
      cfg,
      body: payload,
      timeoutMs: 12000,
    });

    if (!response.ok) {
      const errorCode = `HTTP_${response.status}`;
      const providerHint = extractProviderErrorHint(parsed);
      const errorSummary = formatNextSmsHttpError(response.status, providerHint, 'NextSMS WhatsApp');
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

  const cfg = await getEffectiveNextSmsConfig();
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const auth = getAuthHeaderFromConfig(cfg);
  if (!baseUrl || !auth.header) return false;

  const endpointPath = cfg.testMode
    ? resolveSafePath(cfg.testPath, DEFAULT_WHATSAPP_ENDPOINT_PATH)
    : DEFAULT_WHATSAPP_ENDPOINT_PATH;

  const payload: Record<string, unknown> = {
    to: normalizedTo,
    messaging_product: 'whatsapp',
    type: 'text',
    text: { body: params.messageText.slice(0, 600) },
  };
  if (cfg.whatsappFrom) {
    payload.from = cfg.whatsappFrom;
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
      status: response.ok ? (cfg.testMode ? 'test_mode' : 'sent') : 'failed',
      isTest: cfg.testMode,
      errorCode: response.ok ? null : `HTTP_${response.status}`,
      errorSummary: response.ok ? null : `Alert dispatch returned HTTP ${response.status}.`,
    });

    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Dispatches an OTP SMS using the configured NextSMS Sender ID (`POST /api/sms/v1/text/single`).
 * Works immediately even while WhatsApp templates are still pending approval.
 * Never logs or returns the OTP plaintext or API credentials.
 */
export async function sendSmsOtpMessage(params: {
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
      channel: 'sms',
      providerMessageId: null,
      errorCode: 'INVALID_PHONE',
      errorSummary: 'Namba ya simu si sahihi.',
      isTest: Boolean(params.useTestEndpoint),
    };
  }

  const cfg = await getEffectiveNextSmsConfig();
  const destinationMasked = maskPhoneNumber(normalizedTo);
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const auth = getAuthHeaderFromConfig(cfg);
  const senderId = cfg.smsSenderId.trim();
  const isTest =
    typeof params.useTestEndpoint === 'boolean' ? params.useTestEndpoint : Boolean(cfg.testMode);

  if (!baseUrl) {
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'Base URL must use HTTPS and an allowed NextSMS host.',
    });
    return {
      ok: false,
      status: 'failed',
      channel: 'sms',
      providerMessageId: null,
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'NextSMS base URL configuration is invalid.',
      isTest,
    };
  }

  if (!auth.header || !senderId) {
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode: 'SMS_NOT_CONFIGURED',
      errorSummary: 'NextSMS credentials or SMS Sender ID are not configured.',
    });
    return {
      ok: false,
      status: 'failed',
      channel: 'sms',
      providerMessageId: null,
      errorCode: 'SMS_NOT_CONFIGURED',
      errorSummary: 'Jaza API Token (au Username+Password) na SMS Sender ID kwenye Admin Panel.',
      isTest,
    };
  }

  const endpointPath = isTest
    ? resolveSafePath(cfg.smsTestPath, DEFAULT_SMS_TEST_PATH)
    : resolveSafePath(cfg.smsLivePath, DEFAULT_SMS_LIVE_PATH);

  const template = (cfg.smsMessageTemplate || DEFAULT_SMS_MESSAGE_TEMPLATE).trim();
  const text = (template.includes('{{code}}') ? template : DEFAULT_SMS_MESSAGE_TEMPLATE).replace(
    /\{\{code\}\}/g,
    params.otpCode
  );

  const payload = {
    from: senderId,
    to: normalizedTo,
    text: text.slice(0, 480),
  };
  const estimatedSegments = estimateSmsSegments(payload.text);

  const candidatePaths: string[] = [endpointPath];
  const alternatePath = isTest
    ? endpointPath === DEFAULT_SMS_TEST_PATH
      ? LEGACY_SMS_TEST_PATH
      : endpointPath === LEGACY_SMS_TEST_PATH
        ? DEFAULT_SMS_TEST_PATH
        : ''
    : endpointPath === DEFAULT_SMS_LIVE_PATH
      ? LEGACY_SMS_LIVE_PATH
      : endpointPath === LEGACY_SMS_LIVE_PATH
        ? DEFAULT_SMS_LIVE_PATH
        : '';
  if (alternatePath && !candidatePaths.includes(alternatePath)) {
    // Prefer official v2 endpoint first when using a Bearer token
    if (auth.mode === 'bearer' && alternatePath.includes('/v2/')) {
      candidatePaths.unshift(alternatePath);
    } else {
      candidatePaths.push(alternatePath);
    }
  }

  try {
    let response!: Response;
    let parsed: unknown = null;
    for (let i = 0; i < candidatePaths.length; i += 1) {
      const attempt = await fetchNextSmsWithAuth({
        baseUrl,
        path: candidatePaths[i]!,
        method: 'POST',
        cfg,
        body: payload,
        timeoutMs: 12000,
      });
      response = attempt.response;
      parsed = attempt.parsed;
      if (
        !response.ok &&
        (response.status === 404 || response.status === 401 || response.status === 403) &&
        i < candidatePaths.length - 1
      ) {
        continue;
      }
      break;
    }

    if (!response.ok) {
      const errorCode = `HTTP_${response.status}`;
      const providerHint = extractProviderErrorHint(parsed);
      const errorSummary = formatNextSmsHttpError(response.status, providerHint, 'NextSMS SMS OTP');
      await recordOtpDeliveryLog({
        challengeId: params.challengeId,
        provider: 'nextsms_sms',
        destinationMasked,
        purpose: params.purpose,
        status: 'failed',
        isTest,
        errorCode,
        errorSummary,
        callbackPayloadJson: {
          senderId,
          smsCount: 0,
          estimatedSegments,
        },
      });
      return {
        ok: false,
        status: 'failed',
        channel: 'sms',
        providerMessageId: null,
        smsCount: 0,
        errorCode,
        errorSummary,
        isTest,
      };
    }

    // Check NextSMS per-message status rejections & top-level soft errors returned inside HTTP 200
    let rejectedHint: string | null = null;
    let rejectedCode = 'PROVIDER_REJECTED';
    let statusGroup = '';
    let statusName = '';
    let reportedSmsCount = estimatedSegments;

    if (parsed && typeof parsed === 'object') {
      const pObj = parsed as Record<string, unknown>;
      const topCode = Number(pObj.code);
      if (Number.isFinite(topCode) && topCode >= 400) {
        rejectedCode = `API_${topCode}`;
        rejectedHint = extractProviderErrorHint(parsed) || `NextSMS API error code ${topCode}`;
      } else if (
        pObj.success === false ||
        (typeof pObj.status === 'string' && pObj.status.toLowerCase() === 'error')
      ) {
        rejectedHint = extractProviderErrorHint(parsed) || 'NextSMS rejected the SMS request.';
      }

      if (Array.isArray(pObj.messages) && pObj.messages.length > 0) {
        const first = pObj.messages[0] as Record<string, unknown> | undefined;
        if (first) {
          const rawCount = Number(first.smsCount ?? first.sms_count ?? first.parts);
          if (Number.isFinite(rawCount) && rawCount > 0) {
            reportedSmsCount = Math.floor(rawCount);
          }
          const st = first.status as Record<string, unknown> | undefined;
          statusGroup = typeof st?.groupName === 'string' ? st.groupName.toUpperCase() : '';
          statusName = typeof st?.name === 'string' ? st.name.toUpperCase() : '';
          if (
            statusGroup === 'REJECTED' ||
            statusGroup === 'UNDELIVERABLE' ||
            statusGroup === 'EXPIRED' ||
            statusName.includes('REJECTED') ||
            statusName.includes('NOT_ENOUGH_CREDITS')
          ) {
            rejectedCode = statusName.includes('NOT_ENOUGH_CREDITS')
              ? 'INSUFFICIENT_CREDITS'
              : 'PROVIDER_REJECTED';
            rejectedHint =
              typeof st?.description === 'string' && st.description
                ? statusName.includes('NOT_ENOUGH_CREDITS')
                  ? `Salio la SMS halitoshi kwenye NextSMS (${st.description}).`
                  : `${st.description}`
                : `NextSMS status: ${statusName || statusGroup}`;
          }
        }
      }
    }

    const messageId = extractMessageId(parsed);

    if (rejectedHint) {
      await recordOtpDeliveryLog({
        challengeId: params.challengeId,
        provider: 'nextsms_sms',
        providerMessageId: messageId,
        destinationMasked,
        purpose: params.purpose,
        status: 'failed',
        isTest,
        errorCode: rejectedCode,
        errorSummary: rejectedHint.slice(0, 240),
        callbackPayloadJson: {
          senderId,
          smsCount: 0,
          statusGroup: statusGroup || 'REJECTED',
          statusName: statusName || rejectedCode,
        },
      });
      return {
        ok: false,
        status: 'failed',
        channel: 'sms',
        providerMessageId: messageId,
        smsCount: 0,
        errorCode: rejectedCode,
        errorSummary: rejectedHint.slice(0, 240),
        isTest,
      };
    }

    const finalStatus: 'sent' | 'test_mode' = isTest ? 'test_mode' : 'sent';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
      providerMessageId: messageId,
      destinationMasked,
      purpose: params.purpose,
      status: finalStatus,
      isTest,
      callbackPayloadJson: {
        senderId,
        smsCount: isTest ? 0 : reportedSmsCount,
        estimatedSegments,
        statusGroup: statusGroup || (isTest ? 'TEST' : 'PENDING'),
        statusName: statusName || (isTest ? 'TEST_MODE' : 'SENT'),
      },
    });

    return {
      ok: true,
      status: finalStatus,
      channel: 'sms',
      providerMessageId: messageId,
      smsCount: isTest ? 0 : reportedSmsCount,
      errorCode: null,
      errorSummary: null,
      isTest,
    };
  } catch (err) {
    const errorCode = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    const errorSummary =
      errorCode === 'TIMEOUT'
        ? 'Muda wa kuwasiliana na NextSMS SMS API umeisha (timeout). Jaribu tena.'
        : 'Imeshindikana kufikia NextSMS SMS API. Kagua mtandao au Base URL.';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
      destinationMasked,
      purpose: params.purpose,
      status: 'failed',
      isTest,
      errorCode,
      errorSummary,
      callbackPayloadJson: { senderId, smsCount: 0 },
    });
    return {
      ok: false,
      status: 'failed',
      channel: 'sms',
      providerMessageId: null,
      smsCount: 0,
      errorCode,
      errorSummary,
      isTest,
    };
  }
}

/**
 * Dispatches a lightweight SMS security alert using the configured NextSMS Sender ID.
 */
export async function sendSmsSecurityAlert(params: {
  toPhone: string;
  messageText: string;
  purpose: string;
}): Promise<boolean> {
  const normalizedTo = normalizePhoneNumber(params.toPhone);
  if (!normalizedTo) return false;

  const cfg = await getEffectiveNextSmsConfig();
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const auth = getAuthHeaderFromConfig(cfg);
  const senderId = cfg.smsSenderId.trim();
  if (!baseUrl || !auth.header || !senderId) return false;

  const endpointPath = cfg.testMode
    ? resolveSafePath(cfg.smsTestPath, DEFAULT_SMS_TEST_PATH)
    : resolveSafePath(cfg.smsLivePath, DEFAULT_SMS_LIVE_PATH);

  const text = params.messageText.slice(0, 480);
  const estimatedSegments = estimateSmsSegments(text);

  try {
    const { response, parsed } = await fetchNextSmsWithAuth({
      baseUrl,
      path: endpointPath,
      method: 'POST',
      cfg,
      body: {
        from: senderId,
        to: normalizedTo,
        text,
      },
      timeoutMs: 10000,
    });

    let reportedCount = estimatedSegments;
    let rejected = false;
    let rejectHint: string | null = null;
    if (parsed && typeof parsed === 'object') {
      const pObj = parsed as Record<string, unknown>;
      if (Array.isArray(pObj.messages) && pObj.messages.length > 0) {
        const first = pObj.messages[0] as Record<string, unknown> | undefined;
        const rawCount = Number(first?.smsCount ?? first?.sms_count);
        if (Number.isFinite(rawCount) && rawCount > 0) {
          reportedCount = Math.floor(rawCount);
        }
        const st = first?.status as Record<string, unknown> | undefined;
        const grp = typeof st?.groupName === 'string' ? st.groupName.toUpperCase() : '';
        if (grp === 'REJECTED' || grp === 'UNDELIVERABLE') {
          rejected = true;
          rejectHint = typeof st?.description === 'string' ? st.description : grp;
        }
      }
    }

    const ok = response.ok && !rejected;
    await recordOtpDeliveryLog({
      provider: 'nextsms_sms',
      providerMessageId: extractMessageId(parsed),
      destinationMasked: maskPhoneNumber(normalizedTo),
      purpose: params.purpose,
      status: ok ? (cfg.testMode ? 'test_mode' : 'sent') : 'failed',
      isTest: cfg.testMode,
      errorCode: ok ? null : rejected ? 'PROVIDER_REJECTED' : `HTTP_${response.status}`,
      errorSummary: ok
        ? null
        : rejected
          ? rejectHint || 'SMS alert rejected by provider.'
          : formatNextSmsHttpError(response.status, extractProviderErrorHint(parsed), 'SMS Alert'),
      callbackPayloadJson: {
        senderId,
        smsCount: ok && !cfg.testMode ? reportedCount : 0,
      },
    });

    return ok;
  } catch {
    return false;
  }
}

/**
 * Smart NextSMS OTP dispatcher:
 * - Prefers NextSMS SMS OTP (Sender ID) whenever `smsOtpEnabled` is ON and configured.
 * - Uses NextSMS WhatsApp v2 when SMS OTP is off and WhatsApp template is configured.
 */
export async function sendNextSmsOtp(params: {
  toPhone: string;
  otpCode: string;
  purpose: string;
  challengeId?: string;
  useTestEndpoint?: boolean;
}): Promise<WhatsAppOtpSendResult> {
  const status = await getNextSmsConfigStatus();
  if (status.smsOtpEnabled && status.smsConfigured) {
    return sendSmsOtpMessage(params);
  }
  if (status.configured) {
    const res = await sendWhatsAppAuthTemplate(params);
    return { ...res, channel: 'whatsapp' };
  }
  return {
    ok: false,
    status: 'failed',
    providerMessageId: null,
    errorCode: 'NOT_CONFIGURED',
    errorSummary: 'Washa na ujaze SMS OTP (Sender ID) au WhatsApp Template kwenye Admin Panel.',
    isTest: Boolean(params.useTestEndpoint),
  };
}

/**
 * Smart NextSMS security alert dispatcher (SMS Sender ID when enabled, else WhatsApp v2).
 */
export async function sendNextSmsSecurityAlert(params: {
  toPhone: string;
  messageText: string;
  purpose: string;
}): Promise<boolean> {
  const status = await getNextSmsConfigStatus();
  if (status.smsOtpEnabled && status.smsConfigured) {
    return sendSmsSecurityAlert(params);
  }
  if (status.configured) {
    return sendWhatsAppSecurityAlert(params);
  }
  return false;
}

function parseNumericBalance(parsed: unknown): {
  balance: number | null;
  balanceType: 'price' | 'count' | null;
  display: string | null;
  defaultBalance: number | null;
  defaultChannel: string | null;
  overDraft: number | null;
  currency: string | null;
} {
  if (typeof parsed === 'number' && Number.isFinite(parsed)) {
    return {
      balance: parsed,
      balanceType: 'count',
      display: null,
      defaultBalance: parsed,
      defaultChannel: null,
      overDraft: null,
      currency: 'SMS',
    };
  }
  if (!parsed || typeof parsed !== 'object') {
    return {
      balance: null,
      balanceType: null,
      display: null,
      defaultBalance: null,
      defaultChannel: null,
      overDraft: null,
      currency: null,
    };
  }
  const obj = parsed as Record<string, unknown>;
  const candidates = [
    obj.sms_balance,
    obj.smsBalance,
    obj.balance,
    obj.credits,
    obj.remaining_credits,
    obj.remainingBalance,
  ];
  const balanceType =
    obj.type === 'price' || obj.type === 'count' ? obj.type : null;
  const display = typeof obj.display === 'string' && obj.display.trim() ? obj.display.trim() : null;
  const rawDefaultBal = Number(obj.default_balance ?? obj.defaultBalance);
  const defaultBalance = Number.isFinite(rawDefaultBal) ? rawDefaultBal : null;
  const defaultChannel = typeof obj.default === 'string' && obj.default.trim() ? obj.default.trim() : null;
  const rawOverDraft = Number(obj.over_draft ?? obj.overDraft);
  const overDraft = Number.isFinite(rawOverDraft) ? rawOverDraft : null;

  for (const val of candidates) {
    const parsedNum =
      typeof val === 'number' && Number.isFinite(val)
        ? val
        : typeof val === 'string' && val.trim() && Number.isFinite(Number(val.replace(/,/g, '')))
          ? Number(val.replace(/,/g, ''))
          : null;
    if (parsedNum !== null) {
      const currency =
        balanceType === 'price'
          ? 'TZS'
          : typeof obj.currency === 'string' && obj.currency
            ? obj.currency
            : 'SMS';
      return {
        balance: parsedNum,
        balanceType,
        display: display || (balanceType === 'price' ? `${parsedNum.toLocaleString()} TZS` : `${parsedNum.toLocaleString()} SMS`),
        defaultBalance: defaultBalance ?? (balanceType === 'count' ? parsedNum : null),
        defaultChannel,
        overDraft,
        currency,
      };
    }
  }
  if (obj.data && typeof obj.data === 'object') {
    return parseNumericBalance(obj.data);
  }
  if (obj.result && typeof obj.result === 'object') {
    return parseNumericBalance(obj.result);
  }
  return {
    balance: null,
    balanceType,
    display,
    defaultBalance,
    defaultChannel,
    overDraft,
    currency: null,
  };
}

/**
 * Fetches live remaining credit balance from NextSMS official v2 endpoint (`GET /api/v2/balance`),
 * falling back to `/api/sms/v1/balance` only if v2 returns 404. Never exposes credentials.
 */
export async function fetchNextSmsBalance(): Promise<NextSmsBalanceResult> {
  const checkedAt = new Date().toISOString();
  const cfg = await getEffectiveNextSmsConfig();
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const candidates = getAuthHeaderCandidates(cfg);

  if (!baseUrl) {
    return {
      ok: false,
      balance: null,
      currency: null,
      endpointUsed: null,
      authModeUsed: 'none',
      errorCode: 'INVALID_BASE_URL',
      errorSummary: 'NextSMS Base URL si sahihi.',
      checkedAt,
    };
  }
  if (candidates.length === 0) {
    return {
      ok: false,
      balance: null,
      currency: null,
      endpointUsed: null,
      authModeUsed: 'none',
      errorCode: 'NOT_CONFIGURED',
      errorSummary: 'Weka API Token au Username/Password ya NextSMS kuona salio la credits.',
      checkedAt,
    };
  }

  // Official NextSMS v2 endpoint first (https://nextsms.co.tz/api-docs)
  const paths = ['/api/v2/balance', '/api/sms/v1/balance'];
  let lastError: NextSmsBalanceResult | null = null;

  for (const path of paths) {
    try {
      const { response, parsed, authModeUsed } = await fetchNextSmsWithAuth({
        baseUrl,
        path,
        method: 'GET',
        cfg,
        timeoutMs: 10000,
      });

      if (!response.ok) {
        lastError = {
          ok: false,
          balance: null,
          currency: null,
          endpointUsed: path,
          authModeUsed,
          errorCode: `HTTP_${response.status}`,
          errorSummary: formatNextSmsHttpError(
            response.status,
            extractProviderErrorHint(parsed),
            'Salio la NextSMS'
          ),
          checkedAt,
        };
        if (response.status === 404 || response.status === 401 || response.status === 403) {
          continue;
        }
        return lastError;
      }

      const b = parseNumericBalance(parsed);
      if (b.balance === null) {
        lastError = {
          ok: false,
          balance: null,
          currency: null,
          endpointUsed: path,
          authModeUsed,
          errorCode: 'BALANCE_PARSE_ERROR',
          errorSummary:
            extractProviderErrorHint(parsed) ||
            'NextSMS imerudisha majibu bila uga wa sms_balance.',
          checkedAt,
        };
        continue;
      }

      return {
        ok: true,
        balance: b.balance,
        balanceType: b.balanceType,
        display: b.display,
        defaultBalance: b.defaultBalance,
        defaultChannel: b.defaultChannel,
        overDraft: b.overDraft,
        currency: b.currency || 'SMS',
        endpointUsed: path,
        authModeUsed,
        errorCode: null,
        errorSummary: null,
        checkedAt,
      };
    } catch (err) {
      const code = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
      lastError = {
        ok: false,
        balance: null,
        currency: null,
        endpointUsed: path,
        authModeUsed: candidates[0]!.mode,
        errorCode: code,
        errorSummary:
          code === 'TIMEOUT'
            ? 'Muda wa kuuliza salio la NextSMS umeisha.'
            : 'Imeshindikana kufikia endpoint ya salio ya NextSMS.',
        checkedAt,
      };
    }
  }

  return (
    lastError ?? {
      ok: false,
      balance: null,
      currency: null,
      endpointUsed: null,
      authModeUsed: 'none',
      errorCode: 'UNKNOWN',
      errorSummary: 'Salio halikupatikana.',
      checkedAt,
    }
  );
}

/**
 * Parses NextSMS timestamps including East Africa Time strings like "2026-10-20 10:15:00".
 */
function parseNextSmsDate(raw: string | Date | null | undefined): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // NextSMS v2 returns "YYYY-MM-DD HH:mm:ss" in East Africa Time (UTC+3)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const eatDate = new Date(`${trimmed.replace(' ', 'T')}+03:00`);
    if (!Number.isNaN(eatDate.getTime())) return eatDate;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeRemoteLogRow(
  raw: unknown,
  source: 'v2_logs' | 'v2_msglogs' | 'logs' | 'reports'
): NextSmsRemoteLogItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const statusObj =
    obj.status && typeof obj.status === 'object' ? (obj.status as Record<string, unknown>) : null;

  const statusGroup =
    typeof statusObj?.groupName === 'string'
      ? statusObj.groupName.toUpperCase()
      : typeof obj.delivery === 'string'
        ? obj.delivery.toUpperCase()
        : typeof obj.status === 'string'
          ? obj.status.toUpperCase()
          : 'PENDING';
  const statusName =
    typeof statusObj?.name === 'string'
      ? statusObj.name.toUpperCase()
      : typeof obj.delivery === 'string'
        ? obj.delivery.toUpperCase()
        : statusGroup;
  const statusDescription =
    typeof statusObj?.description === 'string'
      ? statusObj.description
      : typeof obj.error === 'string'
        ? obj.error
        : '';

  const rawTo =
    typeof obj.to === 'string'
      ? obj.to
      : typeof obj.destination === 'string'
        ? obj.destination
        : typeof obj.phone === 'string'
          ? obj.phone
          : '';
  const rawFrom =
    typeof obj.from === 'string'
      ? obj.from
      : typeof obj.sender === 'string'
        ? obj.sender
        : typeof obj.senderId === 'string'
          ? obj.senderId
          : '—';
  const rawText =
    typeof obj.text === 'string'
      ? obj.text
      : typeof obj.message === 'string'
        ? obj.message
        : '';
  const rawCount = Number(obj.smsCount ?? obj.sms_count ?? obj.parts ?? obj.units);
  const smsCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 1;

  const sentAtDate = parseNextSmsDate(
    typeof obj.sentAt === 'string'
      ? obj.sentAt
      : typeof obj.sent_at === 'string'
        ? obj.sent_at
        : typeof obj.createdAt === 'string'
          ? obj.createdAt
          : null
  );
  const doneAtDate = parseNextSmsDate(
    typeof obj.doneAt === 'string'
      ? obj.doneAt
      : typeof obj.done_at === 'string'
        ? obj.done_at
        : null
  );

  return {
    messageId:
      normalizeMessageIdValue(obj.messageId) ||
      normalizeMessageIdValue(obj.message_id) ||
      normalizeMessageIdValue(obj.id),
    reference: typeof obj.reference === 'string' ? obj.reference.slice(0, 64) : null,
    channel: typeof obj.channel === 'string' ? obj.channel.slice(0, 32) : null,
    delivery: typeof obj.delivery === 'string' ? obj.delivery.toUpperCase() : null,
    from: rawFrom.slice(0, 32),
    toMasked: rawTo ? maskPhoneNumber(rawTo) : '***',
    textPreview: redactOtpFromText(rawText),
    sentAt: sentAtDate ? sentAtDate.toISOString() : null,
    doneAt: doneAtDate ? doneAtDate.toISOString() : null,
    smsCount,
    statusGroup,
    statusName,
    statusDescription: statusDescription.slice(0, 180),
    source,
  };
}

function isSameUtcDay(isoOrDate: string | Date | null, refDate: Date): boolean {
  const d = parseNextSmsDate(isoOrDate);
  if (!d) return false;
  // Compare in East Africa Time (UTC+3) so "Leo / Today" matches Tanzania day boundaries
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const a = new Date(d.getTime() + eatOffsetMs);
  const b = new Date(refDate.getTime() + eatOffsetMs);
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/**
 * Fetches repeatable outbound SMS history from NextSMS official v2 endpoints:
 *  1) `GET /api/v2/logs` (repeatable history, up to 200 rows)
 *  2) `GET /api/v2/msglogs` (includes message text, up to 15 rows)
 *  3) `GET /api/sms/v1/logs` (legacy fallback)
 * Intentionally avoids polling inbox-style `/api/v2/reports` without `messageId`.
 * Phone numbers are masked and OTP codes inside SMS bodies are redacted.
 */
export async function fetchNextSmsRemoteLogs(options?: {
  limit?: number;
  from?: string;
  to?: string;
  sentSince?: string;
  sentUntil?: string;
  channel?: 'sms' | 'mobile' | 'whatsapp';
}): Promise<NextSmsRemoteLogsResult> {
  const checkedAt = new Date().toISOString();
  const emptySummary = {
    totalMessages: 0,
    totalCreditsUsed: 0,
    todayCreditsUsed: 0,
    deliveredCount: 0,
    pendingCount: 0,
    failedCount: 0,
  };

  const cfg = await getEffectiveNextSmsConfig();
  const baseUrl = validateBaseUrlValue(cfg.baseUrl, cfg.allowCustomHost);
  const candidates = getAuthHeaderCandidates(cfg);

  if (!baseUrl || candidates.length === 0) {
    return {
      ok: false,
      endpointUsed: null,
      items: [],
      summary: emptySummary,
      errorCode: !baseUrl ? 'INVALID_BASE_URL' : 'NOT_CONFIGURED',
      errorSummary: !baseUrl
        ? 'NextSMS Base URL si sahihi.'
        : 'Weka API Token au Username/Password ya NextSMS kuona historia kutoka NextSMS.',
      checkedAt,
    };
  }

  const limit = Math.max(1, Math.min(200, Number(options?.limit) || 50));
  const qs = new URLSearchParams();
  qs.set('limit', String(limit));
  if (options?.from && /^[a-zA-Z0-9 ._-]{1,32}$/.test(options.from.trim())) {
    qs.set('from', options.from.trim());
  }
  if (options?.to) {
    const normTo = normalizePhoneNumber(options.to);
    if (normTo) qs.set('to', normTo);
  }
  if (options?.sentSince && /^\d{4}-\d{2}-\d{2}/.test(options.sentSince.trim())) {
    qs.set('sentSince', options.sentSince.trim().slice(0, 10));
  }
  if (options?.sentUntil && /^\d{4}-\d{2}-\d{2}/.test(options.sentUntil.trim())) {
    qs.set('sentUntil', options.sentUntil.trim().slice(0, 10));
  }
  if (options?.channel) {
    qs.set('channel', options.channel);
  }

  const msgLogsQs = new URLSearchParams(qs);
  msgLogsQs.set('limit', String(Math.min(15, limit)));

  const endpoints: Array<{ path: string; source: 'v2_logs' | 'v2_msglogs' | 'logs' }> = [
    { path: `/api/v2/logs?${qs.toString()}`, source: 'v2_logs' },
    { path: `/api/v2/msglogs?${msgLogsQs.toString()}`, source: 'v2_msglogs' },
    { path: `/api/sms/v1/logs?${qs.toString()}`, source: 'logs' },
  ];

  let lastError: NextSmsRemoteLogsResult | null = null;
  const now = new Date();

  for (const ep of endpoints) {
    try {
      const { response, parsed } = await fetchNextSmsWithAuth({
        baseUrl,
        path: ep.path,
        method: 'GET',
        cfg,
        timeoutMs: 12000,
      });

      if (!response.ok) {
        lastError = {
          ok: false,
          endpointUsed: ep.path.split('?')[0] || ep.path,
          items: [],
          summary: emptySummary,
          errorCode: `HTTP_${response.status}`,
          errorSummary: formatNextSmsHttpError(
            response.status,
            extractProviderErrorHint(parsed),
            'Historia ya NextSMS'
          ),
          checkedAt,
        };
        if (response.status === 404 || response.status === 401 || response.status === 403) {
          continue;
        }
        return lastError;
      }

      const rawArray: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object'
          ? (() => {
              const p = parsed as Record<string, unknown>;
              if (Array.isArray(p.results)) return p.results;
              if (Array.isArray(p.logs)) return p.logs;
              if (Array.isArray(p.reports)) return p.reports;
              if (Array.isArray(p.messages)) return p.messages;
              if (Array.isArray(p.data)) return p.data;
              return [];
            })()
          : [];

      const items = rawArray
        .map((row) => normalizeRemoteLogRow(row, ep.source))
        .filter((item): item is NextSmsRemoteLogItem => item !== null)
        .slice(0, limit);

      if (items.length === 0 && ep.source === 'v2_logs') {
        lastError = {
          ok: true,
          endpointUsed: '/api/v2/logs',
          items: [],
          summary: emptySummary,
          errorCode: null,
          errorSummary: null,
          checkedAt,
        };
        continue;
      }

      let totalCreditsUsed = 0;
      let todayCreditsUsed = 0;
      let deliveredCount = 0;
      let pendingCount = 0;
      let failedCount = 0;

      for (const item of items) {
        const g = `${item.statusGroup} ${item.delivery || ''}`.toUpperCase();
        const isFailed =
          g.includes('REJECT') ||
          g.includes('UNDELIV') ||
          g.includes('FAIL') ||
          g.includes('EXDIR') ||
          g.includes('EXPIRED');
        const isDelivered = g.includes('DELIVER');
        if (isDelivered) deliveredCount += 1;
        else if (isFailed) failedCount += 1;
        else pendingCount += 1;

        if (!isFailed) {
          totalCreditsUsed += item.smsCount;
          if (isSameUtcDay(item.sentAt, now)) {
            todayCreditsUsed += item.smsCount;
          }
        }
      }

      return {
        ok: true,
        endpointUsed: ep.path.split('?')[0] || ep.path,
        items,
        summary: {
          totalMessages: items.length,
          totalCreditsUsed,
          todayCreditsUsed,
          deliveredCount,
          pendingCount,
          failedCount,
        },
        errorCode: null,
        errorSummary: null,
        checkedAt,
      };
    } catch (err) {
      const code = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
      lastError = {
        ok: false,
        endpointUsed: ep.path.split('?')[0] || ep.path,
        items: [],
        summary: emptySummary,
        errorCode: code,
        errorSummary:
          code === 'TIMEOUT'
            ? 'Muda wa kupakia historia kutoka NextSMS umeisha.'
            : 'Imeshindikana kufikia historia ya NextSMS.',
        checkedAt,
      };
    }
  }

  return (
    lastError ?? {
      ok: true,
      endpointUsed: null,
      items: [],
      summary: emptySummary,
      errorCode: null,
      errorSummary: null,
      checkedAt,
    }
  );
}

/**
 * Computes local OTP usage, credits spent, delivery success rate, and 7-day breakdown
 * directly from PostgreSQL `otp_delivery_logs`.
 */
export async function computeLocalOtpMetrics(): Promise<NextSmsLocalMetrics> {
  const now = new Date();
  const dailyMap = new Map<
    string,
    { date: string; label: string; smsSent: number; smsCredits: number; waSent: number; emailSent: number; failed: number }
  >();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      smsSent: 0,
      smsCredits: 0,
      waSent: 0,
      emailSent: 0,
      failed: 0,
    });
  }

  const rows = await withRlsContext('system', 'system_auth', async (tx) => {
    return tx
      .select({
        provider: otpDeliveryLogs.provider,
        status: otpDeliveryLogs.status,
        isTest: otpDeliveryLogs.isTest,
        callbackPayloadJson: otpDeliveryLogs.callbackPayloadJson,
        createdAt: otpDeliveryLogs.createdAt,
      })
      .from(otpDeliveryLogs)
      .orderBy(desc(otpDeliveryLogs.createdAt))
      .limit(500);
  }).catch(() => []);

  let totalSent = 0;
  let delivered = 0;
  let failed = 0;
  let testMode = 0;
  let todaySent = 0;
  let todayCreditsUsed = 0;
  let totalCreditsUsed = 0;

  const byChannel = {
    sms: { sent: 0, failed: 0, testMode: 0, creditsUsed: 0 },
    whatsapp: { sent: 0, failed: 0, testMode: 0 },
    email: { sent: 0, failed: 0 },
  };

  for (const row of rows) {
    const meta = (row.callbackPayloadJson ?? {}) as Record<string, unknown>;
    const rawCount = Number(meta.smsCount);
    const credits =
      row.provider === 'nextsms_sms' && !row.isTest && row.status !== 'failed'
        ? Number.isFinite(rawCount) && rawCount > 0
          ? Math.floor(rawCount)
          : 1
        : 0;

    const isToday = isSameUtcDay(row.createdAt, now);
    const dayKey = row.createdAt instanceof Date ? row.createdAt.toISOString().slice(0, 10) : '';
    const bucket = dailyMap.get(dayKey);

    if (row.isTest || row.status === 'test_mode') {
      testMode += 1;
      if (row.provider === 'nextsms_sms') byChannel.sms.testMode += 1;
      if (row.provider === 'nextsms_whatsapp') byChannel.whatsapp.testMode += 1;
      continue;
    }

    if (row.status === 'failed') {
      failed += 1;
      if (row.provider === 'nextsms_sms') byChannel.sms.failed += 1;
      else if (row.provider === 'nextsms_whatsapp') byChannel.whatsapp.failed += 1;
      else byChannel.email.failed += 1;
      if (bucket) bucket.failed += 1;
      continue;
    }

    totalSent += 1;
    if (isToday) todaySent += 1;
    if (row.status === 'delivered' || row.status === 'read') delivered += 1;

    if (row.provider === 'nextsms_sms') {
      byChannel.sms.sent += 1;
      byChannel.sms.creditsUsed += credits;
      totalCreditsUsed += credits;
      if (isToday) todayCreditsUsed += credits;
      if (bucket) {
        bucket.smsSent += 1;
        bucket.smsCredits += credits;
      }
    } else if (row.provider === 'nextsms_whatsapp') {
      byChannel.whatsapp.sent += 1;
      if (bucket) bucket.waSent += 1;
    } else {
      byChannel.email.sent += 1;
      if (bucket) bucket.emailSent += 1;
    }
  }

  const liveAttempts = totalSent + failed;
  const successRatePercent = liveAttempts > 0 ? Math.round((totalSent / liveAttempts) * 100) : 100;

  return {
    totalRecords: rows.length,
    totalSent,
    delivered,
    failed,
    testMode,
    successRatePercent,
    todaySent,
    todayCreditsUsed,
    totalCreditsUsed,
    byChannel,
    recentDaily: Array.from(dailyMap.values()),
  };
}

/**
 * Unified NextSMS & OTP dashboard snapshot for the Admin Panel.
 * Never throws on upstream NextSMS API errors so the panel always renders cleanly.
 */
export async function fetchNextSmsDashboardSnapshot(options?: {
  limit?: number;
  from?: string;
  to?: string;
  sentSince?: string;
  sentUntil?: string;
}): Promise<NextSmsDashboardSnapshot> {
  const [config, balance, remoteLogs, localMetrics, recentDeliveryLogs] = await Promise.all([
    getNextSmsConfigStatus(),
    fetchNextSmsBalance(),
    fetchNextSmsRemoteLogs(options),
    computeLocalOtpMetrics(),
    listRecentOtpDeliveryLogs(Math.min(100, Number(options?.limit) || 40)).catch(() => []),
  ]);

  return {
    config,
    balance,
    remoteLogs,
    localMetrics,
    recentDeliveryLogs,
    generatedAt: new Date().toISOString(),
  };
}

