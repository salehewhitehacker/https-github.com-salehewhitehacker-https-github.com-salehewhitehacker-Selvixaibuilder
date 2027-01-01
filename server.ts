import 'dotenv/config';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { checkDatabaseHealth, logDatabaseUnavailableOnce } from './src/db/index.ts';
import { isFirebaseAdminConfigured } from './src/lib/firebase-admin.ts';
import { adminAuthRouter, publicAuthRouter } from './src/server/routes/adminAuthRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { enterpriseAdminRouter } from './src/server/routes/enterpriseAdminRoutes.ts';
import { supportRouter } from './src/server/routes/supportRoutes.ts';
import { aiRouter } from './src/server/routes/aiRoutes.ts';
import { analyticsRouter } from './src/server/routes/analyticsRoutes.ts';
import {
  createHostnameRoutingMiddleware,
  deploymentRouter,
  publicAppRouter,
} from './src/server/routes/deploymentRoutes.ts';
import { integrationsRouter } from './src/server/routes/integrationsRoutes.ts';
import { intelligenceRouter } from './src/server/routes/intelligenceRoutes.ts';
import { mediaRouter } from './src/server/routes/mediaRoutes.ts';
import { notificationsRouter } from './src/server/routes/notificationRoutes.ts';
import { palmPesaCallbackHandler, paymentRouter } from './src/server/routes/paymentRoutes.ts';
import { previewRouter } from './src/server/routes/previewRoutes.ts';
import { projectSharingRouter } from './src/server/routes/projectSharingRoutes.ts';
import { publicCatalogRouter } from './src/server/routes/publicCatalogRoutes.ts';
import { referralRouter } from './src/server/routes/referralRoutes.ts';
import { runtimeRouter } from './src/server/routes/runtimeRoutes.ts';
import { uploadRouter } from './src/server/routes/uploadRoutes.ts';
import { whatsappAuthRouter } from './src/server/routes/whatsappAuthRoutes.ts';
import { nextsmsRouter } from './src/server/routes/nextsmsRoutes.ts';
import { getEffectiveGeminiRuntimeConfig } from './src/server/services/admin/platformCatalogService.ts';

const isRunningCjsBundle =
  typeof __filename !== 'undefined' && __filename.endsWith('.cjs');
const isProd = process.env.NODE_ENV === 'production' || isRunningCjsBundle;

