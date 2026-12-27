import { Router } from 'express';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import { extractClientIp } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  claimReferralInvite,
  ensureReferralSettingsSeeded,
  getReferralSummaryForUser,
  qualifyAndRewardReferral,
  recordReferrerActivityIp,
} from '../services/admin/referralService.ts';

export const referralRouter = Router();

const referralClaimLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many referral claim attempts. Please try again later.',
});

function readDeviceFp(req: { headers: Record<string, string | string[] | undefined>; body?: unknown }): string | null {
  const headerVal = req.headers['x-device-fp'];
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (typeof body.deviceFingerprint === 'string' && body.deviceFingerprint.trim()) {
    return body.deviceFingerprint.trim();
  }
  return null;
}

/**
 * GET /api/referrals/offer-info
 * Public offer metadata (dynamically reflects Admin Panel ON/OFF and credit amount).
 */
referralRouter.get('/offer-info', async (_req, res) => {
  try {
    const settings = await ensureReferralSettingsSeeded();
    res.json({ settings });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Referral Offer Info', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Referral Offer Info Error]', err);
    res.status(500).json({ error: 'Failed to load referral offer settings.' });
  }
});

/**
 * GET /api/referrals/me
 * Returns the signed-in user's unique invite code, live referral counts, earned credits, and history.
 * Also anchors the referrer's IP/device fingerprint to block same-IP incognito self-referrals.
 */
referralRouter.get('/me', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to view referral details.' });
      return;
    }
    const clientIp = extractClientIp(req);
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
    const deviceFp = readDeviceFp(req);
    void recordReferrerActivityIp({
      userUid: caller.uid,
      email: caller.email,
      ipAddress: clientIp,
      userAgent: ua,
      deviceFingerprint: deviceFp,
    });

    const summary = await getReferralSummaryForUser(caller.uid);
    res.json(summary);
  } catch (err) {
    console.error('[Referral Summary Error]', err);
    res.status(500).json({ error: 'Failed to load referral summary.' });
  }
});

/**
 * POST /api/referrals/claim
 * Attributed when an authenticated user signs up / syncs workspace after visiting /invite/:code.
 */
referralRouter.post('/claim', referralClaimLimiter, async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to claim a referral invite.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';

    if (!code) {
      res.status(400).json({ error: 'Referral code is required.' });
      return;
    }
    if (!/^SLV[A-Z0-9]{4,10}$/.test(code)) {
      res.status(400).json({ error: 'Invalid referral code format.' });
      return;
    }

    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
    const result = await claimReferralInvite({
      code,
      referredUid: caller.uid,
      referredEmail: caller.email,
      ipAddress: extractClientIp(req),
      userAgent: ua,
      deviceFingerprint: readDeviceFp(req),
    });

    if (result.status === 'blocked') {
      res.status(403).json(result);
      return;
    }

    res.json(result);
  } catch (err) {
    console.error('[Referral Claim Error]', err);
    res.status(500).json({ error: 'Failed to claim referral invite.' });
  }
});

/**
 * POST /api/referrals/qualify
 * Promotes a pending referral to rewarded when the signed-in invited user runs AI.
 */
referralRouter.post('/qualify', referralClaimLimiter, async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const result = await qualifyAndRewardReferral(
      caller.uid,
      extractClientIp(req),
      readDeviceFp(req)
    );
    res.json(result);
  } catch (err) {
    console.error('[Referral Qualify Error]', err);
    res.status(500).json({ error: 'Failed to process referral qualification.' });
  }
});
