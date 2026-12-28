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
const DEFAULT_SMS_LIVE_PATH = '/api/sms/v1/text/single';
const DEFAULT_SMS_TEST_PATH = '/api/sms/v1/test/text/single';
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

function getAuthHeaderFromConfig(cfg: NextSmsEffectiveConfig): {
  header: string | null;
  mode: 'bearer' | 'basic' | 'none';
} {
  if (cfg.apiToken) {
    return { header: `Bearer ${cfg.apiToken}`, mode: 'bearer' };
  }
  if (cfg.username && cfg.password) {
    const encoded = Buffer.from(`${cfg.username}:${cfg.password}`, 'utf8').toString('base64');
    return { header: `Basic ${encoded}`, mode: 'basic' };
  }
  return { header: null, mode: 'none' };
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
    const trimmed = val.trim();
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
      let providerHint = '';
      if (parsed && typeof parsed === 'object') {
        const pObj = parsed as Record<string, unknown>;
        const reqErr =
          pObj.requestError && typeof pObj.requestError === 'object'
            ? (pObj.requestError as Record<string, unknown>)
            : null;
        const svcExc =
          reqErr?.serviceException && typeof reqErr.serviceException === 'object'
            ? (reqErr.serviceException as Record<string, unknown>)
            : null;
        const rawMsg =
          typeof pObj.message === 'string' && pObj.message
            ? pObj.message
            : typeof pObj.error === 'string' && pObj.error
              ? pObj.error
              : typeof svcExc?.text === 'string' && svcExc.text
                ? svcExc.text
                : '';
        if (rawMsg) {
          providerHint = ` (${rawMsg.replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 140)})`;
        }
      }
      const errorSummary = `NextSMS API rejected request with status ${response.status}${providerHint}.`;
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
      let providerHint = '';
      if (parsed && typeof parsed === 'object') {
        const pObj = parsed as Record<string, unknown>;
        const reqErr =
          pObj.requestError && typeof pObj.requestError === 'object'
            ? (pObj.requestError as Record<string, unknown>)
            : null;
        const svcExc =
          reqErr?.serviceException && typeof reqErr.serviceException === 'object'
            ? (reqErr.serviceException as Record<string, unknown>)
            : null;
        const rawMsg =
          typeof pObj.message === 'string' && pObj.message
            ? pObj.message
            : typeof pObj.error === 'string' && pObj.error
              ? pObj.error
              : typeof svcExc?.text === 'string' && svcExc.text
                ? svcExc.text
                : '';
        if (rawMsg) {
          providerHint = ` (${rawMsg.replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 140)})`;
        }
      }
      const errorSummary = `NextSMS SMS API rejected request with status ${response.status}${providerHint}.`;
      await recordOtpDeliveryLog({
        challengeId: params.challengeId,
        provider: 'nextsms_sms',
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
        channel: 'sms',
        providerMessageId: null,
        errorCode,
        errorSummary,
        isTest,
      };
    }

    // Check NextSMS per-message status rejections returned inside HTTP 200
    let rejectedHint: string | null = null;
    if (parsed && typeof parsed === 'object') {
      const pObj = parsed as Record<string, unknown>;
      if (Array.isArray(pObj.messages) && pObj.messages.length > 0) {
        const first = pObj.messages[0] as Record<string, unknown> | undefined;
        const st = first?.status as Record<string, unknown> | undefined;
        const groupName = typeof st?.groupName === 'string' ? st.groupName.toUpperCase() : '';
        if (groupName === 'REJECTED' || groupName === 'UNDELIVERABLE') {
          rejectedHint =
            typeof st?.description === 'string' && st.description
              ? st.description
              : `NextSMS status: ${groupName}`;
        }
      }
    }

    if (rejectedHint) {
      await recordOtpDeliveryLog({
        challengeId: params.challengeId,
        provider: 'nextsms_sms',
        providerMessageId: extractMessageId(parsed),
        destinationMasked,
        purpose: params.purpose,
        status: 'failed',
        isTest,
        errorCode: 'PROVIDER_REJECTED',
        errorSummary: rejectedHint.slice(0, 200),
      });
      return {
        ok: false,
        status: 'failed',
        channel: 'sms',
        providerMessageId: extractMessageId(parsed),
        errorCode: 'PROVIDER_REJECTED',
        errorSummary: rejectedHint.slice(0, 200),
        isTest,
      };
    }

    const messageId = extractMessageId(parsed);
    const finalStatus: 'sent' | 'test_mode' = isTest ? 'test_mode' : 'sent';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
      providerMessageId: messageId,
      destinationMasked,
      purpose: params.purpose,
      status: finalStatus,
      isTest,
    });

    return {
      ok: true,
      status: finalStatus,
      channel: 'sms',
      providerMessageId: messageId,
      errorCode: null,
      errorSummary: null,
      isTest,
    };
  } catch (err) {
    const errorCode = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    const errorSummary = 'Unable to reach NextSMS SMS API within timeout.';
    await recordOtpDeliveryLog({
      challengeId: params.challengeId,
      provider: 'nextsms_sms',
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
      channel: 'sms',
      providerMessageId: null,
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

  try {
    const response = await fetch(`${baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        Authorization: auth.header,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        from: senderId,
        to: normalizedTo,
        text: params.messageText.slice(0, 480),
      }),
      signal: AbortSignal.timeout(8000),
    });

    await recordOtpDeliveryLog({
      provider: 'nextsms_sms',
      destinationMasked: maskPhoneNumber(normalizedTo),
      purpose: params.purpose,
      status: response.ok ? (cfg.testMode ? 'test_mode' : 'sent') : 'failed',
      isTest: cfg.testMode,
      errorCode: response.ok ? null : `HTTP_${response.status}`,
      errorSummary: response.ok ? null : `SMS alert dispatch returned HTTP ${response.status}.`,
    });

    return response.ok;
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
