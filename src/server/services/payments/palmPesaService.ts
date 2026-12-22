import crypto from 'crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { paymentTransactions, users } from '../../../db/schema.ts';
import { normalizeTanzaniaPhone } from '../../../shared/config/paymentConfig.ts';
import type { PaymentRevenueSummaryDTO } from '../../../shared/types/models.ts';

export const PALMPESA_API_BASE = 'https://palmpesa.co.tz';
export const PALMPESA_INITIATE_URL = `${PALMPESA_API_BASE}/api/v2/async/payments`;
export const PALMPESA_MIN_TZS_AMOUNT = 100;
export const PALMPESA_MAX_TZS_AMOUNT = 100_000_000;
export const PALMPESA_CALLBACK_MAX_AGE_SECONDS = 300;
export const PALMPESA_MAX_PROCESSED_EVENTS = 50;

export type PalmPesaProviderStatus =
  | 'INITIATING'
  | 'PENDING'
  | 'AMBIGUOUS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'INITIATION_FAILED'
  | 'EXPIRED'
  | string;

export interface PalmPesaInitiatePayload {
  transaction_id: string;
  amount: number;
  currency: 'TZS';
  phone: string;
  name: string;
  email: string;
  callback_url: string;
  buyer_remarks?: string;
  merchant_remarks?: string;
}

export interface PalmPesaPaymentData {
  order_id?: string;
  transaction_id?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
  status_url?: string;
  reference?: string;
  selcom_reference?: string;
  channel?: string;
  failure_reason?: string | null;
  message?: string;
  [key: string]: unknown;
}

export interface PalmPesaApiResult {
  ok: boolean;
  httpStatus: number;
  data?: PalmPesaPaymentData;
  error?: string;
  validationErrors?: Record<string, string[]>;
  retrySafeSameTransactionId: boolean;
  requiresNewTransactionId: boolean;
  isAmbiguous: boolean;
}

export interface ClassifiedPalmPesaStatus {
  txStatus: 'pending' | 'completed' | 'failed';
  providerStatus: PalmPesaProviderStatus;
  isFinal: boolean;
  isPaid: boolean;
  canAcceptLateCompletion: boolean;
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export function normalizePalmPesaPhone(raw?: string | null): string | null {
  return normalizeTanzaniaPhone(raw);
}

export function validatePalmPesaTransactionId(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 191) return false;
  return /^[A-Za-z0-9._:-]+$/.test(trimmed);
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '127.0.0.1' ||
    host === '::1'
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b, c, d] = ipv4Match.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 loopback, link-local, unique local
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:')
    ) {
      return true;
    }
  }

  return false;
}

export function validatePublicHttpsCallbackUrl(rawUrl?: string | null): {
  valid: boolean;
  url?: string;
  reason?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, reason: 'Callback URL is missing.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) {
    return { valid: false, reason: 'Callback URL exceeds 2048 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Callback URL is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'PalmPesa callback URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Callback URL must not include embedded credentials.' };
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return {
      valid: false,
      reason: 'PalmPesa callback URL must be a public HTTPS domain (localhost/private IPs are not allowed).',
    };
  }

  return { valid: true, url: parsed.toString() };
}

