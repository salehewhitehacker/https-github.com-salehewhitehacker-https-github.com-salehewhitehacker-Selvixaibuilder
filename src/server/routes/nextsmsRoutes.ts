import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { extractClientIp } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { recordSecurityEvent } from '../services/admin/enterpriseTelemetryService.ts';
import {
  sanitizeCallbackPayload,
  updateOtpDeliveryFromCallback,
  verifyNextSmsCallbackSignature,
  verifyNextSmsCallbackToken,
} from '../services/nextsmsService.ts';

export const nextsmsRouter = Router();

// Abuse protection: allow generous retry bursts while capping floods per IP
const webhookIpLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 120,
  message: 'Too many webhook callback requests. Slow down and retry.',
});

// Bounded in-memory deduplication cache for ultra-fast duplicate callback suppression
const RECENT_EVENT_CACHE_MAX = 5000;
const RECENT_EVENT_TTL_MS = 30 * 60 * 1000;
const recentEventCache = new Map<string, number>();

function recordRecentEvent(eventId: string): boolean {
  const now = Date.now();
  const prev = recentEventCache.get(eventId);
  if (prev && now - prev < RECENT_EVENT_TTL_MS) {
    return false; // Duplicate within TTL window
  }
  if (recentEventCache.size >= RECENT_EVENT_CACHE_MAX) {
    const oldestKey = recentEventCache.keys().next().value;
    if (oldestKey !== undefined) recentEventCache.delete(oldestKey);
  }
  recentEventCache.set(eventId, now);
  return true;
}

export function clearWebhookEventCacheForTest(): void {
  recentEventCache.clear();
}

function extractCallbackToken(req: Request): string | null {
  const headerToken =
    (req.headers['x-nextsms-callback-token'] as string | undefined) ||
    (req.headers['x-callback-token'] as string | undefined) ||
    (req.headers['x-webhook-token'] as string | undefined);
  if (headerToken && headerToken.trim()) return headerToken.trim();

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return bearer;
  }

  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  return queryToken || null;
}

function mapProviderStatus(rawStatus: unknown): 'sent' | 'delivered' | 'read' | 'failed' | null {
  const value = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : '';
  if (!value) return null;
  if (value.includes('deliver')) return 'delivered';
  if (value.includes('read') || value.includes('seen')) return 'read';
  if (
    value.includes('fail') ||
    value.includes('reject') ||
    value.includes('error') ||
    value.includes('undeliver') ||
    value.includes('expired')
  ) {
    return 'failed';
  }
  if (value.includes('sent') || value.includes('accept') || value.includes('queue') || value.includes('pending')) {
    return 'sent';
  }
  return null;
}

interface ParsedDeliveryReport {
  messageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  eventId: string;
  errorCode: string | null;
  errorSummary: string | null;
  sanitizedPayload: Record<string, unknown>;
}

function computeDeterministicEventId(params: {
  deliveryHeaderId?: string | null;
  messageId: string;
  status: string;
  timestamp?: string | null;
  errorCode?: string | null;
}): string {
  if (params.deliveryHeaderId && params.deliveryHeaderId.trim()) {
    return crypto
      .createHash('sha256')
      .update(`hdr:${params.deliveryHeaderId.trim()}:${params.messageId}:${params.status}`)
      .digest('hex')
      .slice(0, 32);
  }
  return crypto
    .createHash('sha256')
    .update(
      `evt:${params.messageId}:${params.status}:${params.timestamp || ''}:${params.errorCode || ''}`
    )
    .digest('hex')
    .slice(0, 32);
}

