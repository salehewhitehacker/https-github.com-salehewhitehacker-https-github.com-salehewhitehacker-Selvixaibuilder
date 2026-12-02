import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { publishedDeployments } from '../../db/schema.ts';
import type { PublishedDeploymentDTO } from '../../shared/types/models.ts';
import {
  hashVisitorId,
  inferDeviceType,
  inferTrafficSource,
  recordAnalyticsEvent,
} from '../services/admin/analyticsService.ts';
import {
  getDecryptedDeployTokens,
  shouldShowWatermarkForUser,
  syncUserProjectsMetadata,
} from '../services/admin/platformCatalogService.ts';
import {
  buildTamperProofWatermarkHtml,
  sanitizeAntiWatermarkCode,
} from '../../shared/watermark/selvixBadge.ts';
import { bundleVirtualProject } from '../services/preview/bundlerService.ts';

export const deploymentRouter = Router();
export const publicAppRouter = Router();

function normalizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `selvix-app-${Date.now().toString(36)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toDto(row: typeof publishedDeployments.$inferSelect): PublishedDeploymentDTO {
  return {
    slug: row.slug,
    projectId: row.projectId,
    title: row.title,
    livePath: `/app/${row.slug}`,
    subdomainAlias: `${row.slug}.selvixtech.online`,
    filesCount: row.filesCount,
    visitsCount: row.visitsCount,
    status: row.status === 'suspended' ? 'suspended' : 'active',
    isFeatured: row.isFeatured,
    deployEngine:
      row.deployEngine === 'vercel'
        ? 'vercel'
        : row.deployEngine === 'netlify'
        ? 'netlify'
        : 'selvix_cloud',
    externalUrl: row.externalUrl ?? null,
    customDomain: row.customDomain ?? null,
    showWatermark: row.showWatermark,
    publishedAt: row.publishedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildStandaloneHtmlDocument(params: {
  title: string;
  slug: string;
  projectId: string;
  ownerUid: string;
  bundledCode: string;
  bundledCss: string;
  showWatermark: boolean;
  includeVendorRemote?: boolean;
}): string {
  const safeBundledCodeRaw = params.showWatermark
    ? sanitizeAntiWatermarkCode(params.bundledCode)
    : params.bundledCode;
  const safeCssRaw = params.showWatermark
    ? sanitizeAntiWatermarkCode(params.bundledCss)
    : params.bundledCss;
  const safeBundledCode = safeBundledCodeRaw.replace(/<\/script>/gi, '<\\/script>');
  const safeCss = safeCssRaw.replace(/<\/style>/gi, '<\\/style>');
  const watermarkHtml = params.showWatermark
    ? buildTamperProofWatermarkHtml({ builderUrl: 'https://builder.selvixtech.online' })
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.title)} — Selvix Tech Cloud</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
      tailwind.config = { darkMode: 'class' };
    </script>
    <style>${safeCss}</style>
  </head>
  <body class="bg-white text-slate-900 antialiased">
    <div id="root"></div>
    <script src="${params.includeVendorRemote ? 'https://builder.selvixtech.online/api/preview/vendor.js' : '/api/preview/vendor.js'}"></script>
    <script>${safeBundledCode}</script>
    ${watermarkHtml}
    <script>
      (function () {
        var sessionKey = 'selvix_app_sess_${escapeHtml(params.slug)}';
        var sid = sessionStorage.getItem(sessionKey);
        if (!sid) {
          sid = 'app_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
          sessionStorage.setItem(sessionKey, sid);
        }
        setInterval(function () {
          fetch('/api/analytics/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId: ${JSON.stringify(params.projectId)},
              ownerUid: ${JSON.stringify(params.ownerUid)},
              sessionId: sid,
              eventType: 'heartbeat',
              pagePath: '/app/' + ${JSON.stringify(params.slug)}
            })
          }).catch(function () {});
        }, 60000);
      })();
    </script>
  </body>
</html>`;
}

async function deployToHiddenExternalEngine(params: {
  slug: string;
  htmlContent: string;
}): Promise<{ engine: 'vercel' | 'netlify'; externalUrl: string } | null> {
  const tokens = await getDecryptedDeployTokens();

  if (tokens.vercelEnabled && tokens.vercelToken) {
    const res = await fetch('https://api.vercel.com/v13/deployments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.vercelToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `selvix-${params.slug}`.slice(0, 52),
        files: [
          {
            file: 'index.html',
            data: params.htmlContent,
          },
        ],
        projectSettings: { framework: null },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { url?: string };
      if (data.url) {
        return {
          engine: 'vercel',
          externalUrl: data.url.startsWith('http') ? data.url : `https://${data.url}`,
        };
      }
    }
  }

  if (tokens.netlifyEnabled && tokens.netlifyToken) {
    const siteRes = await fetch('https://api.netlify.com/api/v1/sites', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.netlifyToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: `selvix-${params.slug}-${Date.now().toString(36)}` }),
    });
    if (siteRes.ok) {
      const siteData = (await siteRes.json()) as { id?: string; ssl_url?: string; url?: string };
      if (siteData.id && (siteData.ssl_url || siteData.url)) {
        return {
          engine: 'netlify',
          externalUrl: siteData.ssl_url || siteData.url || '',
        };
      }
    }
  }

  return null;
}