export function verifyPalmPesaCallbackSignature(params: {
  rawBody: Buffer | string;
  timestampHeader?: string | null;
  signatureHeader?: string | null;
  signingSecret: string;
  maxAgeSeconds?: number;
  nowSeconds?: number;
}): { valid: boolean; reason?: string } {
  const secret = (params.signingSecret || '').trim();
  if (!secret) {
    return { valid: false, reason: 'Signing secret is not configured.' };
  }

  const tsRaw = (params.timestampHeader ?? '').trim();
  const sigRaw = (params.signatureHeader ?? '').trim();
  if (!tsRaw || !sigRaw) {
    return { valid: false, reason: 'Missing X-PalmPesa-Timestamp or X-PalmPesa-Signature header.' };
  }

  if (!/^\d+$/.test(tsRaw)) {
    return { valid: false, reason: 'Invalid X-PalmPesa-Timestamp header.' };
  }

  const tsSeconds = Number(tsRaw);
  const nowSeconds =
    typeof params.nowSeconds === 'number' ? params.nowSeconds : Math.floor(Date.now() / 1000);
  const maxAge =
    typeof params.maxAgeSeconds === 'number' ? params.maxAgeSeconds : PALMPESA_CALLBACK_MAX_AGE_SECONDS;

  if (!Number.isFinite(tsSeconds) || Math.abs(nowSeconds - tsSeconds) > maxAge) {
    return { valid: false, reason: 'Callback timestamp is expired or outside the allowed clock skew window.' };
  }

  if (!sigRaw.toLowerCase().startsWith('sha256=')) {
    return { valid: false, reason: 'Signature must use sha256= prefix.' };
  }

  const rawBodyStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : params.rawBody;
  const signedData = `${tsRaw}.${rawBodyStr}`;
  const expectedSig = `sha256=${crypto
    .createHmac('sha256', secret)
    .update(signedData, 'utf8')
    .digest('hex')}`;

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(sigRaw.toLowerCase(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Invalid callback signature.' };
  }

  const match = crypto.timingSafeEqual(expectedBuf, providedBuf);
  return match ? { valid: true } : { valid: false, reason: 'Invalid callback signature.' };
}

export function classifyPalmPesaStatus(rawStatusOrEvent?: string | null): ClassifiedPalmPesaStatus {
  const normalized = (rawStatusOrEvent ?? '').trim().toUpperCase();
  switch (normalized) {
    case 'COMPLETED':
    case 'PAYMENT.COMPLETED':
    case 'PAID':
    case 'SUCCESS':
      return {
        txStatus: 'completed',
        providerStatus: 'COMPLETED',
        isFinal: true,
        isPaid: true,
        canAcceptLateCompletion: false,
      };
    case 'CANCELLED':
    case 'CANCELED':
    case 'PAYMENT.CANCELLED':
      return {
        txStatus: 'failed',
        providerStatus: 'CANCELLED',
        isFinal: true,
        isPaid: false,
        canAcceptLateCompletion: false,
      };
    case 'REJECTED':
    case 'PAYMENT.REJECTED':
    case 'FAILED':
      return {
        txStatus: 'failed',
        providerStatus: 'REJECTED',
        isFinal: true,
        isPaid: false,
        canAcceptLateCompletion: false,
      };
    case 'INITIATION_FAILED':
    case 'PAYMENT.INITIATION_FAILED':
      return {
        txStatus: 'failed',
        providerStatus: 'INITIATION_FAILED',
        isFinal: true,
        isPaid: false,
        canAcceptLateCompletion: false,
      };
    case 'EXPIRED':
    case 'PAYMENT.EXPIRED':
      return {
        txStatus: 'failed',
        providerStatus: 'EXPIRED',
        isFinal: true,
        isPaid: false,
        canAcceptLateCompletion: true,
      };
    case 'AMBIGUOUS':
      return {
        txStatus: 'pending',
        providerStatus: 'AMBIGUOUS',
        isFinal: false,
        isPaid: false,
        canAcceptLateCompletion: true,
      };
    case 'INITIATING':
    case 'PENDING':
    case 'PROCESSING':
      return {
        txStatus: 'pending',
        providerStatus: normalized === 'PROCESSING' ? 'PENDING' : normalized,
        isFinal: false,
        isPaid: false,
        canAcceptLateCompletion: true,
      };
    default:
      return {
        txStatus: 'pending',
        providerStatus: normalized || 'PENDING',
        isFinal: false,
        isPaid: false,
        canAcceptLateCompletion: true,
      };
  }
}

export function extractPalmPesaData(json: unknown): PalmPesaPaymentData | undefined {
  if (!json || typeof json !== 'object') return undefined;
  const obj = json as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    return obj.data as PalmPesaPaymentData;
  }
  if (typeof obj.order_id === 'string' || typeof obj.transaction_id === 'string' || typeof obj.status === 'string') {
    return obj as PalmPesaPaymentData;
  }
  return undefined;
}

