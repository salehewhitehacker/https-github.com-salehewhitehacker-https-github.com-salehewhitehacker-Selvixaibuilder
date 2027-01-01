import { Router } from 'express';
import { extractClientIp } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { validateAIBuildRequest } from '../middleware/validateInput.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  DuplicateExecutionError,
  ExecutionCancelledError,
} from '../services/ai/agentReliability.ts';
import {
  cancelAIBuildJob,
  getAIBuildJobSnapshot,
  listRecentAIBuildJobsForUser,
  startDetachedAIBuildJob,
  subscribeToAIBuildJob,
  type AIBuildJobSnapshot,
} from '../services/ai/aiBuildJobManager.ts';
import { runAIBuilder } from '../services/ai/builderEngine.ts';
import { MaintenanceModeError, MissingApiKeyError } from '../services/ai/geminiClient.ts';
import { generateStudioImages } from '../services/ai/imageStudioService.ts';
import { qualifyAndRewardReferral } from '../services/admin/referralService.ts';
import { getEffectiveGeminiRuntimeConfig } from '../services/admin/platformCatalogService.ts';
import {
  checkAiDailyQuota,
  recordSecurityAlert,
  screenPromptForInjection,
} from '../services/admin/securityControlService.ts';
import type {
  AIBuildRequest,
  AvailableAIProvidersResponseDTO,
} from '../../shared/types/models.ts';

export const aiRouter = Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'AI generation rate limit reached. Please wait a few minutes before sending more requests.',
});

const aiDailyIpLimiter = createRateLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  maxRequests: 80,
  message: 'Daily AI generation limit reached for this network. Please try again tomorrow.',
});

function mapAIErrorResponse(err: unknown): { status: number; error: string; code: string } {
  if (err instanceof DuplicateExecutionError) {
    return { status: 409, error: err.message, code: 'DUPLICATE_EXECUTION' };
  }
  if (err instanceof ExecutionCancelledError) {
    return { status: 499, error: err.message, code: 'EXECUTION_CANCELLED' };
  }
  if (err instanceof MissingApiKeyError || err instanceof MaintenanceModeError) {
    return {
      status: 503,
      error: err.message,
      code: err instanceof MaintenanceModeError ? 'AI_MAINTENANCE_MODE' : 'MISSING_API_KEY',
    };
  }

  const apiErr = err as { status?: number; message?: string };
  const status = apiErr.status;

  if (status === 400 || status === 403) {
    return {
      status,
      error:
        'SELVIX AI could not authorize this request. Please contact an administrator to verify AI engine configuration.',
      code: 'AI_AUTH_ERROR',
    };
  }

  if (status === 404) {
    return {
      status: 502,
      error: 'The active SELVIX AI engine is temporarily unavailable. Please retry in a moment.',
      code: 'AI_MODEL_UNAVAILABLE',
    };
  }

  if (status === 429) {
    return {
      status: 429,
      error: 'SELVIX AI is currently busy. Please wait briefly and try again.',
      code: 'RESOURCE_EXHAUSTED',
    };
  }

  return {
    status: 500,
    error: 'SELVIX AI could not complete this request right now. Please try again.',
    code: 'AI_GENERATION_FAILED',
  };
}

// Public availability endpoint — never exposes third-party provider names, model IDs, or keys
aiRouter.get('/providers', async (_req, res) => {
  try {
    const cfg = await getEffectiveGeminiRuntimeConfig();
    const configured = Boolean(
      cfg.apiKey || cfg.deepseekApiKey || cfg.openrouterApiKey || cfg.groqApiKey
    );

    const payload: AvailableAIProvidersResponseDTO = {
      configured,
      defaultModelLabel: configured ? 'SELVIX AI' : 'Unavailable',
      models: [],
      providers: [],
    };

    res.json(payload);
  } catch (err) {
    console.warn('[SELVIX AI Availability Check Warning]', err instanceof Error ? err.message : err);
    res.json({
      configured: false,
      defaultModelLabel: 'Unavailable',
      models: [],
      providers: [],
    } satisfies AvailableAIProvidersResponseDTO);
  }
});

const requireAiAuth = async (
  req: Parameters<Parameters<typeof aiRouter.post>[1]>[0],
  res: Parameters<Parameters<typeof aiRouter.post>[1]>[1],
  next: Parameters<Parameters<typeof aiRouter.post>[1]>[2]
): Promise<void> => {
  const caller = await resolveAuthenticatedPublicUser(req);
  if (!caller) {
    res.status(401).json({ error: 'Please sign in before running AI builds.' });
    return;
  }
  res.locals.aiCaller = caller;
  next();
};

