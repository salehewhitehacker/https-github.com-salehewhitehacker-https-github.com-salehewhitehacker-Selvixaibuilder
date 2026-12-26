import { detectCountry } from '../services/geo/countryDetection.ts';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  isDatabaseUnavailableError,
  logDatabaseUnavailableOnce,
  withRlsContext,
} from '../../db/index.ts';
import { deploymentRuns, publishedDeployments, users } from '../../db/schema.ts';
import type {
  DeploymentEnvironment,
  DeploymentFramework,
  ProjectBuildConfigDTO,
} from '../../shared/types/models.ts';
import {
  hashVisitorId,
  inferDeviceType,
  inferTrafficSource,
  recordAnalyticsEvent,
} from '../services/admin/analyticsService.ts';
import {
  getEffectiveWatermarkTargetUrl,
  shouldShowWatermarkForUser,
} from '../services/admin/platformCatalogService.ts';
import { runComprehensiveSecurityAudit } from '../services/ai/intelligenceEngines.ts';
import type { NextFunction, Request, Response } from 'express';
import {
  buildProductionHtmlShell,
  checkSlugAvailabilityForProject,
  deleteProjectDeployment,
  detectProjectFramework,
  executeSelvixDeployment,
  getProjectDeploymentDashboardData,
  removeCustomDomainForProject,
  rollbackDeploymentRun,
  sanitizeProjectFiles,
  toPublishedDto,
  unpublishProjectDeployment,
  updateProjectBuildConfig,
  validateProjectStructure,
  verifyCustomDomainForProject,
  verifyProductionUrlReachability,
} from '../services/deployment/selvixDeployEngine.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';
import {
  extractProjectSubdomain,
  generateDockerSandboxSpec,
  generateNginxServerBlock,
  getDeploymentInfrastructureStatus,
  normalizeDeploySlug,
  validateIncomingHostname,
} from '../services/deployment/vpsInfrastructure.ts';
import { sendDeploymentLiveEmail } from '../services/emailService.ts';
import { isUserAdminRole } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import {
  resolveAuthenticatedPublicUser,
  type ResolvedPublicIdentity,
} from '../services/publicSessionService.ts';

const deployPublishLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many deployment requests. Please wait a few minutes before publishing again.',
});

async function requireDeploymentUser(
  req: Request,
  res: Response
): Promise<ResolvedPublicIdentity | null> {
  const caller = await resolveAuthenticatedPublicUser(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in to manage deployments.' });
    return null;
  }
  return caller;
}

const PUBLISHED_APP_SANDBOX_CSP = [
  'sandbox allow-scripts allow-forms allow-popups allow-downloads allow-modals',
  "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'",
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'self' https:",
].join('; ');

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

async function buildOfflineWorkspaceFallback(params: {
  projectId: string;
  fallbackName?: string;
  fallbackSlug?: string;
  files?: Array<{ path: string; content: string }>;
}) {
  const infrastructure = await getDeploymentInfrastructureStatus();
  const sanitized = params.files ? sanitizeProjectFiles(params.files) : [];
  const detectedFramework = detectProjectFramework(sanitized);
  const isStaticHtml = detectedFramework === 'html-css-js';
  const slug = normalizeDeploySlug(params.fallbackSlug || params.fallbackName || params.projectId);
  const config: ProjectBuildConfigDTO = {
    projectId: params.projectId,
    slug,
    framework: 'auto',
    detectedFramework,
    buildCommand: isStaticHtml ? 'static-pack' : 'vite build',
    installCommand: isStaticHtml ? 'none' : 'npm ci',
    outputDirectory: isStaticHtml ? '.' : 'dist',
    rootDirectory: '.',
    nodeVersion: '22',
    customDomain: null,
    customDomainVerified: false,
    autoSslEnabled: true,
    environmentMode: 'local_dev',
    runtimeType: 'static',
    hostingPlan: 'starter',
    cpuLimit: infrastructure.limits.maxCpuCores,
    memoryLimitMb: infrastructure.limits.maxMemoryMb,
    timeoutSec: infrastructure.limits.maxBuildTimeoutSec,
    dbProvisioned: false,
    envVarKeys: [],
    updatedAt: new Date().toISOString(),
  };
  const validationPreview =
    sanitized.length > 0 ? validateProjectStructure(sanitized, detectedFramework) : null;
  const dockerSpec = generateDockerSandboxSpec({
    slug: config.slug,
    cpuCores: config.cpuLimit,
    memoryMb: config.memoryLimitMb,
    timeoutSec: config.timeoutSec,
    buildCommand: config.buildCommand,
  });
  const nginxConfig = generateNginxServerBlock({
    slug: config.slug,
    baseDomain: infrastructure.hostingBaseDomain,
    customDomain: config.customDomain,
  });

  return {
    infrastructure,
    config,
    deployment: null,
    history: [],
    validationPreview,
    databaseUnavailable: true,
    blueprints: {
      dockerfile: dockerSpec.dockerfile,
      dockerRunCommand: dockerSpec.dockerRunCommand,
      nginxConfig,
    },
  };
}