function parseSingleReport(
  item: unknown,
  fallbackEventName: string | null,
  deliveryHeaderId: string | null
): ParsedDeliveryReport | null {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const obj = item as Record<string, unknown>;

  const messageIdRaw = obj.messageId ?? obj.message_id ?? obj.id ?? '';
  const messageId =
    typeof messageIdRaw === 'string' && messageIdRaw.trim().length > 0 && messageIdRaw.trim().length <= 160
      ? messageIdRaw.trim()
      : '';
  if (!messageId) return null;

  const statusObj =
    obj.status && typeof obj.status === 'object' && !Array.isArray(obj.status)
      ? (obj.status as Record<string, unknown>)
      : null;

  const rawStatus =
    (typeof obj.status === 'string' ? obj.status : null) ??
    (typeof statusObj?.groupName === 'string' ? statusObj.groupName : null) ??
    (typeof statusObj?.name === 'string' ? statusObj.name : null) ??
    fallbackEventName;

  const status = mapProviderStatus(rawStatus);
  if (!status) return null;

  const errorCodeRaw =
    (typeof statusObj?.id === 'number' || typeof statusObj?.id === 'string' ? String(statusObj.id) : null) ??
    (typeof obj.errorCode === 'string' ? obj.errorCode : null) ??
    (typeof obj.error_code === 'string' ? obj.error_code : null);
  const errorCode = errorCodeRaw ? errorCodeRaw.slice(0, 64) : null;

  const errorSummaryRaw =
    (typeof statusObj?.description === 'string' ? statusObj.description : null) ??
    (typeof obj.error === 'string' ? obj.error : null) ??
    (typeof obj.errorMessage === 'string' ? obj.errorMessage : null);
  const errorSummary = errorSummaryRaw ? errorSummaryRaw.slice(0, 260) : null;

  const tsRaw =
    (typeof obj.delivered_at === 'string' ? obj.delivered_at : null) ??
    (typeof obj.doneAt === 'string' ? obj.doneAt : null) ??
    (typeof obj.timestamp === 'string' ? obj.timestamp : null) ??
    (typeof obj.sent_at === 'string' ? obj.sent_at : null);

  const sanitizedPayload = sanitizeCallbackPayload(obj);
  const eventId = computeDeterministicEventId({
    deliveryHeaderId,
    messageId,
    status,
    timestamp: tsRaw,
    errorCode,
  });

  return {
    messageId,
    status,
    eventId,
    errorCode,
    errorSummary,
    sanitizedPayload,
  };
}

function parseCallbackPayload(
  body: unknown,
  deliveryHeaderId: string | null,
  eventHeaderName: string | null
): ParsedDeliveryReport[] | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const root = body as Record<string, unknown>;
  const fallbackEvent =
    (typeof root.event === 'string' ? root.event : null) ?? eventHeaderName;

  // Format A: NextSMS/Infobip-style batch results array: { results: [{ messageId, status: { groupName, name, id, description } }] }
  if (Array.isArray(root.results)) {
    if (root.results.length === 0 || root.results.length > 25) return null;
    const reports: ParsedDeliveryReport[] = [];
    for (const item of root.results) {
      const parsed = parseSingleReport(item, fallbackEvent, deliveryHeaderId);
      if (!parsed) return null;
      reports.push(parsed);
    }
    return reports;
  }

  // Format B: message.co.tz v2 webhook format: { event: "message.delivered", data: { id, status, to, error, ... } }
  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
    const single = parseSingleReport(root.data, fallbackEvent, deliveryHeaderId);
    return single ? [single] : null;
  }

  // Format C: Flat single delivery report: { messageId, status, ... }
  const single = parseSingleReport(root, fallbackEvent, deliveryHeaderId);
  return single ? [single] : null;
}

// Body parser error guard (handles oversized payloads -> 413 and invalid JSON -> 400)
nextsmsRouter.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (!err || typeof err !== 'object') {
    next();
    return;
  }
  const errObj = err as { type?: string; status?: number };
  if (errObj.type === 'entity.too.large' || errObj.status === 413) {
    res.status(413).json({ error: 'Callback payload exceeds maximum allowed size (64KB).' });
    return;
  }
  if (err instanceof SyntaxError || errObj.status === 400) {
    res.status(400).json({ error: 'Malformed JSON callback payload.' });
    return;
  }
  next(err);
});

