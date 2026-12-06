import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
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