/**
 * GET /api/deployments/infrastructure
 * Returns current Selvix Hosting status (local development mode vs connected Linux VPS + Docker + Nginx + Cloudflare).
 */
deploymentRouter.get('/infrastructure', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const status = await getDeploymentInfrastructureStatus();
    const isAdmin = await isUserAdminRole(caller.uid);
    if (!isAdmin) {
      res.json({
        infrastructure: {
          ...status,
          noticeMessage: status.vpsConfigured
            ? `Connected to Selvix hosting node for *.${status.hostingBaseDomain} deployments.`
            : status.noticeMessage,
        },
      });
      return;
    }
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = req.params.projectId.trim().slice(0, 120);
    const ownerUid = caller.uid;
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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Deployment Workspace Get', err);
      const fallback = await buildOfflineWorkspaceFallback({
        projectId: req.params.projectId.trim().slice(0, 120),
        fallbackName: typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 120) : undefined,
        fallbackSlug: typeof req.query.slug === 'string' ? req.query.slug.trim().slice(0, 100) : undefined,
      });
      res.json(fallback);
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = req.params.projectId.trim().slice(0, 120);
    const body = (req.body ?? {}) as {
      ownerUid?: string;
      name?: string;
      slug?: string;
      files?: Array<{ path: string; content: string }>;
    };
    const ownerUid = caller.uid;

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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Deployment Inspect', err);
      const body = (req.body ?? {}) as {
        name?: string;
        slug?: string;
        files?: Array<{ path: string; content: string }>;
      };
      const fallback = await buildOfflineWorkspaceFallback({
        projectId: req.params.projectId.trim().slice(0, 120),
        fallbackName: body.name,
        fallbackSlug: body.slug,
        files: Array.isArray(body.files) ? body.files : [],
      });
      res.json(fallback);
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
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

    const ownerUid = caller.uid;
    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required.' });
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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Deployment Config Update', err);
      res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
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
deploymentRouter.post('/publish', deployPublishLimiter, async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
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
    const ownerUid = caller.uid;
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 100)
        : 'Selvix Application';

    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required to deploy.' });
      return;
    }

    if (Array.isArray(body.files) && body.files.length > 0) {
      const securityAudit = runComprehensiveSecurityAudit(
        body.files.filter(
          (f): f is { path: string; content: string } =>
            Boolean(f && typeof f.path === 'string' && typeof f.content === 'string')
        )
      );
      if (securityAudit.blocksDeploy) {
        res.status(409).json({
          error: `Deployment blocked: ${securityAudit.counts.critical} unresolved critical security vulnerability(ies) found. Fix them before publishing.`,
          code: 'SECURITY_GATE_BLOCKED',
          securityAudit,
        });
        return;
      }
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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Selvix Deploy', err);
      res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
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
deploymentRouter.post('/redeploy', deployPublishLimiter, async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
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
    const ownerUid = caller.uid;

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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Selvix Redeploy', err);
      res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      projectId?: string;
      ownerUid?: string;
      runId?: string;
    };
    const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    const ownerUid = caller.uid;
    const runId = typeof body.runId === 'string' ? body.runId.trim() : '';

    if (!projectId || !runId) {
      res.status(400).json({ error: 'Project ID and target run ID are required.' });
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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Selvix Rollback', err);
      res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = req.params.projectId.trim().slice(0, 120);
    const ownerUid = caller.uid;
    const runId =
      typeof req.query.runId === 'string' && req.query.runId.trim()
        ? req.query.runId.trim()
        : undefined;

    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required to delete deployment.' });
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
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Selvix Delete Deployment', err);
      res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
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
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = req.params.projectId.trim().slice(0, 120);
    const isAdmin = await isUserAdminRole(caller.uid);
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;

    const deployment = await withRlsContext(caller.uid, 'system_analytics', async (tx) => {
      const rows = await tx
        .select()
        .from(publishedDeployments)
        .where(
          isAdmin
            ? eq(publishedDeployments.projectId, projectId)
            : and(
                eq(publishedDeployments.projectId, projectId),
                eq(publishedDeployments.ownerUid, caller.uid)
              )
        )
        .orderBy(desc(publishedDeployments.updatedAt));
      return rows[0] ? toPublishedDto(rows[0], baseDomain) : null;
    });
    res.json({ deployment });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Deployment Lookup', err);
      res.status(503).json({ deployment: null, error: 'Database is temporarily unavailable.' });
      return;
    }
    console.error('[Deployment Lookup Error]', err);
    res.status(500).json({ error: 'Failed to lookup project deployment.' });
  }
});

