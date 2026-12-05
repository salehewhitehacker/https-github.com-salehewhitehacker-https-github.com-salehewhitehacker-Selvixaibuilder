import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminAuthRouter, publicAuthRouter } from './src/server/routes/adminAuthRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { aiRouter } from './src/server/routes/aiRoutes.ts';
import { analyticsRouter } from './src/server/routes/analyticsRoutes.ts';
import { deploymentRouter, publicAppRouter } from './src/server/routes/deploymentRoutes.ts';
import { integrationsRouter } from './src/server/routes/integrationsRoutes.ts';
import { mediaRouter } from './src/server/routes/mediaRoutes.ts';
import { paymentRouter } from './src/server/routes/paymentRoutes.ts';
import { previewRouter } from './src/server/routes/previewRoutes.ts';
import { publicCatalogRouter } from './src/server/routes/publicCatalogRoutes.ts';
import { referralRouter } from './src/server/routes/referralRoutes.ts';
import { uploadRouter } from './src/server/routes/uploadRoutes.ts';
import { getEffectiveGeminiRuntimeConfig } from './src/server/services/admin/platformCatalogService.ts';
import { getVendorRuntimeJs } from './src/server/services/preview/bundlerService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const multimodalJsonParser = express.json({ limit: '30mb' });
  app.use('/api/uploads', multimodalJsonParser, uploadRouter);
  app.use('/api/ai', multimodalJsonParser, aiRouter);
  app.use('/api/admin/auth', express.json({ limit: '2mb' }), adminAuthRouter);
  app.use('/api/admin', express.json({ limit: '10mb' }), adminRouter);

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    const aiCfg = await getEffectiveGeminiRuntimeConfig().catch(() => null);
    res.json({
      ok: true,
      service: 'SELVIX AI STUDIO',
      aiConfigured: Boolean(aiCfg?.apiKey || process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.use('/api/auth', publicAuthRouter);
  app.use('/api/public', publicCatalogRouter);
  app.use('/api/preview', previewRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/deployments', express.json({ limit: '12mb' }), deploymentRouter);
  app.use('/api/integrations', express.json({ limit: '6mb' }), integrationsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/referrals', referralRouter);
  app.use('/app', publicAppRouter);

  // Warm up preview runtime cache in background without blocking boot
  getVendorRuntimeJs().catch((err) => {
    console.warn('[Selvix Preview Warmup Warning]', err instanceof Error ? err.message : err);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const marker = 'const createWebSocketModuleRunnerTransport = (options) => {';
        const code = result.code.includes(marker)
          ? result.code.replace(
              marker,
              'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} }); const _disabledWebSocketTransport = (options) => {'
            )
          : result.code;
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SELVIX AI STUDIO listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SELVIX AI STUDIO server:', err);
  process.exit(1);
});
