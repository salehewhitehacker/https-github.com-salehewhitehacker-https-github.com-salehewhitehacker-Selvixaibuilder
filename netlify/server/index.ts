// Netlify Server entry: runs the SELVIX Express API (/api/*, /app/*) on Netlify.
// Static frontend files (dist/) are served by Netlify's CDN; this server only
// receives requests that don't match a static file.
import { getContext } from '@netlify/server';
import { createApiApp } from '../../src/server/createApiApp.ts';

const app = createApiApp();

// SPA fallback: client-side routes (e.g. /dashboard, /auth, the admin path) get index.html.
let cachedIndexHtml: string | null = null;
app.get('*', async (req, res) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/app')) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  try {
    if (!cachedIndexHtml) {
      const origin = getContext().url.origin;
      const htmlRes = await fetch(new URL('/', origin), {
        headers: { accept: 'text/html' },
      });
      if (!htmlRes.ok) throw new Error(`index.html fetch failed (${htmlRes.status})`);
      cachedIndexHtml = await htmlRes.text();
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('html').send(cachedIndexHtml);
  } catch (err) {
    console.error('[SPA fallback]', err);
    res.status(502).type('text/plain').send('Frontend temporarily unavailable. Please refresh.');
  }
});

app.listen(Number(process.env.PORT) || 3000);
