import compression from 'compression';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { checkDatabaseHealth } from '../db/index.ts';
import { isFirebaseAdminConfigured } from '../lib/firebase-admin.ts';
import { adminAuthRouter, publicAuthRouter } from './routes/adminAuthRoutes.ts';
import { adminRouter } from './routes/adminRoutes.ts';
import { aiRouter } from './routes/aiRoutes.ts';
import { analyticsRouter } from './routes/analyticsRoutes.ts';
import { deploymentRouter, publicAppRouter } from './routes/deploymentRoutes.ts';
import { integrationsRouter } from './routes/integrationsRoutes.ts';
import { mediaRouter } from './routes/mediaRoutes.ts';
import { paymentRouter } from './routes/paymentRoutes.ts';
import { previewRouter } from './routes/previewRoutes.ts';
import { projectSharingRouter } from './routes/projectSharingRoutes.ts';
import { publicCatalogRouter } from './routes/publicCatalogRoutes.ts';
import { referralRouter } from './routes/referralRoutes.ts';
import { uploadRouter } from './routes/uploadRoutes.ts';
import { getEffectiveGeminiRuntimeConfig } from './services/admin/platformCatalogService.ts';

/**
 * Builds the Express app with every /api/* and /app/* route.
 * Shared by the standalone Node server (cPanel / VPS, see server.ts) and the
 * Netlify Server entry (netlify/server/index.ts).
 */
export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers['x-no-compression']) return false;
        const ct = String(res.getHeader('Content-Type') || '');
        if (ct.includes('text/event-stream')) return false;
        return compression.filter(req, res);
      },
    })
  );

  const multimodalJsonParser = express.json({ limit: '30mb' });
  app.use('/api/uploads', multimodalJsonParser, uploadRouter);
  app.use('/api/ai', multimodalJsonParser, aiRouter);
  app.use('/api/admin/auth', express.json({ limit: '2mb' }), adminAuthRouter);
  app.use('/api/admin', express.json({ limit: '10mb' }), adminRouter);

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    const [dbHealth, aiCfg] = await Promise.all([
      checkDatabaseHealth(),
      getEffectiveGeminiRuntimeConfig().catch(() => null),
    ]);
    const aiConfigured = Boolean(
      aiCfg?.apiKey ||
        process.env.GEMINI_API_KEY?.trim() ||
        aiCfg?.openrouterApiKey ||
        process.env.OPENROUTER_API_KEY?.trim() ||
        aiCfg?.deepseekApiKey ||
        process.env.DEEPSEEK_API_KEY?.trim() ||
        aiCfg?.groqApiKey ||
        process.env.GROQ_API_KEY?.trim()
    );
    const firebaseConfigured = isFirebaseAdminConfigured();
    res.status(dbHealth.connected ? 200 : 503).json({
      ok: dbHealth.connected,
      service: 'SELVIX AI STUDIO',
      databaseConfigured: dbHealth.configured,
      databaseConnected: dbHealth.connected,
      ...(dbHealth.error ? { databaseError: dbHealth.error } : {}),
      aiConfigured,
      firebaseConfigured,
    });
  });

  app.use('/api/auth', publicAuthRouter);
  app.use('/api/public', publicCatalogRouter);
  app.use('/api/preview', previewRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/deployments', express.json({ limit: '12mb' }), deploymentRouter);
  app.use('/api/integrations', express.json({ limit: '6mb' }), integrationsRouter);
  app.use('/api/projects', express.json({ limit: '12mb' }), projectSharingRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/referrals', referralRouter);
  app.use('/app', publicAppRouter);

  app.use('/app', (_req, res) => {
    res.status(404).json({ error: 'Deployed application route not found.' });
  });

  // Malformed JSON error handler for /api/* routes
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400 &&
      req.path.startsWith('/api')
    ) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // Missing /api/* routes must never return the SPA HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  return app;
}