aiRouter.post('/generate', aiRateLimiter, aiDailyIpLimiter, requireAiAuth, validateAIBuildRequest, async (req, res) => {
  try {
    const caller = res.locals.aiCaller as { uid: string; email?: string };
    const quota = await checkAiDailyQuota(caller.uid);
    if (!quota.allowed) {
      res.status(429).json({
        error: quota.reason || 'Daily AI generation limit reached.',
        code: 'DAILY_QUOTA_EXCEEDED',
      });
      return;
    }

    const payload: AIBuildRequest = { ...(req.body as AIBuildRequest), userId: caller.uid };
    const screening = screenPromptForInjection(payload.prompt);
    if (screening.flagged) {
      void recordSecurityAlert({
        userUid: caller.uid,
        email: caller.email || null,
        eventType: 'prompt_injection_attempt',
        severity: 'high',
        riskScore: screening.riskScore,
        ipAddress: extractClientIp(req),
        details: { signals: screening.signals, projectId: payload.projectId || null },
      });
    }

    const result = await runAIBuilder(payload);
    const deviceFp = typeof req.headers['x-device-fp'] === 'string' ? req.headers['x-device-fp'] : null;
    qualifyAndRewardReferral(caller.uid, extractClientIp(req), deviceFp).catch((err) => {
      console.warn('[Referral Qualify Warning]', err instanceof Error ? err.message : err);
    });
    res.json(result);
  } catch (err: unknown) {
    const mapped = mapAIErrorResponse(err);
    if (mapped.status >= 500) {
      console.error('[Selvix AI Generation Error]', err instanceof Error ? err.message : err);
    }
    res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
  }
});

function attachJobToSse(
  res: Parameters<Parameters<typeof aiRouter.post>[1]>[1],
  runId: string,
  userId: string,
  replay: boolean
): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const writeSse = (event: string, data: unknown) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const writeFinal = (snap: AIBuildJobSnapshot) => {
    if (snap.status === 'completed' && snap.result) {
      writeSse('result', snap.result);
    } else if (snap.status === 'cancelled') {
      writeSse('error', {
        error: snap.error || 'Generation stopped by user before completion.',
        code: snap.errorCode || 'EXECUTION_CANCELLED',
        status: snap.errorStatus || 499,
      });
    } else {
      writeSse('error', {
        error: snap.error || 'SELVIX AI could not complete this request right now.',
        code: snap.errorCode || 'AI_GENERATION_FAILED',
        status: snap.errorStatus || 500,
      });
    }
    if (!res.writableEnded) res.end();
  };

  // Emit started immediately so client persists runId before any heavy work finishes
  writeSse('started', { runId, status: 'running' });

  const keepAlive = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      clearInterval(keepAlive);
      return;
    }
    res.write(': keepalive\n\n');
  }, 12_000);
  keepAlive.unref?.();

  const sub = subscribeToAIBuildJob(
    runId,
    userId,
    {
      onEvent: (evt) => writeSse('step', evt),
      onDone: (snap) => {
        clearInterval(keepAlive);
        writeFinal(snap);
      },
    },
    replay
  );

  if (!sub.found) {
    clearInterval(keepAlive);
    writeSse('error', { error: 'AI build job not found or expired.', code: 'JOB_NOT_FOUND', status: 404 });
    res.end();
    return;
  }
  if (sub.forbidden) {
    clearInterval(keepAlive);
    writeSse('error', { error: 'Forbidden: job belongs to another account.', code: 'FORBIDDEN', status: 403 });
    res.end();
    return;
  }
  if (sub.finished) {
    clearInterval(keepAlive);
    writeFinal(sub.finished);
    return;
  }

  // CRITICAL: Closing the browser tab or switching apps only unsubscribes THIS socket —
  // the detached AI build job keeps running to completion on the server!
  res.on('close', () => {
    clearInterval(keepAlive);
    sub.unsubscribe();
  });
}

