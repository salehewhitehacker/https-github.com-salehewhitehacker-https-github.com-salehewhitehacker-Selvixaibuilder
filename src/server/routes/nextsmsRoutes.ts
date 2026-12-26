import { Router, type Request, type Response } from 'express';
import { extractClientIp } from '../middleware/adminAuth.ts';
import { recordSecurityEvent } from '../services/admin/enterpriseTelemetryService.ts';
import {
  sanitizeCallbackPayload,
  updateOtpDeliveryFromCallback,
  verifyNextSmsCallbackToken,
} from '../services/nextsmsService.ts';

export const nextsmsRouter = Router();

function extractCallbackToken(req: Request): string | null {
  const headerToken =
    (req.headers['x-nextsms-callback-token'] as string | undefined) ||
    (req.headers['x-callback-token'] as string | undefined);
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
  if (value.includes('fail') || value.includes('reject') || value.includes('error') || value.includes('undeliver')) {
    return 'failed';
  }
  if (value.includes('sent') || value.includes('accept') || value.includes('queue')) return 'sent';
  return null;
}

/**
 * POST /api/webhooks/nextsms/delivery
 * Verifies NextSMS callback token in constant time, fails closed if unconfigured,
 * strips sensitive keys, and updates otp_delivery_logs.
 */
nextsmsRouter.post('/delivery', async (req: Request, res: Response) => {
  const ipAddress = extractClientIp(req);
  const candidateToken = extractCallbackToken(req);

  if (!verifyNextSmsCallbackToken(candidateToken)) {
    await recordSecurityEvent({
      eventType: 'rate_limit',
      severity: 'high',
      ipAddress,
      userAgent: String(req.headers['user-agent'] || ''),
      details: { reason: 'invalid_nextsms_callback_token' },
    }).catch(() => undefined);
    res.status(401).json({ error: 'Unauthorized callback signature.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const messageIdRaw =
    body.messageId ||
    body.message_id ||
    body.id ||
    (Array.isArray(body.results) && body.results[0] && typeof body.results[0] === 'object'
      ? (body.results[0] as Record<string, unknown>).messageId ||
        (body.results[0] as Record<string, unknown>).message_id
      : '');
  const messageId = typeof messageIdRaw === 'string' ? messageIdRaw.trim() : '';

  const statusObj =
    body.status && typeof body.status === 'object'
      ? (body.status as Record<string, unknown>)
      : null;
  const rawStatus =
    (typeof body.status === 'string' ? body.status : null) ||
    (typeof statusObj?.groupName === 'string' ? statusObj.groupName : null) ||
    (typeof statusObj?.name === 'string' ? statusObj.name : null) ||
    (typeof body.event === 'string' ? body.event : null);

  const mappedStatus = mapProviderStatus(rawStatus);
  const errorCode =
    typeof statusObj?.id === 'number' || typeof statusObj?.id === 'string'
      ? String(statusObj.id)
      : typeof body.errorCode === 'string'
        ? body.errorCode
        : null;
  const errorSummary =
    typeof statusObj?.description === 'string'
      ? statusObj.description
      : typeof body.error === 'string'
        ? body.error
        : null;

  const sanitizedPayload = sanitizeCallbackPayload(body);

  let updated = false;
  if (messageId && mappedStatus) {
    updated = await updateOtpDeliveryFromCallback({
      providerMessageId: messageId,
      status: mappedStatus,
      errorCode,
      errorSummary,
      sanitizedPayload,
    });
  }

  res.status(200).json({ ok: true, updated });
});
