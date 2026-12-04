import { Router } from 'express';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { validateAIBuildRequest } from '../middleware/validateInput.ts';
import { runAIBuilder } from '../services/ai/builderEngine.ts';
import { MaintenanceModeError, MissingApiKeyError } from '../services/ai/geminiClient.ts';
import { generateStudioImages } from '../services/ai/imageStudioService.ts';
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

    if (status === 404) {
      res.status(502).json({
        error: 'The configured AI model is unavailable. Please retry or check Admin Panel -> Multi-Agent AI & Keys.',
        code: 'MODEL_NOT_FOUND',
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

aiRouter.post('/generate-images', aiRateLimiter, async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      prompt?: string;
      count?: number;
      aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
      referenceImages?: Array<{ mimeType: string; base64Data: string }>;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Please describe the image(s) you want Selvix AI to generate.' });
      return;
    }

    const result = await generateStudioImages({
      prompt: prompt.slice(0, 1500),
      count: typeof body.count === 'number' ? body.count : 4,
      aspectRatio: body.aspectRatio || '1:1',
      referenceImages: Array.isArray(body.referenceImages) ? body.referenceImages.slice(0, 3) : undefined,
    });

    res.json(result);
  } catch (err: unknown) {
    const apiErr = err as { status?: number; message?: string };
    const status = apiErr.status;
    if (status === 403 || status === 400) {
      res.status(status).json({
        error:
          'Image generation requires a billing-enabled Gemini API key or an OpenRouter API key configured in Admin Panel -> Multi-Agent AI & Keys.',
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: 'Image generation quota reached. Please try again shortly or upgrade your key in Admin Panel.',
      });
      return;
    }
    res.status(500).json({
      error: apiErr.message || 'Failed to generate AI images.',
    });
  }
});