function resolveDistDir(): string {
  const fromDir =
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, 'dist') : '';
  const fromCwd = path.resolve(process.cwd(), 'dist');
  if (fromDir && fs.existsSync(path.join(fromDir, 'index.html'))) return fromDir;
  if (fs.existsSync(path.join(fromCwd, 'index.html'))) return fromCwd;
  return fromDir || fromCwd;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', isProd ? ['loopback', 'linklocal', 'uniquelocal'] : false);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    next();
  });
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

  // Route wildcard *.selvixtech.online & custom domains directly before studio routes
  // (studio host builder.selvixtech.online, localhost, and *.run.app pass straight through)
  app.use(createHostnameRoutingMiddleware());

  // Enforce strict anti-clickjacking headers on production studio routes only
  // (preserves AI Studio dev preview iframe and leaves /app/* sandbox CSP untouched)
  if (isProd) {
    app.use((req, res, next) => {
      if (!req.path.startsWith('/app')) {
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
      }
      next();
    });
  }

  // Global CSRF origin guard for cookie-authenticated state-changing API requests.
  // Bearer-token requests and signed provider webhooks pass through unaffected.
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    const p = req.path || '';
    if (
      p === '/payments/palmpesa/callback' ||
      p.startsWith('/webhooks/nextsms')
    ) {
      next();
      return;
    }
    const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    const hasSessionCookie = Boolean(req.headers.cookie?.includes('svx_pub_sess='));
    if (hasBearer || !hasSessionCookie) {
      next();
      return;
    }

    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';

    const candidateUrl = originHeader || refererHeader;
    if (candidateUrl && expectedHost) {
      try {
        const parsedHost = new URL(candidateUrl).host.toLowerCase();
        if (parsedHost === expectedHost) {
          next();
          return;
        }
        res.status(403).json({ error: 'Forbidden: Cross-origin cookie request rejected.' });
        return;
      } catch {
        res.status(403).json({ error: 'Forbidden: Invalid Origin header.' });
        return;
      }
    }

    // Missing both Origin and Referer on cookie-authenticated mutation: require explicit non-simple header
    if (req.headers['x-requested-with'] === 'XMLHttpRequest' || req.headers['x-selvix-csrf'] === '1') {
      next();
      return;
    }
    res.status(403).json({ error: 'Forbidden: Missing Origin verification for cookie-authenticated mutation.' });
  });

  const multimodalJsonParser = express.json({ limit: '30mb' });
  app.use('/api/uploads', multimodalJsonParser, uploadRouter);
  app.use('/api/ai', multimodalJsonParser, aiRouter);
  app.use('/api/admin/auth', express.json({ limit: '2mb' }), adminAuthRouter);
  app.use('/api/admin/enterprise', express.json({ limit: '2mb' }), enterpriseAdminRouter);
  app.use('/api/admin', express.json({ limit: '10mb' }), adminRouter);

  // Raw-body HMAC verification route for PalmPesa webhooks MUST run before express.json()
  app.post(
    '/api/payments/palmpesa/callback',
    express.raw({ type: 'application/json', limit: '1mb' }),
    palmPesaCallbackHandler
  );

  const defaultJsonParser = express.json({ limit: '2mb' });
  app.use((req, res, next) => {
    const p = req.path || '';
    if (
      p.startsWith('/api/auth/whatsapp') ||
      p.startsWith('/api/webhooks/nextsms') ||
      p.startsWith('/api/auth') ||
      p.startsWith('/api/runtime') ||
      p.startsWith('/api/deployments') ||
      p.startsWith('/api/integrations') ||
      p.startsWith('/api/intelligence') ||
      p.startsWith('/api/projects')
    ) {
      return next();
    }
    return defaultJsonParser(req, res, next);
  });

  app.get('/api/health', async (_req, res) => {
    const dbHealth = await checkDatabaseHealth();
    const aiCfg = dbHealth.connected
      ? await getEffectiveGeminiRuntimeConfig().catch(() => null)
      : null;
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
    if (dbHealth.error) {
      logDatabaseUnavailableOnce('SELVIX Health', new Error(dbHealth.error));
    }
    res.status(200).json({
      ok: true,
      status: dbHealth.connected ? 'healthy' : 'degraded',
      service: 'SELVIX AI BUILDER',
      databaseConfigured: dbHealth.configured,
      databaseConnected: dbHealth.connected,
      aiConfigured,
      firebaseConfigured,
    });
  });

  app.use('/api/auth/whatsapp', express.json({ limit: '1mb' }), whatsappAuthRouter);
  app.use(
    '/api/webhooks/nextsms',
    express.raw({ type: ['application/json', 'application/*+json'], limit: '64kb' }),
    nextsmsRouter
  );
  app.use('/api/auth', express.json({ limit: '16mb' }), publicAuthRouter);
  app.use('/api/public', publicCatalogRouter);
  app.use('/api/preview', previewRouter);
  app.use('/api/runtime', express.json({ limit: '10mb' }), runtimeRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/deployments', express.json({ limit: '12mb' }), deploymentRouter);
  app.use('/api/integrations', express.json({ limit: '6mb' }), integrationsRouter);
  app.use('/api/intelligence', express.json({ limit: '12mb' }), intelligenceRouter);
  app.use('/api/projects', express.json({ limit: '12mb' }), projectSharingRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/notifications', express.json({ limit: '1mb' }), notificationsRouter);
  app.use('/api/support', express.json({ limit: '1mb' }), supportRouter);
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

  // Vendor preview runtime builds lazily on first /api/preview/* request to keep server startup light.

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
    const distDir = resolveDistDir();
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      const baseIndexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
      const resolveRequestOrigin = (req: Request): string => {
        const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
          .split(',')[0]
          .trim();
        const proto = forwardedProto || req.protocol || 'https';
        const forwardedHost = String(req.headers['x-forwarded-host'] || '')
          .split(',')[0]
          .trim();
        const host = forwardedHost || req.get('host') || '';
        if (host && !host.startsWith('127.0.0.1') && !host.startsWith('0.0.0.0')) {
          return `${proto}://${host}`;
        }
        return (process.env.APP_URL || 'https://builder.selvixtech.online').replace(/\/+$/, '');
      };

      app.use(
        express.static(distDir, {
          index: false,
          etag: true,
          lastModified: true,
          maxAge: '7d',
          setHeaders(res, filePath) {
            const normalized = filePath.replace(/\\/g, '/');
            if (normalized.endsWith('/index.html') || normalized.endsWith('/sw.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (normalized.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (normalized.includes('/assets/') && !normalized.includes('/src/assets/')) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (/\.(jpg|jpeg|png|webp|svg|woff2|ico)$/i.test(normalized)) {
              res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        const origin = resolveRequestOrigin(req);
        const html = baseIndexHtml.replaceAll('https://builder.selvixtech.online', origin);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.send(html);
      });
    } else {
      console.error(
        `[SELVIX] Missing frontend build at "${indexHtmlPath}". Run "npm run build" before starting production server.`
      );
      app.get('*', (_req, res) => {
        res
          .status(503)
          .type('text/plain')
          .send('Frontend build not found at dist/index.html. Run "npm run build" first.');
      });
    }
  }

  const rawPort = process.env.PORT?.trim();
  const isNumericPort = Boolean(rawPort && /^\d+$/.test(rawPort));
  const targetPort = isNumericPort ? Number(rawPort) : 3000;
  const passengerRuntime = (
    globalThis as { PhusionPassenger?: { configure?: (opts: { autoInstall: boolean }) => void } }
  ).PhusionPassenger;
  const isPassenger = typeof passengerRuntime !== 'undefined';

  if (isPassenger && typeof passengerRuntime?.configure === 'function') {
    passengerRuntime.configure({ autoInstall: false });
  }

  const onListening = () => {
    const targetLabel = isPassenger
      ? 'passenger'
      : rawPort && !isNumericPort
      ? rawPort
      : `http://0.0.0.0:${targetPort}`;
    console.log(
      `SELVIX AI BUILDER listening on ${targetLabel} (${isProd ? 'production' : 'development'})`
    );
  };

  const httpServer = isPassenger
    ? app.listen('passenger' as unknown as number, onListening)
    : rawPort && !isNumericPort
    ? app.listen(rawPort, onListening)
    : app.listen(targetPort, '0.0.0.0', onListening);

  httpServer.on('error', (err) => {
    console.error('Failed to bind SELVIX AI BUILDER HTTP server:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SELVIX AI BUILDER server:', err);
  process.exit(1);
});
