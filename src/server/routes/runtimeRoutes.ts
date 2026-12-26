import { Router } from 'express';
import type { ProjectStackId } from '../../shared/types/models.ts';
import { isUserAdminRole } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { validateSandboxRequest } from '../middleware/validateInput.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  executeProjectInSandbox,
  getRuntimeCapabilities,
} from '../services/runtime/toolchainService.ts';

export const runtimeRouter = Router();

const runtimeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 45,
  message: 'Too many code execution or validation requests. Please wait briefly.',
});

runtimeRouter.get('/capabilities', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to inspect runtime capabilities.' });
      return;
    }
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const capabilities = await getRuntimeCapabilities(refresh);
    const isAdmin = await isUserAdminRole(caller.uid);
    if (!isAdmin) {
      res.json({
        ...capabilities,
        hostOs: 'managed-sandbox',
        binaries: capabilities.binaries.map((b) => ({
          ...b,
          version: b.available ? 'available' : undefined,
        })),
      });
      return;
    }
    res.json(capabilities);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to inspect server runtime capabilities.';
    res.status(500).json({ error: message });
  }
});

runtimeRouter.post(
  '/execute',
  runtimeLimiter,
  async (req, res, next) => {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to run code validation.' });
      return;
    }
    res.locals.runtimeUser = caller;
    next();
  },
  validateSandboxRequest,
  async (req, res) => {
    try {
    const { files, action, targetStack } = req.body as {
      files: Array<{ path: string; content: string }>;
      action?: 'validate' | 'run' | 'test';
      targetStack?: ProjectStackId;
    };
    const result = await executeProjectInSandbox({
      files,
      action: action ?? 'run',
      preferredStack: targetStack,
    });
    res.json(result);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Sandbox execution failed unexpectedly.';
    res.status(500).json({ error: message });
  }
});
