import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { checkDatabaseHealth } from './src/db/index.ts';
import { isFirebaseAdminConfigured } from './src/lib/firebase-admin.ts';
import { adminAuthRouter, publicAuthRouter } from './src/server/routes/adminAuthRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { aiRouter } from './src/server/routes/aiRoutes.ts';
import { analyticsRouter } from './src/server/routes/analyticsRoutes.ts';
import { deploymentRouter, publicAppRouter } from './src/server/routes/deploymentRoutes.ts';
import { integrationsRouter } from './src/server/routes/integrationsRoutes.ts';
import { mediaRouter } from './src/server/routes/mediaRoutes.ts';
import { paymentRouter } from './src/server/routes/paymentRoutes.ts';
import { previewRouter } from './src/server/routes/previewRoutes.ts';
import { projectSharingRouter } from './src/server/routes/projectSharingRoutes.ts';
import { publicCatalogRouter } from './src/server/routes/publicCatalogRoutes.ts';
import { referralRouter } from './src/server/routes/referralRoutes.ts';
import { uploadRouter } from './src/server/routes/uploadRoutes.ts';
import { getEffectiveGeminiRuntimeConfig } from './src/server/services/admin/platformCatalogService.ts';
import { getVendorRuntimeJs } from './src/server/services/preview/bundlerService.ts';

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

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /(^text\/(?!event-stream)|application\/(javascript|x-javascript|json|xml|wasm)|\+json|image\/svg\+xml)/i;

function createCompressionMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'HEAD' || req.headers.range) {
      next();
      return;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
    const encoding: 'br' | 'gzip' | null = acceptEncoding.includes('br')
      ? 'br'
      : acceptEncoding.includes('gzip')
      ? 'gzip'
      : null;

    if (!encoding) {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origWriteHead = res.writeHead.bind(res);

    let decided = false;
    let compressor: zlib.BrotliCompress | zlib.Gzip | null = null;
    const pendingEndCallbacks: Array<() => void> = [];

    const decide = (isEmptyBody = false): boolean => {
      if (decided) return compressor !== null;
      decided = true;

      const cacheControl = String(res.getHeader('cache-control') || '');
      const contentType = String(res.getHeader('content-type') || '');

      if (
        isEmptyBody ||
        res.statusCode === 204 ||
        res.statusCode === 304 ||
        res.getHeader('content-encoding') ||
        cacheControl.includes('no-transform') ||
        !COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)
      ) {
        return false;
      }

      res.removeHeader('content-length');
      res.setHeader('Content-Encoding', encoding);
      res.vary('Accept-Encoding');

      compressor =
        encoding === 'br'
          ? zlib.createBrotliCompress({
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.createGzip({ level: 6 });

      compressor.on('data', (chunk: Buffer) => {
        origWrite(chunk);
      });
      compressor.on('end', () => {
        origEnd(() => {
          while (pendingEndCallbacks.length > 0) {
            const fn = pendingEndCallbacks.shift();
            fn?.();
          }
        });
      });
      compressor.on('error', () => {
        origEnd();
      });

      return true;
    };

    res.writeHead = ((
      statusCode: number,
      reasonOrHeaders?: string | Record<string, unknown>,
      maybeHeaders?: Record<string, unknown>
    ) => {
      res.statusCode = statusCode;
      const headersObj =
        typeof reasonOrHeaders === 'object' && reasonOrHeaders !== null
          ? reasonOrHeaders
          : maybeHeaders;
      if (headersObj) {
        for (const [k, v] of Object.entries(headersObj)) {
          if (v !== undefined) res.setHeader(k, v as string | number | readonly string[]);
        }
      }
      decide(false);
      if (typeof reasonOrHeaders === 'string') {
        return origWriteHead(statusCode, reasonOrHeaders);
      }
      return origWriteHead(statusCode);
    }) as typeof res.writeHead;

    res.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error?: Error | null) => void),
      cb?: (error?: Error | null) => void
    ) => {
      if (!decide(false) || !compressor) {
        return origWrite(
          chunk as Uint8Array | string,
          encodingOrCb as BufferEncoding,
          cb as (error?: Error | null) => void
        );
      }
      if (typeof encodingOrCb === 'function') {
        return compressor.write(chunk as Uint8Array | string, encodingOrCb);
      }
      return compressor.write(
        chunk as Uint8Array | string,
        encodingOrCb ?? 'utf8',
        cb
      );
    }) as typeof res.write;

    res.end = ((
      chunk?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      const callback =
        typeof chunk === 'function'
          ? (chunk as () => void)
          : typeof encodingOrCb === 'function'
          ? encodingOrCb
          : cb;
      const hasChunk = typeof chunk !== 'function' && chunk !== undefined && chunk !== null;

      if (!decide(!hasChunk && !decided) || !compressor) {
        return origEnd(
          chunk as Uint8Array | string,
          encodingOrCb as BufferEncoding,
          cb
        );
      }

      if (callback) {
        pendingEndCallbacks.push(callback);
      }

      if (hasChunk) {
        const enc = typeof encodingOrCb === 'string' ? encodingOrCb : 'utf8';
        compressor.end(chunk as Uint8Array | string, enc);
      } else {
        compressor.end();
      }
      return res;
    }) as typeof res.end;

    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(createCompressionMiddleware());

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
    const distDir = resolveDistDir();
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      app.use(
        express.static(distDir, {
          etag: true,
          lastModified: true,
          maxAge: '7d',
          setHeaders(res, filePath) {
            const normalized = filePath.replace(/\\/g, '/');
            if (normalized.endsWith('/index.html')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (normalized.includes('/assets/') && !normalized.includes('/src/assets/')) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (/\.(jpg|jpeg|png|webp|svg|woff2|ico)$/i.test(normalized)) {
              res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtmlPath);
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

  const onListening = () => {
    const targetLabel =
      rawPort && !isNumericPort ? rawPort : `http://0.0.0.0:${targetPort}`;
    console.log(
      `SELVIX AI STUDIO listening on ${targetLabel} (${isProd ? 'production' : 'development'})`
    );
  };

  const httpServer =
    rawPort && !isNumericPort
      ? app.listen(rawPort, onListening)
      : app.listen(targetPort, '0.0.0.0', onListening);

  httpServer.on('error', (err) => {
    console.error('Failed to bind SELVIX AI STUDIO HTTP server:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SELVIX AI STUDIO server:', err);
  process.exit(1);
});