// Real-time Server-Sent Events (SSE) execution stream backed by detached background jobs
aiRouter.post('/generate/stream', aiRateLimiter, aiDailyIpLimiter, requireAiAuth, validateAIBuildRequest, async (req, res) => {
  const caller = res.locals.aiCaller as { uid: string; email?: string };
  const quota = await checkAiDailyQuota(caller.uid);
  if (!quota.allowed) {
    res.status(429).json({
      error: quota.reason || 'Daily AI generation limit reached.',
      code: 'DAILY_QUOTA_EXCEEDED',
    });
    return;
  }

  const payload: AIBuildRequest = { ...(req.body as AIBuildRequest), userId: caller.uid };
  const screening = screenPromptForInjection(payload.prompt);
  if (screening.flagged) {
    void recordSecurityAlert({
      userUid: caller.uid,
      email: caller.email || null,
      eventType: 'prompt_injection_attempt',
      severity: 'high',
      riskScore: screening.riskScore,
      ipAddress: extractClientIp(req),
      details: { signals: screening.signals, projectId: payload.projectId || null },
    });
  }

  const deviceFp = typeof req.headers['x-device-fp'] === 'string' ? req.headers['x-device-fp'] : null;

  const job = startDetachedAIBuildJob({
    userId: caller.uid,
    request: payload,
    mapError: mapAIErrorResponse,
    onSuccess: () => {
      qualifyAndRewardReferral(caller.uid, extractClientIp(req), deviceFp).catch((err) => {
        console.warn('[Referral Qualify Warning]', err instanceof Error ? err.message : err);
      });
    },
  });

  attachJobToSse(res, job.snapshot.runId, caller.uid, false);
});

// List recent active/completed AI jobs for the authenticated user (optional ?projectId= filter)
aiRouter.get('/jobs', requireAiAuth, (req, res) => {
  const caller = res.locals.aiCaller as { uid: string };
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : undefined;
  const jobs = listRecentAIBuildJobsForUser(caller.uid, projectId).map((j) => ({
    runId: j.runId,
    projectId: j.projectId,
    prompt: j.prompt,
    mode: j.mode,
    status: j.status,
    liveStatusMessage: j.liveStatusMessage,
    hasResult: Boolean(j.result),
    error: j.error,
    errorCode: j.errorCode,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
    completedAt: j.completedAt,
  }));
  res.json({ jobs });
});

// Fetch full AI build job state (including final result payload once completed)
aiRouter.get('/jobs/:runId', requireAiAuth, (req, res) => {
  const caller = res.locals.aiCaller as { uid: string };
  const runId = typeof req.params.runId === 'string' ? req.params.runId.trim() : '';
  if (!runId || runId.length > 120) {
    res.status(400).json({ error: 'Valid runId is required.' });
    return;
  }
  const found = getAIBuildJobSnapshot(runId, caller.uid);
  if (!found.found) {
    res.status(404).json({ error: 'AI build job not found or expired.' });
    return;
  }
  if (found.forbidden) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  res.json({ job: found.snapshot });
});

// Reconnect SSE stream to an in-flight (or recently finished) AI build job with full replay
aiRouter.get('/jobs/:runId/stream', requireAiAuth, (req, res) => {
  const caller = res.locals.aiCaller as { uid: string };
  const runId = typeof req.params.runId === 'string' ? req.params.runId.trim() : '';
  if (!runId || runId.length > 120) {
    res.status(400).json({ error: 'Valid runId is required.' });
    return;
  }
  attachJobToSse(res, runId, caller.uid, true);
});

aiRouter.post('/cancel', async (req, res) => {
  const caller = await resolveAuthenticatedPublicUser(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const runId = typeof req.body?.runId === 'string' ? req.body.runId.trim() : '';
  if (!runId || runId.length > 120) {
    res.status(400).json({ error: 'Valid runId is required.' });
    return;
  }
  const outcome = cancelAIBuildJob(runId, caller.uid);
  if (outcome.forbidden) {
    res.status(403).json({ error: 'Forbidden: cannot cancel another user run.' });
    return;
  }
  res.json({ ok: outcome.ok, runId, cancelled: outcome.cancelled });
});

aiRouter.post('/generate-images', aiRateLimiter, aiDailyIpLimiter, async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in before generating images.' });
      return;
    }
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
        error: 'SELVIX AI image generation is not authorized right now. Please contact an administrator.',
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: 'SELVIX AI image generation is currently busy. Please try again shortly.',
      });
      return;
    }
    res.status(500).json({
      error: 'SELVIX AI could not generate images right now. Please try again.',
    });
  }
});
