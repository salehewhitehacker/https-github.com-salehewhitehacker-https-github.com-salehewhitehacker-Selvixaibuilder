import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { deploymentRuns, publishedDeployments, users } from '../../db/schema.ts';
import type { DeploymentEnvironment, DeploymentFramework } from '../../shared/types/models.ts';
import {
  hashVisitorId,
  inferDeviceType,
  inferTrafficSource,
  recordAnalyticsEvent,
} from '../services/admin/analyticsService.ts';
import { shouldShowWatermarkForUser } from '../services/admin/platformCatalogService.ts';
import {
  buildProductionHtmlShell,
  deleteProjectDeployment,
  executeSelvixDeployment,
  getProjectDeploymentDashboardData,
  rollbackDeploymentRun,
  toPublishedDto,
  updateProjectBuildConfig,
} from '../services/deployment/selvixDeployEngine.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';
import {
  generateDockerSandboxSpec,
  generateNginxServerBlock,
  getDeploymentInfrastructureStatus,
  normalizeDeploySlug,
} from '../services/deployment/vpsInfrastructure.ts';
import { sendDeploymentLiveEmail } from '../services/emailService.ts';

async function notifyOwnerDeploymentLive(params: {
  ownerUid: string;
  projectName: string;
  liveUrl: string;
  environment?: DeploymentEnvironment;
}) {
  if (!params.ownerUid || params.ownerUid === 'local-user' || !params.liveUrl) return;
  try {
    const owner = await withRlsContext(params.ownerUid, 'system_auth', async (tx) => {
      const rows = await tx.select().from(users).where(eq(users.uid, params.ownerUid));
      return rows[0] ?? null;
    });
    if (owner?.email && owner.email.includes('@') && !owner.email.startsWith('guest@')) {
      void sendDeploymentLiveEmail({
        toEmail: owner.email,
        fullName: owner.fullName,
        projectName: params.projectName,
        liveUrl: params.liveUrl,
        environment: params.environment,
      }).catch(() => {});
    }
  } catch {
    // non-fatal notification failure
  }
}

export const deploymentRouter = Router();
export const publicAppRouter = Router();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * GET /api/deployments/infrastructure
 * Returns current Selvix Hosting status (local development mode vs connected Linux VPS + Docker + Nginx + Cloudflare).
 */
deploymentRouter.get('/infrastructure', async (_req, res) => {
  try {
    const status = await getDeploymentInfrastructureStatus();
    res.json({ infrastructure: status });
  } catch (err) {
    console.error('[Deployment Infrastructure Error]', err);
    res.status(500).json({ error: 'Failed to inspect Selvix hosting infrastructure status.' });
  }
});

/**
 * GET /api/deployments/workspace/:projectId
 * Returns build configuration, latest deployment, full run history with build logs, and VPS infra status.
 */