function formatPalmPesaHttpError(httpStatus: number, json: unknown): {
  error: string;
  validationErrors?: Record<string, string[]>;
  retrySafeSameTransactionId: boolean;
  requiresNewTransactionId: boolean;
} {
  const obj = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const msg = typeof obj.message === 'string' && obj.message.trim() ? obj.message.trim() : '';
  const errors =
    obj.errors && typeof obj.errors === 'object' && !Array.isArray(obj.errors)
      ? (obj.errors as Record<string, string[]>)
      : undefined;

  if (httpStatus === 401) {
    return {
      error: msg || 'Selcom Pay authentication failed. Please check PALMPESA_API_TOKEN configuration.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
    };
  }
  if (httpStatus === 403) {
    const code = typeof obj.code === 'string' ? obj.code.trim().toUpperCase() : '';
    if (code === 'ACCOUNT_FROZEN') {
      return {
        error: msg || 'Merchant payment account is temporarily frozen. Please contact support.',
        retrySafeSameTransactionId: false,
        requiresNewTransactionId: false,
      };
    }
    return {
      error:
        msg ||
        'Payment provider rejected this request (403). Your PalmPesa developer account may still be awaiting approval.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
    };
  }
  if (httpStatus === 404) {
    return {
      error: msg || 'Selcom Pay payment record was not found.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
    };
  }
  if (httpStatus === 409) {
    return {
      error: msg || 'Duplicate transaction ID conflict. Please retry with a new payment attempt.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: true,
    };
  }
  if (httpStatus === 422) {
    const firstFieldMsg = errors
      ? Object.values(errors)
          .flat()
          .find((item) => typeof item === 'string' && item.trim())
      : undefined;
    return {
      error: firstFieldMsg || msg || 'Invalid payment details. Check phone number, email, and amount.',
      validationErrors: errors,
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: true,
    };
  }
  if (httpStatus === 429) {
    return {
      error: msg || 'Too many payment requests right now. Please wait a moment and try again.',
      retrySafeSameTransactionId: true,
      requiresNewTransactionId: false,
    };
  }
  if (httpStatus >= 500) {
    return {
      error: msg || 'Selcom Pay service is temporarily unavailable. Check status before retrying.',
      retrySafeSameTransactionId: true,
      requiresNewTransactionId: false,
    };
  }
  return {
    error: msg || `Payment provider returned HTTP ${httpStatus}.`,
    validationErrors: errors,
    retrySafeSameTransactionId: false,
    requiresNewTransactionId: false,
  };
}

/**
 * Translates documented PalmPesa API v2 failure_reason codes into clear messages.
 */
export function formatPalmPesaFailureReason(reason?: string | null): string | null {
  const code = (reason ?? '').trim().toUpperCase();
  if (!code) return null;
  switch (code) {
    case 'SELCOM_REJECTED_ORDER':
      return 'Selcom Pay could not create the payment order. Please verify your details and try again.';
    case 'SELCOM_REJECTED_PUSH':
      return 'The mobile money USSD prompt could not be delivered to your phone. Confirm your number is active and registered for mobile money.';
    case 'PROVIDER_UNAVAILABLE':
      return 'Mobile money network is temporarily unavailable. Please try again in a few moments.';
    case 'PROVIDER_ERROR':
      return 'The payment provider encountered an error while processing your request. Please try again.';
    default:
      return reason!.trim();
  }
}