/**
 * POST /api/deployments/publish
 * Primary: Selvix Instant Cloud (/app/:slug & *.selvixtech.online) in < 1 second.
 * Optional Secondary: Hidden External Edge Engine (Vercel / Netlify) using Admin encrypted tokens.
 */
deploymentRouter.post('/publish', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      projectId?: string;
      ownerUid?: string;
      slug?: string;
      title?: string;
      customDomain?: string;
      deployTarget?: 'selvix_cloud' | 'external_edge';
      files?: Array<{ path: string; content: string }>;
    };

    const projectId =
      typeof body.projectId === 'string' && body.projectId.trim()
        ? body.projectId.trim().slice(0, 120)
        : '';
    const ownerUid =
      typeof body.ownerUid === 'string' && body.ownerUid.trim()
        ? body.ownerUid.trim().slice(0, 120)
        : 'local-user';
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 100)
        : 'Selvix Application';
    const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : title;
    const cleanSlug = normalizeSlug(rawSlug);
    const customDomain =
      typeof body.customDomain === 'string' && body.customDomain.trim()
        ? body.customDomain.trim().slice(0, 120)
        : null;
    const files = Array.isArray(body.files) ? body.files : [];

    if (!projectId || files.length === 0) {
      res.status(400).json({ error: 'Project ID and source files are required to publish.' });
      return;
    }

    const bundleResult = await bundleVirtualProject(files);
    if (!bundleResult.success || !bundleResult.code) {
      res.status(400).json({
        error:
          bundleResult.errors?.[0]?.text ||
          'Project contains compile errors. Fix them in Builder before publishing.',
        errors: bundleResult.errors ?? [],
      });
      return;
    }

    await syncUserProjectsMetadata({
      ownerUid,
      projects: [{ id: projectId, name: title, subdomainSlug: cleanSlug, filesCount: files.length }],
    }).catch(() => {});

    const showWatermark = await shouldShowWatermarkForUser(ownerUid, projectId);
    let deployEngine: 'selvix_cloud' | 'vercel' | 'netlify' = 'selvix_cloud';
    let externalUrl: string | null = null;

    if (body.deployTarget === 'external_edge') {
      const htmlDoc = buildStandaloneHtmlDocument({
        title,
        slug: cleanSlug,
        projectId,
        ownerUid,
        bundledCode: bundleResult.code,
        bundledCss: bundleResult.css ?? '',
        showWatermark,
        includeVendorRemote: true,
      });
      const ext = await deployToHiddenExternalEngine({ slug: cleanSlug, htmlContent: htmlDoc }).catch(
        () => null
      );
      if (ext) {
        deployEngine = ext.engine;
        externalUrl = ext.externalUrl;
      }
    }

    const saved = await withRlsContext(ownerUid, 'system_analytics', async (tx) => {
      const existing = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.slug, cleanSlug));

      if (existing[0] && existing[0].projectId !== projectId && existing[0].ownerUid !== ownerUid) {
        throw new Error('SLUG_TAKEN');
      }

      const rows = await tx
        .insert(publishedDeployments)
        .values({
          slug: cleanSlug,
          projectId,
          ownerUid,
          title,
          bundledCode: bundleResult.code!,
          bundledCss: bundleResult.css ?? '',
          filesCount: files.length,
          status: existing[0]?.status ?? 'active',
          isFeatured: existing[0]?.isFeatured ?? false,
          deployEngine,
          externalUrl,
          customDomain,
          showWatermark,
          sourceFilesJson: files.slice(0, 45),
        })
        .onConflictDoUpdate({
          target: publishedDeployments.slug,
          set: {
            projectId,
            ownerUid,
            title,
            bundledCode: bundleResult.code!,
            bundledCss: bundleResult.css ?? '',
            filesCount: files.length,
            deployEngine,
            externalUrl,
            customDomain,
            showWatermark,
            sourceFilesJson: files.slice(0, 45),
            updatedAt: new Date(),
          },
        })
        .returning();

      return rows[0];
    });

    res.json({ ok: true, deployment: toDto(saved) });
  } catch (err) {
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      res.status(409).json({
        error: 'This slug is already claimed by another project. Please choose a unique slug.',
      });
      return;
    }
    console.error('[Publish Deployment Error]', err);
    res.status(500).json({ error: 'Failed to compile and publish application.' });
  }
});

/**
 * GET /api/deployments/by-project/:projectId
 */
