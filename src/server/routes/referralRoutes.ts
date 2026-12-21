import { Router } from 'express';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import {
  claimReferralInvite,
  ensureReferralSettingsSeeded,
  getReferralSummaryForUser,
  qualifyAndRewardReferral,
} from '../services/admin/referralService.ts';

export const referralRouter = Router();

function extractClientIp(req: {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || '127.0.0.1';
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
 * GET /api/referrals/me?uid=...
 * Returns user's unique invite code, live referral counts, earned credits, and history.
 */
referralRouter.get('/me', async (req, res) => {
  try {
    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    if (!uid) {
      res.status(400).json({ error: 'User UID is required.' });
      return;
    }
    const summary = await getReferralSummaryForUser(uid);
    res.json(summary);
  } catch (err) {
    console.error('[Referral Summary Error]', err);
    res.status(500).json({ error: 'Failed to load referral summary.' });
  }
});

/**
 * POST /api/referrals/claim
 * Attributed when a user visits /invite/:code and signs up / syncs workspace.
 */
referralRouter.post('/claim', async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';

    if (!code || !uid || !email) {
      res.status(400).json({ error: 'code, uid, and email are required.' });
      return;
    }

    const result = await claimReferralInvite({
      code,
      referredUid: uid,
      referredEmail: email,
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
 * Promotes a pending referral to rewarded when the invited user runs AI.
 */
referralRouter.post('/qualify', async (req, res) => {
  try {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }
    const result = await qualifyAndRewardReferral(uid);
    res.json(result);
  } catch (err) {
    console.error('[Referral Qualify Error]', err);
    res.status(500).json({ error: 'Failed to process referral qualification.' });
  }
});