export async function initiatePalmPesaPayment(params: {
  apiToken: string;
  payload: PalmPesaInitiatePayload;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): Promise<PalmPesaApiResult> {
  const token = params.apiToken.trim();
  if (!token) {
    return {
      ok: false,
      httpStatus: 0,
      error: 'PalmPesa API token is not configured on the server.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
      isAmbiguous: false,
    };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await doFetch(PALMPESA_INITIATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params.payload),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return {
          ok: false,
          httpStatus: res.status,
          error: 'PalmPesa returned an invalid JSON response. Check payment status before retrying.',
          retrySafeSameTransactionId: res.status >= 500,
          requiresNewTransactionId: false,
          isAmbiguous: true,
        };
      }
    }

    if (res.status === 202 || res.ok) {
      const data = extractPalmPesaData(parsed);
      if (!data?.order_id) {
        return {
          ok: false,
          httpStatus: res.status,
          error: 'PalmPesa accepted the request without returning an order_id.',
          retrySafeSameTransactionId: false,
          requiresNewTransactionId: false,
          isAmbiguous: true,
        };
      }
      const statusInfo = classifyPalmPesaStatus(data.status || 'INITIATING');
      return {
        ok: true,
        httpStatus: res.status,
        data,
        retrySafeSameTransactionId: false,
        requiresNewTransactionId:
          statusInfo.providerStatus === 'INITIATION_FAILED' ||
          statusInfo.providerStatus === 'CANCELLED' ||
          statusInfo.providerStatus === 'REJECTED' ||
          statusInfo.providerStatus === 'EXPIRED',
        isAmbiguous: statusInfo.providerStatus === 'AMBIGUOUS',
      };
    }

    const mapped = formatPalmPesaHttpError(res.status, parsed);
    return {
      ok: false,
      httpStatus: res.status,
      data: extractPalmPesaData(parsed),
      error: mapped.error,
      validationErrors: mapped.validationErrors,
      retrySafeSameTransactionId: mapped.retrySafeSameTransactionId,
      requiresNewTransactionId: mapped.requiresNewTransactionId,
      isAmbiguous: false,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      httpStatus: 0,
      error: isTimeout
        ? 'PalmPesa request timed out. Safely check payment status or retry with the same transaction ID.'
        : 'Unable to reach PalmPesa API right now. Please try again shortly.',
      retrySafeSameTransactionId: true,
      requiresNewTransactionId: false,
      isAmbiguous: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPalmPesaPaymentStatus(params: {
  apiToken: string;
  orderId: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): Promise<PalmPesaApiResult> {
  const token = params.apiToken.trim();
  const orderId = params.orderId.trim();
  if (!token) {
    return {
      ok: false,
      httpStatus: 0,
      error: 'PalmPesa API token is not configured on the server.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
      isAmbiguous: false,
    };
  }
  if (!orderId) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Missing PalmPesa order ID.',
      retrySafeSameTransactionId: false,
      requiresNewTransactionId: false,
      isAmbiguous: false,
    };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 12_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `${PALMPESA_INITIATE_URL}/${encodeURIComponent(orderId)}`;
    const res = await doFetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return {
          ok: false,
          httpStatus: res.status,
          error: 'PalmPesa status check returned invalid JSON.',
          retrySafeSameTransactionId: false,
          requiresNewTransactionId: false,
          isAmbiguous: true,
        };
      }
    }

    if (res.ok) {
      const data = extractPalmPesaData(parsed);
      const statusInfo = classifyPalmPesaStatus(data?.status || 'PENDING');
      return {
        ok: true,
        httpStatus: res.status,
        data,
        retrySafeSameTransactionId: false,
        requiresNewTransactionId: false,
        isAmbiguous: statusInfo.providerStatus === 'AMBIGUOUS',
      };
    }

    const mapped = formatPalmPesaHttpError(res.status, parsed);
    return {
      ok: false,
      httpStatus: res.status,
      error: mapped.error,
      retrySafeSameTransactionId: mapped.retrySafeSameTransactionId,
      requiresNewTransactionId: false,
      isAmbiguous: false,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      httpStatus: 0,
      error: isTimeout
        ? 'PalmPesa status request timed out. Please try checking again.'
        : 'Unable to reach PalmPesa status endpoint.',
      retrySafeSameTransactionId: true,
      requiresNewTransactionId: false,
      isAmbiguous: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface PalmPesaTransitionInput {
  savedOrderId?: string | null;
  savedTransactionId: string;
  savedAmount: number;
  savedCurrency: string;
  savedStatus: string;
  savedProviderStatus?: string | null;
  savedFulfilledAt?: Date | string | null;
  processedEventIds?: string[] | null;
  incomingOrderId?: string | null;
  incomingTransactionId?: string | null;
  incomingAmount?: number | string | null;
  incomingCurrency?: string | null;
  incomingStatus?: string | null;
  incomingEventName?: string | null;
  incomingEventId?: string | null;
}

export type PalmPesaTransitionDecision =
  | {
      action: 'ignore';
      reason: 'event_already_processed' | 'order_mismatch' | 'transaction_mismatch' | 'amount_mismatch' | 'currency_mismatch' | 'already_completed' | 'final_state_locked';
    }
  | {
      action: 'update';
      nextStatus: 'pending' | 'completed' | 'failed';
      nextProviderStatus: string;
      shouldFulfill: boolean;
      nextProcessedEventIds: string[];
    };

/**
 * Pure state-transition & idempotency evaluator shared between runtime updates and unit tests.
 */
export function evaluatePalmPesaTransition(
  input: PalmPesaTransitionInput
): PalmPesaTransitionDecision {
  const processed = Array.isArray(input.processedEventIds)
    ? input.processedEventIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
    : [];
  const eventId = (input.incomingEventId ?? '').trim();

  if (eventId && processed.includes(eventId)) {
    return { action: 'ignore', reason: 'event_already_processed' };
  }

  if (
    input.savedOrderId &&
    input.incomingOrderId &&
    input.savedOrderId.trim() !== input.incomingOrderId.trim()
  ) {
    return { action: 'ignore', reason: 'order_mismatch' };
  }

  if (
    input.incomingTransactionId &&
    input.savedTransactionId.trim() !== input.incomingTransactionId.trim()
  ) {
    return { action: 'ignore', reason: 'transaction_mismatch' };
  }

  if (input.incomingAmount !== undefined && input.incomingAmount !== null && input.incomingAmount !== '') {
    const numericAmount = Number(input.incomingAmount);
    if (!Number.isFinite(numericAmount) || Math.round(numericAmount) !== Math.round(input.savedAmount)) {
      return { action: 'ignore', reason: 'amount_mismatch' };
    }
  }

  if (input.incomingCurrency && input.incomingCurrency.trim().toUpperCase() !== input.savedCurrency.trim().toUpperCase()) {
    return { action: 'ignore', reason: 'currency_mismatch' };
  }

  const incoming = classifyPalmPesaStatus(input.incomingStatus || input.incomingEventName);
  const current = classifyPalmPesaStatus(input.savedProviderStatus || input.savedStatus);
  const alreadyFulfilled = Boolean(input.savedFulfilledAt);

  const nextProcessedEventIds = eventId
    ? [...processed, eventId].slice(-PALMPESA_MAX_PROCESSED_EVENTS)
    : processed;

  // Never downgrade a completed or already-fulfilled transaction
  if (alreadyFulfilled || input.savedStatus === 'completed' || current.providerStatus === 'COMPLETED') {
    if (incoming.providerStatus !== 'COMPLETED') {
      return { action: 'ignore', reason: 'already_completed' };
    }
    return {
      action: 'update',
      nextStatus: 'completed',
      nextProviderStatus: 'COMPLETED',
      shouldFulfill: !alreadyFulfilled,
      nextProcessedEventIds,
    };
  }

  // Late COMPLETED must always be accepted even after EXPIRED!
  if (incoming.isPaid) {
    return {
      action: 'update',
      nextStatus: 'completed',
      nextProviderStatus: 'COMPLETED',
      shouldFulfill: true,
      nextProcessedEventIds,
    };
  }

  // Do not overwrite final failed state with pending/ambiguous
  if (current.isFinal && !incoming.isFinal) {
    return { action: 'ignore', reason: 'final_state_locked' };
  }

  return {
    action: 'update',
    nextStatus: incoming.txStatus,
    nextProviderStatus: incoming.providerStatus,
    shouldFulfill: false,
    nextProcessedEventIds,
  };
}

export interface AppliedPalmPesaUpdateResult {
  matched: boolean;
  alreadyProcessed: boolean;
  fulfilledNow: boolean;
  ignoredReason?: string;
  transaction?: {
    id: number;
    userUid: string;
    userEmail: string;
    customerName: string | null;
    market: string;
    provider: string;
    currency: string;
    amount: number;
    planTier: string;
    creditsAdded: number;
    phoneNumber: string | null;
    status: 'pending' | 'completed' | 'failed';
    reference: string;
    externalOrderId: string | null;
    providerReference: string | null;
    providerChannel: string | null;
    providerStatus: string | null;
    failureReason: string | null;
    lastEventId: string | null;
    statusUrl: string | null;
    fulfilledAt: string | null;
    updatedAt: string | null;
    createdAt: string;
  };
  userEmailResolved?: string;
  userFullName?: string;
}

export async function applyPalmPesaStateUpdate(params: {
  orderId?: string | null;
  transactionId?: string | null;
  incomingStatus?: string | null;
  incomingEventName?: string | null;
  incomingAmount?: number | string | null;
  incomingCurrency?: string | null;
  eventId?: string | null;
  providerReference?: string | null;
  providerChannel?: string | null;
  failureReason?: string | null;
  statusUrl?: string | null;
}): Promise<AppliedPalmPesaUpdateResult> {
  const cleanOrderId = (params.orderId ?? '').trim();
  const cleanTxId = (params.transactionId ?? '').trim();
  if (!cleanOrderId && !cleanTxId) {
    return { matched: false, alreadyProcessed: false, fulfilledNow: false };
  }

  return withRlsContext('system', 'system_auth', async (tx) => {
    let rows: Array<typeof paymentTransactions.$inferSelect> = [];
    if (cleanOrderId) {
      rows = await tx
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.externalOrderId, cleanOrderId))
        .limit(1);
    }
    if (!rows[0] && cleanTxId) {
      rows = await tx
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.reference, cleanTxId))
        .limit(1);
    }

    const curr = rows[0];
    if (!curr) {
      return { matched: false, alreadyProcessed: false, fulfilledNow: false };
    }

    const decision = evaluatePalmPesaTransition({
      savedOrderId: curr.externalOrderId,
      savedTransactionId: curr.reference,
      savedAmount: curr.amount,
      savedCurrency: curr.currency,
      savedStatus: curr.status,
      savedProviderStatus: curr.providerStatus,
      savedFulfilledAt: curr.fulfilledAt,
      processedEventIds: curr.processedEventIdsJson,
      incomingOrderId: cleanOrderId || null,
      incomingTransactionId: cleanTxId || null,
      incomingAmount: params.incomingAmount,
      incomingCurrency: params.incomingCurrency,
      incomingStatus: params.incomingStatus,
      incomingEventName: params.incomingEventName,
      incomingEventId: params.eventId,
    });

    if (decision.action === 'ignore') {
      return {
        matched: true,
        alreadyProcessed: decision.reason === 'event_already_processed' || decision.reason === 'already_completed',
        fulfilledNow: false,
        ignoredReason: decision.reason,
        transaction: formatTxRow(curr),
      };
    }

    const now = new Date();
    const commonPatch = {
      status: decision.nextStatus,
      providerStatus: decision.nextProviderStatus,
      externalOrderId: curr.externalOrderId || cleanOrderId || null,
      providerReference: params.providerReference?.trim() || curr.providerReference || null,
      providerChannel: params.providerChannel?.trim() || curr.providerChannel || null,
      failureReason:
        decision.nextStatus === 'completed'
          ? null
          : params.failureReason?.trim() || curr.failureReason || null,
      statusUrl: params.statusUrl?.trim() || curr.statusUrl || null,
      lastEventId: params.eventId?.trim() || curr.lastEventId || null,
      processedEventIdsJson: decision.nextProcessedEventIds,
      updatedAt: now,
    };

    let updatedRow = curr;
    let fulfilledNow = false;
    let userFullName = curr.customerName || curr.userEmail.split('@')[0] || 'Builder';
    let userEmailResolved = curr.userEmail;

    if (decision.shouldFulfill) {
      // Atomic single-credit guard: only one concurrent callback or status poll can claim fulfilled_at IS NULL
      const claimed = await tx
        .update(paymentTransactions)
        .set({
          ...commonPatch,
          status: 'completed',
          providerStatus: 'COMPLETED',
          fulfilledAt: now,
        })
        .where(and(eq(paymentTransactions.id, curr.id), isNull(paymentTransactions.fulfilledAt)))
        .returning();

      if (claimed[0]) {
        updatedRow = claimed[0];
        fulfilledNow = true;

        const uRows = await tx.select().from(users).where(eq(users.uid, curr.userUid));
        if (uRows[0]) {
          userFullName = uRows[0].fullName || userFullName;
          if (!userEmailResolved || userEmailResolved.startsWith('guest@')) {
            userEmailResolved = uRows[0].email;
          }
          if (curr.creditsAdded > 0) {
            await tx
              .update(users)
              .set({
                planTier: curr.planTier,
                creditsBalance: sql`${users.creditsBalance} + ${curr.creditsAdded}`,
                topUpCredits: sql`${users.topUpCredits} + ${curr.creditsAdded}`,
              })
              .where(eq(users.uid, curr.userUid));
          }
        }
      } else {
        const refreshed = await tx
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.id, curr.id))
          .limit(1);
        updatedRow = refreshed[0] ?? curr;
      }
    } else {
      const saved = await tx
        .update(paymentTransactions)
        .set(commonPatch)
        .where(eq(paymentTransactions.id, curr.id))
        .returning();
      updatedRow = saved[0] ?? curr;
    }

    return {
      matched: true,
      alreadyProcessed: false,
      fulfilledNow,
      transaction: formatTxRow(updatedRow),
      userEmailResolved,
      userFullName,
    };
  });
}

