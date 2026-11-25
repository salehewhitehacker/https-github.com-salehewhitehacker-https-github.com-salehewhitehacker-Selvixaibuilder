import { Router } from 'express';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { validateBundleRequest } from '../middleware/validateInput.ts';
import { bundleVirtualProject, getVendorRuntimeJs } from '../services/preview/bundlerService.ts';

export const previewRouter = Router();

const previewLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 120,
  message: 'Too many preview bundle requests. Slow down briefly.',
});

previewRouter.get('/vendor.js', async (_req, res) => {
  try {
    const js = await getVendorRuntimeJs();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(js);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load preview runtime.';
    res.status(500).json({ error: message });
  }
});

previewRouter.post('/bundle', previewLimiter, validateBundleRequest, async (req, res) => {
  const { files } = req.body as { files: Array<{ path: string; content: string }> };
  const result = await bundleVirtualProject(files);
  res.json(result);
});