deploymentRouter.get('/workspace/:projectId', async (req, res) => {
  try {
    const projectId = req.params.projectId.trim().slice(0, 120);
    const ownerUid =
      typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()
        ? req.query.ownerUid.trim().slice(0, 120)
        : 'local-user';
    const fallbackName =
      typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 120) : undefined;
    const fallbackSlug =
      typeof req.query.slug === 'string' ? req.query.slug.trim().slice(0, 100) : undefined;

    const data = await getProjectDeploymentDashboardData({
      projectId,
      ownerUid,
      fallbackName,
      fallbackSlug,
    });

    const dockerSpec = generateDockerSandboxSpec({
      slug: data.config.slug,
      cpuCores: data.config.cpuLimit,
      memoryMb: data.config.memoryLimitMb,
      timeoutSec: data.config.timeoutSec,
      buildCommand: data.config.buildCommand,
    });
    const nginxConfig = generateNginxServerBlock({
      slug: data.config.slug,
      baseDomain: data.infrastructure.hostingBaseDomain,
      customDomain: data.config.customDomain,
    });

    res.json({
      ...data,
      blueprints: {
        dockerfile: dockerSpec.dockerfile,
        dockerRunCommand: dockerSpec.dockerRunCommand,
        nginxConfig,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized access to project deployment workspace.' });
      return;
    }
    console.error('[Deployment Workspace Get Error]', err);
    res.status(500).json({ error: 'Failed to load deployment workspace.' });
  }
});

/**
 * POST /api/deployments/workspace/:projectId/inspect
 * Inspects current project files (framework detection & structure validation) without mutating or executing code.
 */
deploymentRouter.post('/workspace/:projectId/inspect', async (req, res) => {
  try {
    const projectId = req.params.projectId.trim().slice(0, 120);
    const body = (req.body ?? {}) as {
      ownerUid?: string;
      name?: string;
      slug?: string;
      files?: Array<{ path: string; content: string }>;
    };
    const ownerUid =
      typeof body.ownerUid === 'string' && body.ownerUid.trim()
        ? body.ownerUid.trim().slice(0, 120)
        : 'local-user';

    const data = await getProjectDeploymentDashboardData({
      projectId,
      ownerUid,
      fallbackName: body.name,
      fallbackSlug: body.slug,
      files: Array.isArray(body.files) ? body.files : [],
    });

    const dockerSpec = generateDockerSandboxSpec({
      slug: data.config.slug,
      cpuCores: data.config.cpuLimit,
      memoryMb: data.config.memoryLimitMb,
      timeoutSec: data.config.timeoutSec,
      buildCommand: data.config.buildCommand,
    });
    const nginxConfig = generateNginxServerBlock({
      slug: data.config.slug,
      baseDomain: data.infrastructure.hostingBaseDomain,
      customDomain: data.config.customDomain,
    });

    res.json({
      ...data,
      blueprints: {
        dockerfile: dockerSpec.dockerfile,
        dockerRunCommand: dockerSpec.dockerRunCommand,
        nginxConfig,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized access to project deployment workspace.' });
      return;
    }
    console.error('[Deployment Inspect Error]', err);
    res.status(500).json({ error: 'Failed to validate project files.' });
  }
});

/**
 * PATCH /api/deployments/config/:projectId
 * Updates project build configuration & domain settings.
 */
deploymentRouter.patch('/config/:projectId', async (req, res) => {
  try {
    const projectId = req.params.projectId.trim().slice(0, 120);
    const body = (req.body ?? {}) as {
      ownerUid?: string;
      slug?: string;
      framework?: DeploymentFramework;
      buildCommand?: string;
      installCommand?: string;
      outputDirectory?: string;
      rootDirectory?: string;
      nodeVersion?: string;
      customDomain?: string | null;
      autoSslEnabled?: boolean;
      environmentMode?: DeploymentEnvironment;
      envVarKeys?: Array<{ key: string; isSecret: boolean }>;
    };

    const ownerUid =
      typeof body.ownerUid === 'string' && body.ownerUid.trim()
        ? body.ownerUid.trim().slice(0, 120)
        : '';
    if (!projectId || !ownerUid) {
      res.status(400).json({ error: 'Project ID and owner UID are required.' });
      return;
    }

    const config = await updateProjectBuildConfig({
      projectId,
      ownerUid,
      patch: {
        slug: body.slug,
        framework: body.framework,
        buildCommand: body.buildCommand,
        installCommand: body.installCommand,
        outputDirectory: body.outputDirectory,
        rootDirectory: body.rootDirectory,
        nodeVersion: body.nodeVersion,
        customDomain: body.customDomain,
        autoSslEnabled: body.autoSslEnabled,
        environmentMode: body.environmentMode,
        envVarKeys: body.envVarKeys,
      },
    });

    res.json({ ok: true, config });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized to edit deployment configuration.' });
      return;
    }
    console.error('[Deployment Config Update Error]', err);
    res.status(500).json({ error: 'Failed to save deployment settings.' });
  }
});

/**
 * POST /api/deployments/publish
 * Native 8-step Selvix deployment workflow (zero Vercel / Netlify integrations).
 */
deploymentRouter.post('/publish', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      projectId?: string;
      ownerUid?: string;
      slug?: string;
      title?: string;
      customDomain?: string | null;
      environment?: DeploymentEnvironment;
      triggerType?: 'manual' | 'redeploy';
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

    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required to deploy.' });
      return;
    }

    const result = await executeSelvixDeployment({
      projectId,
      ownerUid,
      title,
      slug: body.slug,
      customDomain: body.customDomain,
      environment: body.environment,
      triggerType: body.triggerType || 'manual',
      files: body.files,
    });

    if (result.ok && result.deployment) {
      const domainCfg = await getEffectiveDomainConfig().catch(() => null);
      const dep = result.deployment;
      const resolvedLiveUrl =
        dep.externalUrl ||
        (dep.customDomain ? `https://${dep.customDomain}` : null) ||
        (domainCfg?.publishDomain ? `https://${dep.slug}.${domainCfg.publishDomain}` : dep.livePath);
      void notifyOwnerDeploymentLive({
        ownerUid,
        projectName: title,
        liveUrl: resolvedLiveUrl,
        environment: body.environment,
      });
    }

    res.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      const cfg = await getEffectiveDomainConfig().catch(() => null);
      const dom = cfg?.publishDomain || 'your domain';
      res.status(409).json({
        error: `This *.${dom} slug is already claimed by another project. Please choose a unique slug.`,
      });
      return;
    }
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized to deploy this project.' });
      return;
    }
    console.error('[Selvix Deploy Error]', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to run Selvix deployment pipeline.',
    });
  }
});