function formatTxRow(r: typeof paymentTransactions.$inferSelect) {
  return {
    id: r.id,
    userUid: r.userUid,
    userEmail: r.userEmail,
    customerName: r.customerName ?? null,
    market: r.market === 'international' ? 'international' : 'local_tz',
    provider: r.provider,
    currency: r.currency,
    amount: r.amount,
    planTier: r.planTier,
    creditsAdded: r.creditsAdded,
    phoneNumber: r.phoneNumber ?? null,
    status: (r.status === 'failed' ? 'failed' : r.status === 'pending' ? 'pending' : 'completed') as
      | 'pending'
      | 'completed'
      | 'failed',
    reference: r.reference,
    externalOrderId: r.externalOrderId ?? null,
    providerReference: r.providerReference ?? null,
    providerChannel: r.providerChannel ?? null,
    providerStatus: r.providerStatus ?? null,
    failureReason: r.failureReason ?? null,
    lastEventId: r.lastEventId ?? null,
    statusUrl: r.statusUrl ?? null,
    fulfilledAt: r.fulfilledAt ? r.fulfilledAt.toISOString() : null,
    updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

/**
 * Computes real revenue totals (strictly 0 when there are no completed transactions).
 */
export function computeRevenueSummary(
  rows: Array<{ status: string; currency: string; amount: number; createdAt: Date | string }>,
  nowInput?: Date
): PaymentRevenueSummaryDTO {
  const empty = () => ({ tzs: 0, usd: 0, usdEquivalent: 0, count: 0 });
  const summary: PaymentRevenueSummaryDTO = {
    today: empty(),
    lastWeek: empty(),
    thisMonth: empty(),
    allTime: empty(),
  };

  const now = nowInput ? new Date(nowInput) : new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfLast7Days = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const toUsdEq = (amount: number, currency: string) => {
    const c = (currency || '').toUpperCase();
    if (c === 'TZS') return amount / 2650;
    if (c === 'KES') return amount / 130;
    if (c === 'UGX') return amount / 3700;
    if (c === 'EUR') return amount / 0.92;
    return amount;
  };

  const addToBucket = (
    bucket: { tzs: number; usd: number; usdEquivalent: number; count: number },
    amount: number,
    currency: string
  ) => {
    const safeAmt = Number.isFinite(amount) && amount > 0 ? amount : 0;
    const c = (currency || '').toUpperCase();
    if (c === 'TZS') {
      bucket.tzs += safeAmt;
    } else if (c === 'USD') {
      bucket.usd += safeAmt;
    }
    bucket.usdEquivalent += toUsdEq(safeAmt, c);
    bucket.count += 1;
  };

  for (const row of rows) {
    if (row.status !== 'completed') continue;
    const ts = row.createdAt instanceof Date ? row.createdAt.getTime() : new Date(row.createdAt).getTime();
    if (!Number.isFinite(ts)) continue;

    addToBucket(summary.allTime, row.amount, row.currency);
    if (ts >= startOfMonth) {
      addToBucket(summary.thisMonth, row.amount, row.currency);
    }
    if (ts >= startOfLast7Days) {
      addToBucket(summary.lastWeek, row.amount, row.currency);
    }
    if (ts >= startOfToday) {
      addToBucket(summary.today, row.amount, row.currency);
    }
  }

  for (const key of ['today', 'lastWeek', 'thisMonth', 'allTime'] as const) {
    summary[key].usdEquivalent = Number(summary[key].usdEquivalent.toFixed(2));
  }

  return summary;
}
