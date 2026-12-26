import { Router } from 'express';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  claimReferralInvite,
  ensureReferralSettingsSeeded,
  getReferralSummaryForUser,
  qualifyAndRewardReferral,
} from '../services/admin/referralService.ts';

export const referralRouter = Router();

const referralClaimLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many referral claim attempts. Please try again later.',
});

function extractClientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return (req.ip || req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '').trim();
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
 */
referralRouter.get('/me', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to view referral details.' });
      return;
    }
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
    const code = typeof body.code === 'string' ? body.code.trim() : '';

    if (!code) {
      res.status(400).json({ error: 'Referral code is required.' });
      return;
    }

    const result = await claimReferralInvite({
      code,
      referredUid: caller.uid,
      referredEmail: caller.email,
      ipAddress: extractClientIp(req),
    });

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
    const result = await qualifyAndRewardReferral(caller.uid);
    res.json(result);
  } catch (err) {
    console.error('[Referral Qualify Error]', err);
    res.status(500).json({ error: 'Failed to process referral qualification.' });
  }
});