/**
 * POST /api/deployments/redeploy
 * Triggers a clean rebuild & redeploy using the latest files or stored project snapshot.
 */
deploymentRouter.post('/redeploy', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      projectId?: string;
      ownerUid?: string;
      slug?: string;
      title?: string;
      environment?: DeploymentEnvironment;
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

    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required to redeploy.' });
      return;
    }

    const result = await executeSelvixDeployment({
      projectId,
      ownerUid,
      title: body.title?.trim() || 'Selvix Application',
      slug: body.slug,
      environment: body.environment,
      triggerType: 'redeploy',
      files: body.files,
    });

    if (result.ok && result.deployment) {
      const domainCfg = await getEffectiveDomainConfig().catch(() => null);
      const dep = result.deployment;
      const resolvedLiveUrl =
        dep.externalUrl ||
        (dep.customDomain ? `https://${dep.customDomain}` : null) ||
        (domainCfg?.publishDomain ? `https://${dep.slug}.${domainCfg.publishDomain}` : dep.livePath);
      void notifyOwnerDeploymentLive({
        ownerUid,
        projectName: body.title?.trim() || dep.title || 'Selvix Application',
        liveUrl: resolvedLiveUrl,
        environment: body.environment,
      });
    }

    res.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized to redeploy this project.' });
      return;
    }
    console.error('[Selvix Redeploy Error]', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to redeploy application.',
    });
  }
});

/**
 * POST /api/deployments/rollback
 * Rolls back the live deployment to a previous verified deployment run.
 */
deploymentRouter.post('/rollback', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      projectId?: string;
      ownerUid?: string;
      runId?: string;
    };
    const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    const ownerUid = typeof body.ownerUid === 'string' ? body.ownerUid.trim() : '';
    const runId = typeof body.runId === 'string' ? body.runId.trim() : '';

    if (!projectId || !ownerUid || !runId) {
      res.status(400).json({ error: 'Project ID, owner UID, and target run ID are required.' });
      return;
    }

    const result = await rollbackDeploymentRun({
      projectId,
      ownerUid,
      targetRunId: runId,
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Target deployment run not found.' });
      return;
    }
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized to roll back this deployment.' });
      return;
    }
    console.error('[Selvix Rollback Error]', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to roll back deployment.',
    });
  }
});

/**
 * DELETE /api/deployments/:projectId
 * Deletes either a single run (?runId=...) or the live deployment for the project.
 */
deploymentRouter.delete('/:projectId', async (req, res) => {
  try {
    const projectId = req.params.projectId.trim().slice(0, 120);
    const ownerUid =
      (typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()) ||
      (typeof req.body?.ownerUid === 'string' && req.body.ownerUid.trim()) ||
      '';
    const runId =
      typeof req.query.runId === 'string' && req.query.runId.trim()
        ? req.query.runId.trim()
        : undefined;

    if (!projectId || !ownerUid) {
      res.status(400).json({ error: 'Project ID and owner UID are required to delete deployment.' });
      return;
    }

    const outcome = await deleteProjectDeployment({
      projectId,
      ownerUid,
      runId,
    });

    res.json({ ok: true, ...outcome });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Deployment not found.' });
      return;
    }
    if (err instanceof Error && err.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Unauthorized to delete this deployment.' });
      return;
    }
    console.error('[Selvix Delete Deployment Error]', err);
    res.status(500).json({ error: 'Failed to delete deployment.' });
  }
});

/**
 * GET /api/deployments/by-project/:projectId
 */