/**
 * GET /api/deployments/list
 */
deploymentRouter.get('/list', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const requestedOwner =
      typeof req.query.ownerUid === 'string' && req.query.ownerUid.trim()
        ? req.query.ownerUid.trim()
        : caller.uid;
    const isAdmin = await isUserAdminRole(caller.uid);
    const targetOwnerUid = isAdmin ? requestedOwner : caller.uid;
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;

    const deployments = await withRlsContext(
      caller.uid,
      'system_analytics',
      async (tx) => {
        const rows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.ownerUid, targetOwnerUid))
          .orderBy(desc(publishedDeployments.updatedAt))
          .limit(50);
        return rows.map((row) => toPublishedDto(row, baseDomain));
      }
    );

    res.json({ deployments });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Deployments List', err);
      res.status(503).json({ deployments: [], error: 'Database is temporarily unavailable.' });
      return;
    }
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

    if (!deployment || deployment.status === 'unpublished') {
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
      <h1 class="text-2xl font-bold">${deployment?.status === 'unpublished' ? 'Site Unpublished' : 'Deployment Not Found'}</h1>
      <p class="text-sm text-slate-400">${deployment?.status === 'unpublished' ? 'This project has been unpublished by its owner.' : `No active project is published for <span class="font-mono text-orange-300">https://${escapeHtml(slug)}.${escapeHtml(baseDomain)}</span>. Publish your project from Selvix AI Builder to activate this unique subdomain.`}</p>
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
    const clientIp = (req.ip || req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '').trim();
    const visitorHash = hashVisitorId(clientIp, ua);
    const referrer = typeof req.headers.referer === 'string' ? req.headers.referer : '';

    detectCountry(req).then((country) => recordAnalyticsEvent({
      countryCode: country.code,
      countryName: country.name,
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
    })).catch(() => {});

    const showWatermark = await shouldShowWatermarkForUser(
      deployment.ownerUid,
      deployment.projectId
    );

    const activeFramework = runOverride?.framework ?? deployment.framework ?? 'react-vite';
    const rawHtmlFile =
      activeFramework === 'html-css-js' && Array.isArray(deployment.sourceFilesJson)
        ? deployment.sourceFilesJson.find((f) => f.path.toLowerCase() === 'index.html')?.content
        : undefined;

    const watermarkTargetUrl = await getEffectiveWatermarkTargetUrl(domainCfg.studioUrl);

    // Isolate user-published /app/:slug pages into an opaque origin (no allow-same-origin)
    // so arbitrary JS inside a published site cannot access cookies, localStorage, or /api/auth/session.
    res.setHeader('Content-Security-Policy', PUBLISHED_APP_SANDBOX_CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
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
        studioUrl: watermarkTargetUrl,
        rawHtmlOverride: rawHtmlFile,
      })
    );
  } catch (err) {
    console.error('[Serve Deployed App Error]', err);
    res.status(500).send('Unable to load deployed application.');
  }
});

