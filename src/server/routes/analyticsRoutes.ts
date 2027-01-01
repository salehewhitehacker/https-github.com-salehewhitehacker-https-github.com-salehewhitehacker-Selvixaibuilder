import { Router } from 'express';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import type { AnalyticsDateRange } from '../../shared/types/models.ts';
import {
  getWorkspaceAnalytics,
  hashVisitorId,
  inferDeviceType,
  inferTrafficSource,
  recordAnalyticsEvent,
} from '../services/admin/analyticsService.ts';

import { detectCountry } from '../services/geo/countryDetection.ts';
import { isUserAdminRole } from '../middleware/adminAuth.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';

export const analyticsRouter = Router();

const ALLOWED_RANGES = new Set<AnalyticsDateRange>(['7d', '30d', '90d', 'custom']);

function getClientIp(req: { ip?: string; headers: Record<string, string | string[] | undefined> }): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || '127.0.0.1';
}


/**
 * POST /api/analytics/track
 * Privacy-preserving event ingestion: IP is never persisted; only daily salted SHA-256 hash.
 */
analyticsRouter.post('/track', async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId =
      typeof body.projectId === 'string' && body.projectId.trim()
        ? body.projectId.trim().slice(0, 100)
        : 'platform';
    const ownerUid =
      typeof body.ownerUid === 'string' && body.ownerUid.trim()
        ? body.ownerUid.trim().slice(0, 120)
        : 'platform';
    const sessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim()
        ? body.sessionId.trim().slice(0, 80)
        : `sess_${Date.now()}`;
    const eventType = body.eventType === 'heartbeat' ? 'heartbeat' : 'page_view';
    const pagePath =
      typeof body.pagePath === 'string' && body.pagePath.trim()
        ? body.pagePath.trim().slice(0, 240)
        : '/';

    const userAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'browser';
    const clientIp = getClientIp(req);
    const visitorHash = hashVisitorId(clientIp, userAgent);

    const referrerHeader =
      typeof body.referrer === 'string'
        ? body.referrer
        : typeof req.headers.referer === 'string'
        ? req.headers.referer
        : '';

    const source =
      typeof body.source === 'string' && body.source.trim()
        ? body.source.trim().slice(0, 40)
        : inferTrafficSource(referrerHeader);

    const deviceType =
      body.deviceType === 'Desktop' ||
      body.deviceType === 'Mobile' ||
      body.deviceType === 'Tablet'
        ? body.deviceType
        : inferDeviceType(userAgent);

    const country = await detectCountry(req);

    await recordAnalyticsEvent({
      projectId,
      ownerUid,
      visitorHash,
      sessionId,
      eventType,
      pagePath,
      source,
      deviceType,
      countryCode: country.code,
      countryName:
        typeof body.countryName === 'string' && body.countryName.trim()
          ? body.countryName.trim().slice(0, 60)
          : country.name,
      durationSec:
        typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
          ? body.durationSec
          : 75,
      bounced: Boolean(body.bounced),
    });

    res.json({ ok: true });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Analytics Track', err);
      res.status(202).json({ ok: false, skipped: true });
      return;
    }
    console.error('[Analytics Track Error]', err);
    res.status(500).json({ error: 'Failed to record analytics event.' });
  }
});

/**
 * GET /api/analytics/overview
 * Aggregates live workspace or project analytics from Cloud SQL.
 */
analyticsRouter.get('/overview', async (req, res) => {
  try {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range: AnalyticsDateRange = ALLOWED_RANGES.has(rawRange as AnalyticsDateRange)
      ? (rawRange as AnalyticsDateRange)
      : '30d';
    const projectId =
      typeof req.query.projectId === 'string' ? req.query.projectId.trim() : 'all';
    const ownerUid =
      typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()
        ? req.query.ownerUid.trim()
        : 'platform';
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;

    if (ownerUid !== 'platform' || projectId !== 'all') {
      const caller = await resolveAuthenticatedPublicUser(req);
      if (!caller) {
        res.status(401).json({ error: 'Unauthorized: Sign in to view workspace analytics.' });
        return;
      }
      if (caller.uid !== ownerUid) {
        const isAdmin = await isUserAdminRole(caller.uid);
        if (!isAdmin) {
          res.status(403).json({ error: 'Forbidden: You do not have access to this workspace analytics.' });
          return;
        }
      }
    }

    const overview = await getWorkspaceAnalytics({
      ownerUid,
      projectId,
      range,
      from,
      to,
    });

    res.json({ overview });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Analytics Overview', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Analytics Overview Error]', err);
    res.status(500).json({ error: 'Failed to load analytics overview.' });
  }
});