deploymentRouter.get('/by-project/:projectId', async (req, res) => {
  try {
    const projectId = req.params.projectId;
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;

    const deployment = await withRlsContext('public', 'system_analytics', async (tx) => {
      const rows = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.projectId, projectId))
        .orderBy(desc(publishedDeployments.updatedAt));
      return rows[0] ? toPublishedDto(rows[0], baseDomain) : null;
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
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;

    const deployments = await withRlsContext(
      ownerUid || 'public',
      'system_analytics',
      async (tx) => {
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
        return rows.map((row) => toPublishedDto(row, baseDomain));
      }
    );

    res.json({ deployments });
  } catch (err) {
    console.error('[Deployments List Error]', err);
    res.status(500).json({ error: 'Failed to load published deployments.' });
  }
});

/**
 * GET /app/:slug
 * Serves the local development compiled build (/app/:slug or ?run=<id>), enforces Moderation Guard & Smart Watermark.
 */
publicAppRouter.get('/:slug', async (req, res) => {
  try {
    const slug = normalizeDeploySlug(req.params.slug);
    const runIdParam =
      typeof req.query.run === 'string' && req.query.run.trim() ? req.query.run.trim() : null;
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;

    const { deployment, runOverride } = await withRlsContext(
      'public',
      'system_analytics',
      async (tx) => {
        const rows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.slug, slug));
        if (!rows[0]) return { deployment: null, runOverride: null };

        if (rows[0].status !== 'suspended') {
          await tx
            .update(publishedDeployments)
            .set({ visitsCount: sql`${publishedDeployments.visitsCount} + 1` })
            .where(eq(publishedDeployments.slug, slug));
        }

        let matchedRun = null;
        if (runIdParam) {
          const runRows = await tx
            .select()
            .from(deploymentRuns)
            .where(and(eq(deploymentRuns.id, runIdParam), eq(deploymentRuns.slug, slug)));
          matchedRun = runRows[0] ?? null;
        }

        return { deployment: rows[0], runOverride: matchedRun };
      }
    );

    if (!deployment) {
      res.status(404).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Deployment Not Found — Selvix Hosting</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
    <div class="max-w-md w-full rounded-2xl border border-white/10 bg-[#0D1322] p-8 text-center space-y-4">
      <div class="text-xs font-mono uppercase tracking-widest text-orange-400">404 · SELVIX HOSTING</div>
      <h1 class="text-2xl font-bold">Deployment Not Found</h1>
      <p class="text-sm text-slate-400">No deployment exists at <span class="font-mono text-white">/app/${escapeHtml(slug)}</span> (future domain: <span class="font-mono text-orange-300">${escapeHtml(slug)}.${escapeHtml(baseDomain)}</span>).</p>
      <a href="/" class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-sm font-semibold">Open Selvix AI Builder</a>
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
    <title>Site Suspended — Selvix Hosting</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
    <div class="max-w-md w-full rounded-2xl border border-red-500/30 bg-[#0D1322] p-8 text-center space-y-4">
      <div class="text-xs font-mono uppercase tracking-widest text-red-400">403 · SELVIX MODERATION</div>
      <h1 class="text-2xl font-bold">Site Suspended</h1>
      <p class="text-sm text-slate-400"><span class="font-mono text-white">${escapeHtml(slug)}.${escapeHtml(baseDomain)}</span> has been suspended by Selvix administration.</p>
      <a href="/" class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-sm font-semibold">Visit Selvix AI Builder</a>
    </div>
  </body>
</html>`);
      return;
    }

    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'browser';
    const fwd = req.headers['x-forwarded-for'];
    const clientIp =
      typeof fwd === 'string' && fwd.trim() ? fwd.split(',')[0].trim() : req.ip || '127.0.0.1';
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

    const activeFramework = runOverride?.framework ?? deployment.framework ?? 'react-vite';
    const rawHtmlFile =
      activeFramework === 'html-css-js' && Array.isArray(deployment.sourceFilesJson)
        ? deployment.sourceFilesJson.find((f) => f.path.toLowerCase() === 'index.html')?.content
        : undefined;

    res.type('html').send(
      buildProductionHtmlShell({
        title: deployment.title,
        slug: deployment.slug,
        projectId: deployment.projectId,
        ownerUid: deployment.ownerUid,
        bundledCode: runOverride?.bundledCode ?? deployment.bundledCode,
        bundledCss: runOverride?.bundledCss ?? deployment.bundledCss,
        showWatermark,
        framework: activeFramework,
        studioUrl: domainCfg.studioUrl,
        rawHtmlOverride: rawHtmlFile,
      })
    );
  } catch (err) {
    console.error('[Serve Deployed App Error]', err);
    res.status(500).send('Unable to load deployed application.');
  }
});