// Check subdomain availability & generate unique alternatives
deploymentRouter.get('/slug/check', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const slug = typeof req.query.slug === 'string' ? req.query.slug : '';
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const fallbackName = typeof req.query.name === 'string' ? req.query.name : undefined;
    const result = await checkSlugAvailabilityForProject({ slug, projectId, fallbackName });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to check subdomain availability.',
    });
  }
});

deploymentRouter.post('/slug/generate', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as { slug?: string; name?: string; projectId?: string };
    const result = await checkSlugAvailabilityForProject({
      slug: body.slug || body.name || 'selvix-app',
      fallbackName: body.name,
      projectId: body.projectId,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate unique subdomain.',
    });
  }
});

// Unpublish active deployment without erasing build history
deploymentRouter.post('/:projectId/unpublish', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = String(req.params.projectId || '').trim();
    const ownerUid = caller.uid;
    if (!projectId) {
      res.status(400).json({ error: 'projectId is required.' });
      return;
    }
    const result = await unpublishProjectDeployment({ projectId, ownerUid });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to unpublish deployment.';
    res.status(msg === 'FORBIDDEN' ? 403 : 400).json({ error: msg });
  }
});

// Real HTTP/HTTPS + DNS + SSL reachability check (never fabricates "Published")
deploymentRouter.post('/:projectId/verify-url', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
    const customDomain =
      typeof req.body?.customDomain === 'string' ? req.body.customDomain.trim() : null;
    if (!slug && !customDomain) {
      res.status(400).json({ error: 'A deployment slug or custom domain is required.' });
      return;
    }
    const verification = await verifyProductionUrlReachability({ slug, customDomain });
    res.json({ verification });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to verify production URL.',
    });
  }
});

// Verify custom domain ownership (TXT + DNS) and prevent cross-project conflicts
deploymentRouter.post('/:projectId/custom-domain/verify', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = String(req.params.projectId || '').trim();
    const ownerUid = caller.uid;
    const customDomain =
      typeof req.body?.customDomain === 'string' ? req.body.customDomain.trim() : '';
    if (!projectId || !customDomain) {
      res.status(400).json({ error: 'projectId and customDomain are required.' });
      return;
    }
    const result = await verifyCustomDomainForProject({ projectId, ownerUid, customDomain });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to verify custom domain.',
    });
  }
});

deploymentRouter.delete('/:projectId/custom-domain', async (req, res) => {
  try {
    const caller = await requireDeploymentUser(req, res);
    if (!caller) return;
    const projectId = String(req.params.projectId || '').trim();
    const ownerUid = caller.uid;
    if (!projectId) {
      res.status(400).json({ error: 'projectId is required.' });
      return;
    }
    const result = await removeCustomDomainForProject({ projectId, ownerUid });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to remove custom domain.',
    });
  }
});

function isStudioOrPreviewHost(hostname: string, studioDomain: string, baseDomain: string): boolean {
  if (!hostname) return true;
  if (
    hostname === studioDomain ||
    hostname === baseDomain ||
    hostname === `www.${baseDomain}` ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
  ) {
    return true;
  }
  return false;
}

/**
 * Hostname-based production routing middleware.
 * Routes https://<slug>.builder.selvixtech.online (and verified custom domains) directly
 * to the published project WITHOUT redirecting to /app/<slug>, while leaving
 * the studio host, /api/*, OAuth callbacks, and local previews untouched.
 */