/**
 * POST /api/webhooks/nextsms/delivery
 * Secure NextSMS delivery callback endpoint:
 * - Verifies NEXTSMS_CALLBACK_TOKEN in constant time (header, Bearer, query fallback, or HMAC-SHA256 raw-body signature)
 * - Fails closed when unconfigured or invalid
 * - Strictly validates JSON payload shape
 * - Enforces idempotency + monotonic delivery status transitions
 * - Logs sanitized metadata without exposing credentials, OTPs, or unmasked phone numbers
 */
nextsmsRouter.post('/delivery', webhookIpLimiter, async (req: Request, res: Response) => {
  const ipAddress = extractClientIp(req);
  const rawBodyBuf = Buffer.isBuffer(req.body) ? req.body : null;
  const deliveryHeaderId =
    typeof req.headers['x-message-delivery'] === 'string'
      ? req.headers['x-message-delivery'].trim().slice(0, 128)
      : null;
  const eventHeaderName =
    typeof req.headers['x-message-event'] === 'string'
      ? req.headers['x-message-event'].trim().slice(0, 64)
      : null;

  const candidateToken = extractCallbackToken(req);
  const sigHeader =
    typeof req.headers['x-message-signature'] === 'string'
      ? req.headers['x-message-signature']
      : null;
  const tsHeader =
    typeof req.headers['x-message-timestamp'] === 'string'
      ? req.headers['x-message-timestamp']
      : null;

  const tokenOk = await verifyNextSmsCallbackToken(candidateToken);
  const signatureOk =
    !tokenOk && sigHeader && tsHeader && rawBodyBuf
      ? await verifyNextSmsCallbackSignature({
          rawBody: rawBodyBuf,
          timestampHeader: tsHeader,
          signatureHeader: sigHeader,
        })
      : false;

  if (!tokenOk && !signatureOk) {
    await recordSecurityEvent({
      eventType: 'rate_limit',
      severity: 'high',
      ipAddress,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
      details: { reason: 'invalid_nextsms_callback_auth' },
    }).catch(() => undefined);
    res.status(401).json({ error: 'Unauthorized callback signature or token.' });
    return;
  }

  // Parse JSON body cleanly from raw Buffer (when mounted with express.raw) or parsed object
  let parsedBody: unknown = req.body;
  if (rawBodyBuf) {
    if (rawBodyBuf.length === 0) {
      res.status(400).json({ error: 'Empty callback payload.' });
      return;
    }
    try {
      parsedBody = JSON.parse(rawBodyBuf.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed JSON callback payload.' });
      return;
    }
  }

  const reports = parseCallbackPayload(parsedBody, deliveryHeaderId, eventHeaderName);
  if (!reports || reports.length === 0) {
    res.status(400).json({
      error: 'Invalid delivery callback payload. Expected valid messageId/id and delivery status.',
    });
    return;
  }

  let updatedCount = 0;
  let duplicateCount = 0;
  let unmatchedCount = 0;

  for (const report of reports) {
    const isFreshInMemory = recordRecentEvent(report.eventId);
    if (!isFreshInMemory) {
      duplicateCount += 1;
      continue;
    }

    const result = await updateOtpDeliveryFromCallback({
      providerMessageId: report.messageId,
      status: report.status,
      eventId: report.eventId,
      errorCode: report.errorCode,
      errorSummary: report.errorSummary,
      sanitizedPayload: report.sanitizedPayload,
    });

    if (result.duplicate) {
      duplicateCount += 1;
    } else if (result.updated) {
      updatedCount += 1;
    } else if (!result.matched) {
      unmatchedCount += 1;
    }
  }

  // Safe non-sensitive operational log (never prints tokens, OTPs, or unmasked phones)
  console.info(
    `[NextSMS Webhook] auth=${tokenOk ? 'token' : 'hmac'} total=${reports.length} updated=${updatedCount} duplicate=${duplicateCount} unmatched=${unmatchedCount}`
  );

  res.status(200).json({
    ok: true,
    received: reports.length,
    updated: updatedCount,
    duplicate: duplicateCount > 0 && updatedCount === 0,
    duplicates: duplicateCount,
    unmatched: unmatchedCount,
  });
});