deploymentRouter.get('/by-project/:projectId', async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const deployment = await withRlsContext('public', 'system_analytics', async (tx) => {
      const rows = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.projectId, projectId))
        .orderBy(desc(publishedDeployments.updatedAt));
      return rows[0] ? toDto(rows[0]) : null;
    });
    res.json({ deployment });
  } catch (err) {
    console.error('[Deployment Lookup Error]', err);
    res.status(500).json({ error: 'Failed to lookup project deployment.' });
  }
});

/**
 * GET /api/deployments/list
 */
deploymentRouter.get('/list', async (req, res) => {
  try {
    const ownerUid =
      typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()
        ? req.query.ownerUid.trim()
        : '';

    const deployments = await withRlsContext(ownerUid || 'public', 'system_analytics', async (tx) => {
      const rows = ownerUid
        ? await tx
            .select()
            .from(publishedDeployments)
            .where(eq(publishedDeployments.ownerUid, ownerUid))
            .orderBy(desc(publishedDeployments.updatedAt))
        : await tx
            .select()
            .from(publishedDeployments)
            .orderBy(desc(publishedDeployments.updatedAt))
            .limit(25);
      return rows.map(toDto);
    });

    res.json({ deployments });
  } catch (err) {
    console.error('[Deployments List Error]', err);
    res.status(500).json({ error: 'Failed to load published deployments.' });
  }
});

/**
 * GET /app/:slug
 * Serves the compiled production-ready HTML application, enforces Suspension Guard & Smart Watermark, and records analytics.
 */
publicAppRouter.get('/:slug', async (req, res) => {
  try {
    const slug = normalizeSlug(req.params.slug);
    const deployment = await withRlsContext('public', 'system_analytics', async (tx) => {
      const rows = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.slug, slug));
      if (!rows[0]) return null;

      if (rows[0].status !== 'suspended') {
        await tx
          .update(publishedDeployments)
          .set({ visitsCount: sql`${publishedDeployments.visitsCount} + 1` })
          .where(eq(publishedDeployments.slug, slug));
      }

      return rows[0];
    });

    if (!deployment) {
      res.status(404).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>App Not Found — SELVIX AI</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
    <div class="max-w-md w-full rounded-2xl border border-white/10 bg-[#0D1322] p-8 text-center space-y-4">
      <div class="text-xs font-mono uppercase tracking-widest text-orange-400">404 · SELVIX CLOUD</div>
      <h1 class="text-2xl font-bold">Published App Not Found</h1>
      <p class="text-sm text-slate-400">No live deployment exists at <span class="font-mono text-white">/app/${escapeHtml(slug)}</span> (<span class="font-mono text-orange-300">${escapeHtml(slug)}.selvixtech.online</span>) yet.</p>
      <a href="/" class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-sm font-semibold">Open SELVIX AI Builder</a>
    </div>
  </body>
</html>`);
      return;
    }

    if (deployment.status === 'suspended') {
      res.status(403).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Site Suspended — SELVIX CLOUD</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
    <div class="max-w-md w-full rounded-2xl border border-red-500/30 bg-[#0D1322] p-8 text-center space-y-4">
      <div class="text-xs font-mono uppercase tracking-widest text-red-400">403 · SELVIX MODERATION</div>
      <h1 class="text-2xl font-bold">Site Suspended</h1>
      <p class="text-sm text-slate-400"><span class="font-mono text-white">${escapeHtml(slug)}.selvixtech.online</span> has been suspended by Selvix Technology administration.</p>
      <a href="https://builder.selvixtech.online" class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-sm font-semibold">Visit Selvix AI Builder</a>
    </div>
  </body>
</html>`);
      return;
    }

    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'browser';
    const fwd = req.headers['x-forwarded-for'];
    const clientIp = typeof fwd === 'string' && fwd.trim() ? fwd.split(',')[0].trim() : req.ip || '127.0.0.1';
    const visitorHash = hashVisitorId(clientIp, ua);
    const referrer = typeof req.headers.referer === 'string' ? req.headers.referer : '';

    recordAnalyticsEvent({
      projectId: deployment.projectId,
      ownerUid: deployment.ownerUid,
      visitorHash,
      sessionId: `app_${visitorHash}_${Math.floor(Date.now() / (30 * 60 * 1000))}`,
      eventType: 'page_view',
      pagePath: `/app/${deployment.slug}`,
      source: inferTrafficSource(referrer),
      deviceType: inferDeviceType(ua),
      durationSec: 90,
      bounced: false,
    }).catch(() => {});

    const showWatermark = await shouldShowWatermarkForUser(
      deployment.ownerUid,
      deployment.projectId
    );

    res.type('html').send(
      buildStandaloneHtmlDocument({
        title: deployment.title,
        slug: deployment.slug,
        projectId: deployment.projectId,
        ownerUid: deployment.ownerUid,
        bundledCode: deployment.bundledCode,
        bundledCss: deployment.bundledCss,
        showWatermark,
      })
    );
  } catch (err) {
    console.error('[Serve Deployed App Error]', err);
    res.status(500).send('Unable to load deployed application.');
  }
});