export function createHostnameRoutingMiddleware() {
  let cachedDomainCfg: { cfg: Awaited<ReturnType<typeof getEffectiveDomainConfig>>; expiresAt: number } | null = null;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawHost =
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.get('host')) || '';
      const hostname = validateIncomingHostname(rawHost);
      if (!hostname) {
        next();
        return;
      }

      // Fast-path zero-DB bypass for local dev, AI Studio preview hosts, IP literals, and health checks
      if (
        req.path === '/api/health' ||
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '0.0.0.0' ||
        hostname.endsWith('.run.app') ||
        hostname.endsWith('.localhost') ||
        hostname.endsWith('.local') ||
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
      ) {
        next();
        return;
      }

      if (!cachedDomainCfg || Date.now() >= cachedDomainCfg.expiresAt) {
        const freshCfg = await getEffectiveDomainConfig();
        cachedDomainCfg = { cfg: freshCfg, expiresAt: Date.now() + 30_000 };
      }
      const domainCfg = cachedDomainCfg.cfg;

      if (isStudioOrPreviewHost(hostname, domainCfg.studioDomain, domainCfg.publishDomain)) {
        next();
        return;
      }

      // Block tenant subdomains from hitting platform API / admin / auth endpoints
      if (/^\/(api|admin|auth)(\/|$)/i.test(req.path)) {
        res.status(403).json({ error: 'Platform API routes are not accessible on project subdomains.' });
        return;
      }

      const subdomainSlug = extractProjectSubdomain(hostname, domainCfg.publishDomain);
      const deployment = await withRlsContext('public', 'system_analytics', async (tx) => {
        if (subdomainSlug) {
          const rows = await tx
            .select()
            .from(publishedDeployments)
            .where(eq(publishedDeployments.slug, subdomainSlug))
            .limit(1);
          return rows[0] ?? null;
        }

        // Otherwise check custom domain mapping
        const rows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.customDomain, hostname))
          .limit(1);
        return rows[0] ?? null;
      });

      if (!deployment || deployment.status === 'unpublished') {
        res.status(404).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Site Not Found — Selvix Hosting</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 font-sans">
    <div class="max-w-md w-full rounded-2xl border border-white/10 bg-[#0D1322] p-8 text-center space-y-4">
      <div class="text-xs font-mono uppercase tracking-widest text-orange-400">404 · SELVIX HOSTING</div>
      <h1 class="text-2xl font-bold">${deployment?.status === 'unpublished' ? 'Project Unpublished' : 'Project Not Found'}</h1>
      <p class="text-sm text-slate-400">No active published site is mapped to <span class="font-mono text-white">${escapeHtml(hostname)}</span>.</p>
      <a href="${escapeHtml(domainCfg.studioUrl)}" class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-sm font-semibold">Open Selvix AI Builder</a>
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
      <p class="text-sm text-slate-400"><span class="font-mono text-white">${escapeHtml(hostname)}</span> has been suspended.</p>
    </div>
  </body>
</html>`);
        return;
      }

      // Increment visit counter asynchronously so responses remain fast
      void withRlsContext('public', 'system_analytics', async (tx) => {
        await tx
          .update(publishedDeployments)
          .set({ visitsCount: sql`${publishedDeployments.visitsCount} + 1` })
          .where(eq(publishedDeployments.slug, deployment.slug));
      }).catch(() => {});

      const showWatermark = await shouldShowWatermarkForUser(
        deployment.ownerUid,
        deployment.projectId
      );

      const activeFramework = deployment.framework ?? 'react-vite';
      const rawHtmlFile =
        activeFramework === 'html-css-js' && Array.isArray(deployment.sourceFilesJson)
          ? deployment.sourceFilesJson.find((f) => f.path.toLowerCase() === 'index.html')?.content
          : undefined;

      const watermarkTargetUrl = await getEffectiveWatermarkTargetUrl(domainCfg.studioUrl);

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
      res.setHeader('X-Selvix-Deployment', deployment.slug);
      res.type('html').send(
        buildProductionHtmlShell({
          title: deployment.title,
          slug: deployment.slug,
          projectId: deployment.projectId,
          ownerUid: deployment.ownerUid,
          bundledCode: deployment.bundledCode,
          bundledCss: deployment.bundledCss,
          showWatermark,
          framework: activeFramework,
          studioUrl: watermarkTargetUrl,
          rawHtmlOverride: rawHtmlFile,
        })
      );
    } catch {
      res.status(503).send('Published site routing is temporarily unavailable. Please try again shortly.');
    }
  };
}
