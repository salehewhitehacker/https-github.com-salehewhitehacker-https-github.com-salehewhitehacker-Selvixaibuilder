import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiApp } from './src/server/createApiApp.ts';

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
  const app = createApiApp();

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
