import { Router } from 'express';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { validateAIBuildRequest } from '../middleware/validateInput.ts';
import { runAIBuilder } from '../services/ai/builderEngine.ts';
import { MaintenanceModeError, MissingApiKeyError } from '../services/ai/geminiClient.ts';
import { qualifyAndRewardReferral } from '../services/admin/referralService.ts';
import type { AIBuildRequest } from '../../shared/types/models.ts';

export const aiRouter = Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: 'AI generation rate limit reached. Please wait a few minutes before sending more requests.',
});

aiRouter.post('/generate', aiRateLimiter, validateAIBuildRequest, async (req, res) => {
  try {
    const payload = req.body as AIBuildRequest;
    const result = await runAIBuilder(payload);
    if (payload.userId) {
      qualifyAndRewardReferral(payload.userId).catch((err) => {
        console.warn('[Referral Qualify Warning]', err instanceof Error ? err.message : err);
      });
    }
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof MissingApiKeyError || err instanceof MaintenanceModeError) {
      res.status(503).json({
        error: err.message,
        code: err instanceof MaintenanceModeError ? 'AI_MAINTENANCE_MODE' : 'MISSING_API_KEY',
      });
      return;
    }

    const apiErr = err as { status?: number; message?: string };
    const status = apiErr.status;

    if (status === 400 || status === 403) {
      res.status(status).json({
        error:
          'Gemini API rejected the request or key configuration. Please verify GEMINI_API_KEY in Settings > Secrets.',
        code: 'API_KEY_INVALID',
      });
      return;
    }

    if (status === 429) {
      res.status(429).json({
        error: 'Gemini API quota exceeded. Please wait briefly or check your billing quota in Settings > Secrets.',
        code: 'RESOURCE_EXHAUSTED',
      });
      return;
    }

    console.error('[Selvix AI Generation Error]', apiErr.message || err);
    res.status(500).json({
      error: apiErr.message || 'Failed to generate application code. Please try again.',
      code: 'AI_GENERATION_FAILED',
    });
  }
});
