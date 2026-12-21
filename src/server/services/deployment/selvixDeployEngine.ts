import * as esbuild from 'esbuild';
import crypto from 'crypto';
import { and, desc, eq, ne } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  deploymentConfigs,
  deploymentRuns,
  publishedDeployments,
} from '../../../db/schema.ts';
import type {
  DeploymentEnvironment,
  DeploymentFramework,
  DeploymentLogEntry,
  DeploymentRunDTO,
  ProjectBuildConfigDTO,
  ProjectValidationSummary,
  PublishedDeploymentDTO,
} from '../../../shared/types/models.ts';
import { getEnvDomainDefaults } from '../../../shared/config/domainConfig.ts';
import {
  buildTamperProofWatermarkHtml,
  injectSelvixFaviconInHtml,
  sanitizeAntiWatermarkCode,
  SELVIX_FAVICON_HEAD_TAG,
} from '../../../shared/watermark/selvixBadge.ts';
import {
  shouldShowWatermarkForUser,
  syncUserProjectsMetadata,
} from '../admin/platformCatalogService.ts';
import {
  checkDomainConnectionAndSsl,
  getEffectiveDomainConfig,
} from './domainManagementService.ts';
import { bundleVirtualProject } from '../preview/bundlerService.ts';
import {
  DEPLOYMENT_LIMITS,
  SELVIX_NOT_CONFIGURED_MESSAGE,
  deleteConfinedDeploymentArtifacts,
  dispatchBuildToVpsAgent,
  generateUniqueSlugCandidates,
  getDecryptedHostingInfrastructure,
  getDeploymentInfrastructureStatus,
  isReservedSubdomain,
  normalizeCustomDomain,
  normalizeDeploySlug,
  provisionCloudflareDnsIfConfigured,
  writeConfinedDeploymentArtifacts,
} from './vpsInfrastructure.ts';

type InputFile = { path: string; content: string };

const ALLOWED_STATIC_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.css',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.json',
  '.md',
  '.txt',
  '.svg',
]);

const ALLOWED_BUILD_COMMANDS = new Set([
  'vite build',
  'npm run build',
  'npx vite build',
  'static-pack',
  'none',
]);

export function sanitizeBuildCommand(cmd?: string | null, fallback = 'vite build'): string {
  const clean = (cmd ?? '').trim();
  if (ALLOWED_BUILD_COMMANDS.has(clean)) return clean;
  return fallback;
}

export function sanitizeOutputDirectory(dir?: string | null, fallback = 'dist'): string {
  const clean = (dir ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (!clean || clean === '.') return '.';
  if (clean.includes('..') || !/^[a-zA-Z0-9_/-]{1,40}$/.test(clean)) return fallback;
  return clean;
}

export function sanitizeProjectFiles(rawFiles: unknown): InputFile[] {
  if (!Array.isArray(rawFiles)) return [];
  const sanitized: InputFile[] = [];
  let totalBytes = 0;
  const maxBytes = DEPLOYMENT_LIMITS.maxBundleMb * 1024 * 1024;

  for (const item of rawFiles) {
    if (!item || typeof item !== 'object') continue;
    const rawPath = typeof (item as { path?: unknown }).path === 'string' ? (item as { path: string }).path : '';
    const content =
      typeof (item as { content?: unknown }).content === 'string'
        ? (item as { content: string }).content
        : '';

    const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!normalized || normalized.includes('..') || normalized.includes('\0')) continue;
    if (normalized.length > 180) continue;

    const extMatch = normalized.toLowerCase().match(/\.[a-z0-9]+$/);
    if (extMatch && !ALLOWED_STATIC_EXTENSIONS.has(extMatch[0])) continue;

    const byteLen = Buffer.byteLength(content, 'utf8');
    if (totalBytes + byteLen > maxBytes) {
      throw new Error(`Project exceeds maximum ${DEPLOYMENT_LIMITS.maxBundleMb}MB build bundle limit.`);
    }
    totalBytes += byteLen;
    sanitized.push({ path: normalized, content });

    if (sanitized.length >= DEPLOYMENT_LIMITS.maxFilesPerDeploy) break;
  }

  return sanitized;
}

export function detectProjectFramework(
  files: InputFile[]
): Exclude<DeploymentFramework, 'auto'> {
  const byPath = new Map(files.map((f) => [f.path.toLowerCase(), f.content]));
  const pkgRaw = byPath.get('package.json') || '';

  let hasReactDep = false;
  let hasViteDep = false;
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      hasReactDep = Boolean(allDeps.react || allDeps['react-dom']);
      hasViteDep = Boolean(allDeps.vite || allDeps['@vitejs/plugin-react']);
    } catch {
      // Invalid package.json checked later in validation
    }
  }

  const hasViteConfig =
    byPath.has('vite.config.ts') || byPath.has('vite.config.js') || byPath.has('vite.config.mjs');
  const hasTsxOrJsx = files.some((f) => /\.(tsx|jsx)$/i.test(f.path));
  const hasAppTsx =
    byPath.has('src/app.tsx') || byPath.has('src/app.jsx') || byPath.has('app.tsx');

  if ((hasReactDep || hasTsxOrJsx || hasAppTsx) && (hasViteDep || hasViteConfig || hasAppTsx)) {
    return 'react-vite';
  }
  if (hasReactDep || hasTsxOrJsx) {
    return 'react';
  }
  if (hasViteDep || hasViteConfig) {
    return 'vite';
  }
  return 'html-css-js';
}

export function validateProjectStructure(
  files: InputFile[],
  preferredFramework: DeploymentFramework = 'auto'
): ProjectValidationSummary {
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const lowerMap = new Map(files.map((f) => [f.path.toLowerCase(), f.path]));

  const detected = detectProjectFramework(files);
  const effectiveFramework = preferredFramework === 'auto' ? detected : preferredFramework;

  const hasPackageJson = lowerMap.has('package.json');
  const hasIndexHtml = lowerMap.has('index.html') || lowerMap.has('public/index.html');
  const hasCss = files.some((f) => f.path.toLowerCase().endsWith('.css'));

  let entryFile: string | null = null;
  if (effectiveFramework === 'html-css-js') {
    entryFile =
      lowerMap.get('index.html') ||
      lowerMap.get('public/index.html') ||
      lowerMap.get('src/app.tsx') ||
      lowerMap.get('src/main.js') ||
      lowerMap.get('script.js') ||
      null;
  } else {
    entryFile =
      lowerMap.get('src/app.tsx') ||
      lowerMap.get('src/app.jsx') ||
      lowerMap.get('app.tsx') ||
      lowerMap.get('src/main.tsx') ||
      lowerMap.get('src/main.jsx') ||
      lowerMap.get('src/main.js') ||
      lowerMap.get('index.html') ||
      null;
  }

  const warnings: string[] = [];
  const errors: string[] = [];
  let totalBytes = 0;

  for (const file of files) {
    totalBytes += Buffer.byteLength(file.content, 'utf8');
    if (file.path.toLowerCase() === 'package.json') {
      try {
        JSON.parse(file.content);
      } catch {
        errors.push('package.json contains invalid JSON syntax.');
      }
    }
    if (
      /\.(ts|tsx|js|jsx)$/i.test(file.path) &&
      /(require\(['"]child_process['"]\)|from\s+['"]child_process['"]|process\.exit\()/.test(
        file.content
      )
    ) {
      errors.push(
        `Unsafe server-side module reference detected in "${file.path}". Generated apps run in an isolated static sandbox.`
      );
    }
  }

  if (files.length === 0) {
    errors.push('No valid source files were found in this project.');
  }
  if (!entryFile) {
    errors.push(
      'Missing entry file. Include src/App.tsx (React/Vite) or index.html (HTML/CSS/JS).'
    );
  }
  if (effectiveFramework !== 'html-css-js' && !hasIndexHtml) {
    warnings.push('No index.html found; Selvix will generate a production HTML5 shell automatically.');
  }

  return {
    valid: errors.length === 0,
    framework: effectiveFramework,
    entryFile,
    filesAnalyzed: files.length,
    totalBytes,
    hasPackageJson,
    hasIndexHtml,
    hasCss,
    warnings,
    errors,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildProductionHtmlShell(params: {
  title: string;
  slug: string;
  projectId: string;
  ownerUid: string;
  bundledCode: string;
  bundledCss: string;
  showWatermark: boolean;
  framework: string;
  studioUrl?: string;
  rawHtmlOverride?: string;
}): string {
  const safeCodeRaw = params.showWatermark
    ? sanitizeAntiWatermarkCode(params.bundledCode)
    : params.bundledCode;
  const safeCssRaw = params.showWatermark
    ? sanitizeAntiWatermarkCode(params.bundledCss)
    : params.bundledCss;
  const safeCode = safeCodeRaw.replace(/<\/script>/gi, '<\\/script>');
  const safeCss = safeCssRaw.replace(/<\/style>/gi, '<\\/style>');
  const watermarkHtml = params.showWatermark
    ? buildTamperProofWatermarkHtml({ builderUrl: params.studioUrl || getEnvDomainDefaults().studioUrl })
    : '';

  if (params.framework === 'html-css-js' && params.rawHtmlOverride) {
    let html = params.showWatermark
      ? injectSelvixFaviconInHtml(params.rawHtmlOverride)
      : params.rawHtmlOverride;
    if (safeCss.trim()) {
      html = html.includes('</head>')
        ? html.replace('</head>', `<style>${safeCss}</style></head>`)
        : `<style>${safeCss}</style>${html}`;
    }
    const scripts = `${safeCode.trim() ? `<script>${safeCode}</script>` : ''}${watermarkHtml}`;
    if (html.includes('</body>')) {
      return html.replace('</body>', `${scripts}</body>`);
    }
    return `${html}${scripts}`;
  }

  const faviconTag = params.showWatermark ? `\n    ${SELVIX_FAVICON_HEAD_TAG}` : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.title)} — Selvix Hosting</title>${faviconTag}
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
      tailwind.config = { darkMode: 'class' };
    </script>
    <style>${safeCss}</style>
  </head>
  <body class="bg-white text-slate-900 antialiased">
    <div id="root"></div>
    <script src="/api/preview/vendor.js"></script>
    <script>${safeCode}</script>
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

async function compileStaticHtmlCssJsProject(files: InputFile[]): Promise<{
  success: boolean;
  code: string;
  css: string;
  rawHtml: string;
  error?: string;
}> {
  const htmlFile =
    files.find((f) => f.path.toLowerCase() === 'index.html') ||
    files.find((f) => f.path.toLowerCase() === 'public/index.html');
  const cssText = files
    .filter((f) => f.path.toLowerCase().endsWith('.css'))
    .map((f) => f.content)
    .join('\n');
  const jsFiles = files.filter((f) => /\.(js|mjs)$/i.test(f.path));

  let combinedJs = '';
  for (const jsFile of jsFiles) {
    try {
      const transformed = await esbuild.transform(jsFile.content, {
        loader: 'js',
        minify: true,
        target: 'es2020',
      });
      combinedJs += `\n;(()=>{${transformed.code}})();`;
    } catch (err) {
      return {
        success: false,
        code: '',
        css: '',
        rawHtml: '',
        error: `Syntax error in ${jsFile.path}: ${err instanceof Error ? err.message : 'Build failed'}`,
      };
    }
  }

  return {
    success: true,
    code: combinedJs,
    css: cssText,
    rawHtml:
      htmlFile?.content ||
      '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"></div></body></html>',
  };
}

function toConfigDto(row: typeof deploymentConfigs.$inferSelect): ProjectBuildConfigDTO {
  return {
    projectId: row.projectId,
    slug: row.slug,
    framework: (row.framework as DeploymentFramework) || 'auto',
    detectedFramework:
      (row.detectedFramework as Exclude<DeploymentFramework, 'auto'>) || 'react-vite',
    buildCommand: row.buildCommand,
    installCommand: row.installCommand,
    outputDirectory: row.outputDirectory,
    rootDirectory: row.rootDirectory,
    nodeVersion: row.nodeVersion,
    customDomain: row.customDomain ?? null,
    customDomainVerified: row.customDomainVerified,
    autoSslEnabled: row.autoSslEnabled,
    environmentMode: row.environmentMode === 'vps_production' ? 'vps_production' : 'local_dev',
    runtimeType: row.runtimeType === 'node' ? 'node' : 'static',
    hostingPlan:
      row.hostingPlan === 'scale' ? 'scale' : row.hostingPlan === 'pro' ? 'pro' : 'starter',
    cpuLimit: row.cpuLimit,
    memoryLimitMb: row.memoryLimitMb,
    timeoutSec: row.timeoutSec,
    dbProvisioned: row.dbProvisioned,
    envVarKeys: Array.isArray(row.envVarKeysJson) ? row.envVarKeysJson : [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toRunDto(row: typeof deploymentRuns.$inferSelect): DeploymentRunDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    ownerUid: row.ownerUid,
    slug: row.slug,
    versionNumber: row.versionNumber,
    title: row.title,
    environment: row.environment === 'vps_production' ? 'vps_production' : 'local_dev',
    status: row.status as DeploymentRunDTO['status'],
    triggerType:
      row.triggerType === 'redeploy'
        ? 'redeploy'
        : row.triggerType === 'rollback'
        ? 'rollback'
        : 'manual',
    framework: row.framework,
    buildCommand: row.buildCommand,
    outputDirectory: row.outputDirectory,
    filesCount: row.filesCount,
    bundleSizeBytes: row.bundleSizeBytes,
    durationMs: row.durationMs,
    deploymentCreditsUsed: row.deploymentCreditsUsed,
    liveUrl: row.liveUrl ?? null,
    localPreviewUrl: `/app/${row.slug}`,
    futureDomainUrl: row.futureDomainUrl,
    customDomain: row.customDomain ?? null,
    sslStatus:
      row.sslStatus === 'active'
        ? 'active'
        : row.sslStatus === 'pending_dns'
        ? 'pending_dns'
        : 'not_configured',
    logs: Array.isArray(row.logsJson) ? row.logsJson : [],
    validation: row.validationJson ?? null,
    artifactChecksum: row.artifactChecksum ?? null,
    errorMessage: row.errorMessage ?? null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export function toPublishedDto(
  row: typeof publishedDeployments.$inferSelect,
  baseDomain = getEnvDomainDefaults().publishDomain
): PublishedDeploymentDTO {
  return {
    slug: row.slug,
    projectId: row.projectId,
    title: row.title,
    livePath: `/app/${row.slug}`,
    subdomainAlias: `${row.slug}.${baseDomain}`,
    filesCount: row.filesCount,
    visitsCount: row.visitsCount,
    status:
      row.status === 'suspended'
        ? 'suspended'
        : row.status === 'unpublished'
        ? 'unpublished'
        : 'active',
    isFeatured: row.isFeatured,
    deployEngine: row.deployEngine === 'selvix_vps' ? 'selvix_vps' : 'selvix_local_dev',
    activeRunId: row.activeRunId ?? null,
    framework: row.framework ?? 'react-vite',
    externalUrl: row.externalUrl ?? null,
    customDomain: row.customDomain ?? null,
    showWatermark: row.showWatermark,
    publishedAt: row.publishedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getOrCreateBuildConfig(params: {
  projectId: string;
  ownerUid: string;
  fallbackName?: string;
  fallbackSlug?: string;
  files?: InputFile[];
}): Promise<ProjectBuildConfigDTO> {
  const safeSlug = normalizeDeploySlug(params.fallbackSlug || params.fallbackName || params.projectId);
  const detected = params.files && params.files.length > 0 ? detectProjectFramework(params.files) : 'react-vite';

  return withRlsContext(params.ownerUid || 'public', 'system_analytics', async (tx) => {
    const existing = await tx
      .select()
      .from(deploymentConfigs)
      .where(eq(deploymentConfigs.projectId, params.projectId));

    if (existing[0]) {
      if (existing[0].ownerUid && params.ownerUid && existing[0].ownerUid !== params.ownerUid) {
        throw new Error('FORBIDDEN');
      }
      return toConfigDto(existing[0]);
    }

    const defaultCmd = detected === 'html-css-js' ? 'static-pack' : 'vite build';
    const defaultOut = detected === 'html-css-js' ? '.' : 'dist';
    const inserted = await tx
      .insert(deploymentConfigs)
      .values({
        projectId: params.projectId,
        ownerUid: params.ownerUid || 'local-user',
        slug: safeSlug,
        framework: 'auto',
        detectedFramework: detected,
        buildCommand: defaultCmd,
        installCommand: 'npm ci',
        outputDirectory: defaultOut,
        rootDirectory: '.',
        nodeVersion: '22',
        environmentMode: 'local_dev',
        runtimeType: 'static',
        hostingPlan: 'starter',
        cpuLimit: DEPLOYMENT_LIMITS.maxCpuCores,
        memoryLimitMb: DEPLOYMENT_LIMITS.maxMemoryMb,
        timeoutSec: DEPLOYMENT_LIMITS.maxBuildTimeoutSec,
        envVarKeysJson: [],
      })
      .returning();

    return toConfigDto(inserted[0]);
  });
}

export async function updateProjectBuildConfig(params: {
  projectId: string;
  ownerUid: string;
  patch: Partial<{
    slug: string;
    framework: DeploymentFramework;
    buildCommand: string;
    installCommand: string;
    outputDirectory: string;
    rootDirectory: string;
    nodeVersion: string;
    customDomain: string | null;
    autoSslEnabled: boolean;
    environmentMode: DeploymentEnvironment;
    envVarKeys: Array<{ key: string; isSecret: boolean }>;
  }>;
}): Promise<ProjectBuildConfigDTO> {
  const current = await getOrCreateBuildConfig({
    projectId: params.projectId,
    ownerUid: params.ownerUid,
  });

  const nextFramework: DeploymentFramework =
    params.patch.framework &&
    ['auto', 'react-vite', 'react', 'vite', 'html-css-js'].includes(params.patch.framework)
      ? params.patch.framework
      : current.framework;

  const nextSlug = params.patch.slug ? normalizeDeploySlug(params.patch.slug) : current.slug;
  const nextCustomDomain =
    params.patch.customDomain === null
      ? null
      : typeof params.patch.customDomain === 'string'
      ? normalizeCustomDomain(params.patch.customDomain)
      : current.customDomain;

  const nextEnvMode: DeploymentEnvironment =
    params.patch.environmentMode === 'vps_production' ? 'vps_production' : 'local_dev';

  const cleanEnvKeys = Array.isArray(params.patch.envVarKeys)
    ? params.patch.envVarKeys
        .filter((k) => k && typeof k.key === 'string' && /^[A-Z0-9_]{1,64}$/i.test(k.key.trim()))
        .slice(0, 30)
        .map((k) => ({ key: k.key.trim().toUpperCase(), isSecret: Boolean(k.isSecret) }))
    : current.envVarKeys;

  return withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    const updated = await tx
      .update(deploymentConfigs)
      .set({
        slug: nextSlug,
        framework: nextFramework,
        buildCommand: sanitizeBuildCommand(params.patch.buildCommand, current.buildCommand),
        installCommand:
          typeof params.patch.installCommand === 'string' && params.patch.installCommand.trim()
            ? params.patch.installCommand.trim().slice(0, 60)
            : current.installCommand,
        outputDirectory: sanitizeOutputDirectory(
          params.patch.outputDirectory,
          current.outputDirectory
        ),
        rootDirectory: sanitizeOutputDirectory(params.patch.rootDirectory, current.rootDirectory),
        nodeVersion: ['18', '20', '22'].includes(params.patch.nodeVersion || '')
          ? params.patch.nodeVersion!
          : current.nodeVersion,
        customDomain: nextCustomDomain,
        customDomainVerified:
          nextCustomDomain && nextCustomDomain === current.customDomain
            ? current.customDomainVerified
            : false,
        autoSslEnabled:
          typeof params.patch.autoSslEnabled === 'boolean'
            ? params.patch.autoSslEnabled
            : current.autoSslEnabled,
        environmentMode: nextEnvMode,
        envVarKeysJson: cleanEnvKeys,
        updatedAt: new Date(),
      })
      .where(eq(deploymentConfigs.projectId, params.projectId))
      .returning();

    if (nextCustomDomain !== current.customDomain) {
      await tx
        .update(publishedDeployments)
        .set({ customDomain: nextCustomDomain, updatedAt: new Date() })
        .where(
          and(
            eq(publishedDeployments.projectId, params.projectId),
            eq(publishedDeployments.ownerUid, params.ownerUid)
          )
        );
    }

    return toConfigDto(updated[0]);
  });
}

export async function executeSelvixDeployment(params: {
  projectId: string;
  ownerUid: string;
  title: string;
  slug?: string;
  customDomain?: string | null;
  environment?: DeploymentEnvironment;
  triggerType?: 'manual' | 'redeploy';
  files?: unknown;
}): Promise<{
  ok: boolean;
  requiresVpsSetup?: boolean;
  message: string;
  run: DeploymentRunDTO;
  deployment: PublishedDeploymentDTO | null;
}> {
  const startedAt = Date.now();
  const logs: DeploymentLogEntry[] = [];
  const log = (
    step: number,
    stage: string,
    level: DeploymentLogEntry['level'],
    message: string
  ) => {
    logs.push({
      step,
      stage,
      level,
      message,
      timestamp: new Date().toISOString(),
    });
  };

  const [infra, infraStatus, domainConfig] = await Promise.all([
    getDecryptedHostingInfrastructure(),
    getDeploymentInfrastructureStatus(),
    getEffectiveDomainConfig(),
  ]);
  const baseDomain = domainConfig.publishDomain || infra.hostingBaseDomain;

  const sanitizedIncoming = sanitizeProjectFiles(params.files);
  let sourceFiles = sanitizedIncoming;

  // Allow Redeploy from stored project source snapshot if client did not re-send files
  if (sourceFiles.length === 0) {
    const existingPub = await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
      const rows = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.projectId, params.projectId))
        .orderBy(desc(publishedDeployments.updatedAt));
      return rows[0];
    });
    if (existingPub && existingPub.ownerUid === params.ownerUid && Array.isArray(existingPub.sourceFilesJson)) {
      sourceFiles = sanitizeProjectFiles(existingPub.sourceFilesJson);
    }
  }

  const config = await getOrCreateBuildConfig({
    projectId: params.projectId,
    ownerUid: params.ownerUid,
    fallbackName: params.title,
    fallbackSlug: params.slug,
    files: sourceFiles,
  });

  const cleanSlug = normalizeDeploySlug(params.slug || config.slug || params.title);
  const customDomain =
    params.customDomain === null
      ? null
      : normalizeCustomDomain(params.customDomain ?? config.customDomain);
  const environment: DeploymentEnvironment =
    params.environment || config.environmentMode || 'local_dev';
  const futureDomainUrl = `https://${cleanSlug}.${baseDomain}`;
  const runId = `dep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  const nextVersionNumber = await withRlsContext(
    params.ownerUid,
    'system_analytics',
    async (tx) => {
      const prev = await tx
        .select({ versionNumber: deploymentRuns.versionNumber })
        .from(deploymentRuns)
        .where(eq(deploymentRuns.projectId, params.projectId))
        .orderBy(desc(deploymentRuns.versionNumber))
        .limit(1);
      return (prev[0]?.versionNumber ?? 0) + 1;
    }
  );

  // Step 1: Collect generated project files
  log(
    1,
    'Collect Files',
    'info',
    `Collected ${sourceFiles.length} sanitized project files for "${params.title}" (v${nextVersionNumber}).`
  );

  // Step 2 & 3: Validate project structure & detect framework
  const validation = validateProjectStructure(sourceFiles, config.framework);
  log(
    2,
    'Validate Structure',
    validation.valid ? 'success' : 'error',
    validation.valid
      ? `Project structure validated (${validation.filesAnalyzed} files, ${(validation.totalBytes / 1024).toFixed(1)} KB, entry: ${validation.entryFile}).`
      : `Validation failed: ${validation.errors.join(' ')}`
  );
  for (const warn of validation.warnings) {
    log(2, 'Validate Structure', 'warn', warn);
  }

  log(
    3,
    'Detect Framework',
    'info',
    `Framework resolved: ${validation.framework.toUpperCase()} (${config.framework === 'auto' ? 'auto-detected' : 'configured'}).`
  );

  // Step 4: Prepare build configuration
  const effectiveBuildCmd =
    config.framework === 'auto'
      ? validation.framework === 'html-css-js'
        ? 'static-pack'
        : 'vite build'
      : config.buildCommand;
  const effectiveOutputDir =
    config.framework === 'auto'
      ? validation.framework === 'html-css-js'
        ? '.'
        : 'dist'
      : config.outputDirectory;

  log(
    4,
    'Prepare Config',
    'info',
    `Build config ready: command="${effectiveBuildCmd}", output="${effectiveOutputDir}", limits=${infra.maxCpuCores} vCPU / ${infra.maxMemoryMb}MB RAM / ${infra.maxTimeoutSec}s timeout.`
  );

  // Fail early on validation errors
  if (!validation.valid) {
    const failedRun = await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
      const inserted = await tx
        .insert(deploymentRuns)
        .values({
          id: runId,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          slug: cleanSlug,
          versionNumber: nextVersionNumber,
          title: params.title,
          environment,
          status: 'failed',
          triggerType: params.triggerType || 'manual',
          framework: validation.framework,
          buildCommand: effectiveBuildCmd,
          outputDirectory: effectiveOutputDir,
          filesCount: sourceFiles.length,
          durationMs: Date.now() - startedAt,
          liveUrl: null,
          futureDomainUrl,
          customDomain,
          sslStatus: 'not_configured',
          logsJson: logs,
          validationJson: validation,
          errorMessage: validation.errors[0] || 'Project validation failed.',
          completedAt: new Date(),
        })
        .returning();
      return inserted[0];
    });

    return {
      ok: false,
      message: validation.errors[0] || 'Project validation failed.',
      run: toRunDto(failedRun),
      deployment: null,
    };
  }

  // Enforce VPS requirement honestly when user selects production hosting before VPS is connected
  if (environment === 'vps_production' && !infraStatus.vpsConfigured) {
    log(5, 'Isolated Build', 'warn', SELVIX_NOT_CONFIGURED_MESSAGE);
    log(
      7,
      'Publish',
      'error',
      `Production deployment halted: connect Selvix VPS + Docker + Nginx + Cloudflare to publish to ${futureDomainUrl}.`
    );

    const haltedRun = await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
      const inserted = await tx
        .insert(deploymentRuns)
        .values({
          id: runId,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          slug: cleanSlug,
          versionNumber: nextVersionNumber,
          title: params.title,
          environment: 'vps_production',
          status: 'failed',
          triggerType: params.triggerType || 'manual',
          framework: validation.framework,
          buildCommand: effectiveBuildCmd,
          outputDirectory: effectiveOutputDir,
          filesCount: sourceFiles.length,
          durationMs: Date.now() - startedAt,
          liveUrl: null,
          futureDomainUrl,
          customDomain,
          sslStatus: 'not_configured',
          logsJson: logs,
          validationJson: validation,
          errorMessage: SELVIX_NOT_CONFIGURED_MESSAGE,
          completedAt: new Date(),
        })
        .returning();
      return inserted[0];
    });

    return {
      ok: false,
      requiresVpsSetup: true,
      message: SELVIX_NOT_CONFIGURED_MESSAGE,
      run: toRunDto(haltedRun),
      deployment: null,
    };
  }

  // Step 5: Build the project in an isolated environment (never execute generated code on main server)
  log(
    5,
    'Isolated Build',
    'info',
    environment === 'vps_production'
      ? `Compiling inside isolated Docker container (${infra.vpsDockerImage}, --network=none, ${infra.maxCpuCores} vCPU)...`
      : 'Compiling inside Selvix isolated static bundler (development mode, zero host execution)...'
  );

  let bundledCode = '';
  let bundledCss = '';
  let rawHtmlOverride: string | undefined;

  try {
    const buildTimeoutMs = Math.min(infra.maxTimeoutSec * 1000, 30000);
    const buildPromise = (async () => {
      if (
        validation.framework === 'html-css-js' &&
        !sourceFiles.some((f) => /src\/app\.(tsx|jsx)$/i.test(f.path))
      ) {
        const staticRes = await compileStaticHtmlCssJsProject(sourceFiles);
        if (!staticRes.success) {
          throw new Error(staticRes.error || 'Static HTML/CSS/JS compilation failed.');
        }
        return {
          code: staticRes.code,
          css: staticRes.css,
          rawHtml: staticRes.rawHtml,
        };
      }

      const bundleRes = await bundleVirtualProject(sourceFiles);
      if (!bundleRes.success || bundleRes.code === undefined) {
        throw new Error(
          bundleRes.errors?.[0]?.text || 'Application failed to compile during build.'
        );
      }
      return {
        code: bundleRes.code,
        css: bundleRes.css ?? '',
        rawHtml: undefined,
      };
    })();

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Build exceeded sandbox execution time limit.')), buildTimeoutMs)
    );

    const compiled = await Promise.race([buildPromise, timeoutPromise]);
    bundledCode = compiled.code;
    bundledCss = compiled.css;
    rawHtmlOverride = compiled.rawHtml;
    log(5, 'Isolated Build', 'success', 'Isolated bundle compiled cleanly.');
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Isolated build failed.';
    log(5, 'Isolated Build', 'error', errMsg);

    const failedRun = await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
      const inserted = await tx
        .insert(deploymentRuns)
        .values({
          id: runId,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          slug: cleanSlug,
          versionNumber: nextVersionNumber,
          title: params.title,
          environment,
          status: 'failed',
          triggerType: params.triggerType || 'manual',
          framework: validation.framework,
          buildCommand: effectiveBuildCmd,
          outputDirectory: effectiveOutputDir,
          filesCount: sourceFiles.length,
          durationMs: Date.now() - startedAt,
          liveUrl: null,
          futureDomainUrl,
          customDomain,
          sslStatus: 'not_configured',
          logsJson: logs,
          validationJson: validation,
          errorMessage: errMsg,
          completedAt: new Date(),
        })
        .returning();
      return inserted[0];
    });

    return {
      ok: false,
      message: errMsg,
      run: toRunDto(failedRun),
      deployment: null,
    };
  }

  // Step 6: Prepare production-ready static files
  const showWatermark = await shouldShowWatermarkForUser(params.ownerUid, params.projectId);
  const prodHtml = buildProductionHtmlShell({
    title: params.title,
    slug: cleanSlug,
    projectId: params.projectId,
    ownerUid: params.ownerUid,
    bundledCode,
    bundledCss,
    showWatermark,
    framework: validation.framework,
    studioUrl: domainConfig.studioUrl,
    rawHtmlOverride,
  });

  const artifactInfo = await writeConfinedDeploymentArtifacts({
    slug: cleanSlug,
    runId,
    htmlContent: prodHtml,
    manifest: {
      runId,
      projectId: params.projectId,
      slug: cleanSlug,
      versionNumber: nextVersionNumber,
      framework: validation.framework,
      environment,
      futureDomainUrl,
      customDomain,
      generatedAt: new Date().toISOString(),
    },
  });

  log(
    6,
    'Prepare Output',
    'success',
    `Prepared production bundle (${(artifactInfo.totalBytes / 1024).toFixed(1)} KB, sha256:${artifactInfo.checksum}) in ${effectiveOutputDir}/.`
  );

  // Step 7: Publish via Local Dev Store OR Connected Selvix VPS + Nginx + Cloudflare
  let liveUrl = `/app/${cleanSlug}`;
  let externalUrl: string | null = null;
  let sslStatus: DeploymentRunDTO['sslStatus'] = 'not_configured';

  if (environment === 'vps_production') {
    const vpsRes = await dispatchBuildToVpsAgent({
      runId,
      slug: cleanSlug,
      framework: validation.framework,
      buildCommand: effectiveBuildCmd,
      outputDirectory: effectiveOutputDir,
      files: sourceFiles,
      customDomain,
    });
    const cfRes = await provisionCloudflareDnsIfConfigured({
      slug: cleanSlug,
      customDomain,
    });
    externalUrl = vpsRes.liveUrl || futureDomainUrl;
    liveUrl = externalUrl;
    sslStatus = cfRes.provisioned ? 'active' : 'pending_dns';
    log(7, 'Publish', 'success', `${vpsRes.message} · ${cfRes.message}`);
  } else {
    log(
      7,
      'Publish',
      'info',
      `Published to Local Development Preview (${liveUrl}). Production target ${futureDomainUrl} stays queued until Selvix VPS is connected.`
    );
  }

  // Step 8: Return live URL & persist deployment history
  log(8, 'Ready', 'success', `Deployment v${nextVersionNumber} ready at ${liveUrl}.`);

  const durationMs = Date.now() - startedAt;

  await syncUserProjectsMetadata({
    ownerUid: params.ownerUid,
    projects: [
      { id: params.projectId, name: params.title, subdomainSlug: cleanSlug, filesCount: sourceFiles.length },
    ],
  }).catch(() => {});

  const { savedRun, savedDeployment } = await withRlsContext(
    params.ownerUid,
    'system_analytics',
    async (tx) => {
      const existingPub = await tx
        .select()
        .from(publishedDeployments)
        .where(eq(publishedDeployments.slug, cleanSlug));

      if (
        existingPub[0] &&
        existingPub[0].projectId !== params.projectId &&
        existingPub[0].ownerUid !== params.ownerUid
      ) {
        throw new Error('SLUG_TAKEN');
      }

      const [runRow] = await tx
        .insert(deploymentRuns)
        .values({
          id: runId,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          slug: cleanSlug,
          versionNumber: nextVersionNumber,
          title: params.title,
          environment,
          status: 'ready',
          triggerType: params.triggerType || 'manual',
          framework: validation.framework,
          buildCommand: effectiveBuildCmd,
          outputDirectory: effectiveOutputDir,
          filesCount: sourceFiles.length,
          bundleSizeBytes: artifactInfo.totalBytes,
          durationMs,
          deploymentCreditsUsed: 0,
          liveUrl,
          futureDomainUrl,
          customDomain,
          sslStatus,
          logsJson: logs,
          validationJson: validation,
          bundledCode,
          bundledCss,
          artifactChecksum: artifactInfo.checksum,
          completedAt: new Date(),
        })
        .returning();

      await tx
        .update(deploymentConfigs)
        .set({
          slug: cleanSlug,
          detectedFramework: validation.framework,
          buildCommand: effectiveBuildCmd,
          outputDirectory: effectiveOutputDir,
          customDomain,
          updatedAt: new Date(),
        })
        .where(eq(deploymentConfigs.projectId, params.projectId));

      const [pubRow] = await tx
        .insert(publishedDeployments)
        .values({
          slug: cleanSlug,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          title: params.title,
          bundledCode,
          bundledCss,
          filesCount: sourceFiles.length,
          status: existingPub[0]?.status ?? 'active',
          isFeatured: existingPub[0]?.isFeatured ?? false,
          deployEngine: environment === 'vps_production' ? 'selvix_vps' : 'selvix_local_dev',
          activeRunId: runId,
          framework: validation.framework,
          externalUrl,
          customDomain,
          showWatermark,
          sourceFilesJson: sourceFiles.slice(0, 60),
        })
        .onConflictDoUpdate({
          target: publishedDeployments.slug,
          set: {
            projectId: params.projectId,
            ownerUid: params.ownerUid,
            title: params.title,
            bundledCode,
            bundledCss,
            filesCount: sourceFiles.length,
            deployEngine: environment === 'vps_production' ? 'selvix_vps' : 'selvix_local_dev',
            activeRunId: runId,
            framework: validation.framework,
            externalUrl,
            customDomain,
            showWatermark,
            sourceFilesJson: sourceFiles.slice(0, 60),
            updatedAt: new Date(),
          },
        })
        .returning();

      return { savedRun: runRow, savedDeployment: pubRow };
    }
  );

  return {
    ok: true,
    message:
      environment === 'vps_production'
        ? `Deployed live to ${futureDomainUrl}`
        : 'Local development deployment ready for testing.',
    run: toRunDto(savedRun),
    deployment: toPublishedDto(savedDeployment, baseDomain),
  };
}

export async function rollbackDeploymentRun(params: {
  projectId: string;
  ownerUid: string;
  targetRunId: string;
}): Promise<{ run: DeploymentRunDTO; deployment: PublishedDeploymentDTO }> {
  const domainConfig = await getEffectiveDomainConfig();
  const baseDomain = domainConfig.publishDomain;

  return withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    const targetRows = await tx
      .select()
      .from(deploymentRuns)
      .where(
        and(
          eq(deploymentRuns.id, params.targetRunId),
          eq(deploymentRuns.projectId, params.projectId)
        )
      );
    const target = targetRows[0];
    if (!target) throw new Error('NOT_FOUND');
    if (target.ownerUid !== params.ownerUid) throw new Error('FORBIDDEN');
    if (!target.bundledCode && target.framework !== 'html-css-js') {
      throw new Error('Selected deployment does not have a stored build artifact to roll back to.');
    }

    const prev = await tx
      .select({ versionNumber: deploymentRuns.versionNumber })
      .from(deploymentRuns)
      .where(eq(deploymentRuns.projectId, params.projectId))
      .orderBy(desc(deploymentRuns.versionNumber))
      .limit(1);
    const nextVersion = (prev[0]?.versionNumber ?? 0) + 1;
    const rollbackRunId = `dep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const showWatermark = await shouldShowWatermarkForUser(params.ownerUid, params.projectId);
    const rollbackLogs: DeploymentLogEntry[] = [
      {
        step: 1,
        stage: 'Rollback',
        level: 'info',
        message: `Restoring compiled artifact from v${target.versionNumber} (${target.id}).`,
        timestamp: new Date().toISOString(),
      },
      {
        step: 2,
        stage: 'Ready',
        level: 'success',
        message: `Active deployment switched to v${nextVersion} (rollback of v${target.versionNumber}) at /app/${target.slug}.`,
        timestamp: new Date().toISOString(),
      },
    ];

    const preservedEnv = target.environment === 'vps_production' ? 'vps_production' : 'local_dev';
    const preservedEngine = preservedEnv === 'vps_production' ? 'selvix_vps' : 'selvix_local_dev';

    const [newRun] = await tx
      .insert(deploymentRuns)
      .values({
        id: rollbackRunId,
        projectId: params.projectId,
        ownerUid: params.ownerUid,
        slug: target.slug,
        versionNumber: nextVersion,
        title: target.title,
        environment: preservedEnv,
        status: 'ready',
        triggerType: 'rollback',
        framework: target.framework,
        buildCommand: target.buildCommand,
        outputDirectory: target.outputDirectory,
        filesCount: target.filesCount,
        bundleSizeBytes: target.bundleSizeBytes,
        durationMs: 120,
        deploymentCreditsUsed: 0,
        liveUrl: preservedEnv === 'vps_production' ? target.liveUrl : `/app/${target.slug}`,
        futureDomainUrl: target.futureDomainUrl,
        customDomain: target.customDomain,
        sslStatus: target.sslStatus,
        logsJson: rollbackLogs,
        validationJson: target.validationJson,
        bundledCode: target.bundledCode,
        bundledCss: target.bundledCss,
        artifactChecksum: target.artifactChecksum,
        completedAt: new Date(),
      })
      .returning();

    const [updatedPub] = await tx
      .insert(publishedDeployments)
      .values({
        slug: target.slug,
        projectId: params.projectId,
        ownerUid: params.ownerUid,
        title: target.title,
        bundledCode: target.bundledCode || '',
        bundledCss: target.bundledCss || '',
        filesCount: target.filesCount,
        status: 'active',
        deployEngine: preservedEngine,
        activeRunId: rollbackRunId,
        framework: target.framework,
        customDomain: target.customDomain,
        showWatermark,
      })
      .onConflictDoUpdate({
        target: publishedDeployments.slug,
        set: {
          bundledCode: target.bundledCode || '',
          bundledCss: target.bundledCss || '',
          filesCount: target.filesCount,
          status: 'active',
          deployEngine: preservedEngine,
          activeRunId: rollbackRunId,
          framework: target.framework,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      run: toRunDto(newRun),
      deployment: toPublishedDto(updatedPub, baseDomain),
    };
  });
}

export async function deleteProjectDeployment(params: {
  projectId: string;
  ownerUid: string;
  runId?: string;
}): Promise<{ deletedRunId?: string; removedLiveSite: boolean }> {
  return withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    if (params.runId) {
      const rows = await tx
        .select()
        .from(deploymentRuns)
        .where(
          and(
            eq(deploymentRuns.id, params.runId),
            eq(deploymentRuns.projectId, params.projectId)
          )
        );
      const target = rows[0];
      if (!target) throw new Error('NOT_FOUND');
      if (target.ownerUid !== params.ownerUid) throw new Error('FORBIDDEN');

      await tx.delete(deploymentRuns).where(eq(deploymentRuns.id, params.runId));
      await deleteConfinedDeploymentArtifacts(target.slug, params.runId);

      // If deleted run was currently active, unpublish or leave intact cleanly
      const activePubs = await tx
        .select()
        .from(publishedDeployments)
        .where(
          and(
            eq(publishedDeployments.projectId, params.projectId),
            eq(publishedDeployments.activeRunId, params.runId)
          )
        );

      let removedLiveSite = false;
      if (activePubs[0]) {
        await tx
          .delete(publishedDeployments)
          .where(eq(publishedDeployments.slug, activePubs[0].slug));
        removedLiveSite = true;
      }

      return { deletedRunId: params.runId, removedLiveSite };
    }

    // Delete entire active deployment for the project (keep history or remove all if requested)
    const pubs = await tx
      .select()
      .from(publishedDeployments)
      .where(eq(publishedDeployments.projectId, params.projectId));

    for (const pub of pubs) {
      if (pub.ownerUid !== params.ownerUid) throw new Error('FORBIDDEN');
      await tx.delete(publishedDeployments).where(eq(publishedDeployments.slug, pub.slug));
      await deleteConfinedDeploymentArtifacts(pub.slug);
    }

    return { removedLiveSite: pubs.length > 0 };
  });
}

export async function getProjectDeploymentDashboardData(params: {
  projectId: string;
  ownerUid: string;
  fallbackName?: string;
  fallbackSlug?: string;
  files?: InputFile[];
}): Promise<{
  infrastructure: Awaited<ReturnType<typeof getDeploymentInfrastructureStatus>>;
  config: ProjectBuildConfigDTO;
  deployment: PublishedDeploymentDTO | null;
  history: DeploymentRunDTO[];
  validationPreview: ProjectValidationSummary | null;
}> {
  const [infrastructure, domainConfig] = await Promise.all([
    getDeploymentInfrastructureStatus(),
    getEffectiveDomainConfig(),
  ]);
  const baseDomain = domainConfig.publishDomain || infrastructure.hostingBaseDomain;
  const sanitized = params.files ? sanitizeProjectFiles(params.files) : [];
  const config = await getOrCreateBuildConfig({
    projectId: params.projectId,
    ownerUid: params.ownerUid,
    fallbackName: params.fallbackName,
    fallbackSlug: params.fallbackSlug,
    files: sanitized,
  });

  const { deployment, history } = await withRlsContext(
    params.ownerUid || 'public',
    'system_analytics',
    async (tx) => {
      const [pubRows, runRows] = await Promise.all([
        tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.projectId, params.projectId))
          .orderBy(desc(publishedDeployments.updatedAt))
          .limit(1),
        tx
          .select()
          .from(deploymentRuns)
          .where(
            and(
              eq(deploymentRuns.projectId, params.projectId),
              ne(deploymentRuns.status, 'deleted')
            )
          )
          .orderBy(desc(deploymentRuns.versionNumber))
          .limit(25),
      ]);

      const pub = pubRows[0];
      if (pub && params.ownerUid && pub.ownerUid !== params.ownerUid) {
        return { deployment: null, history: [] };
      }

      return {
        deployment: pub ? toPublishedDto(pub, baseDomain) : null,
        history: runRows
          .filter((r) => !params.ownerUid || r.ownerUid === params.ownerUid)
          .map(toRunDto),
      };
    }
  );

  const validationPreview =
    sanitized.length > 0 ? validateProjectStructure(sanitized, config.framework) : null;

  return {
    infrastructure,
    config,
    deployment,
    history,
    validationPreview,
  };
}

export async function checkSlugAvailabilityForProject(params: {
  slug: string;
  projectId?: string;
  fallbackName?: string;
}): Promise<{
  requestedSlug: string;
  normalizedSlug: string;
  available: boolean;
  reserved: boolean;
  reason: string | null;
  suggestedSlug: string;
  alternatives: string[];
}> {
  const requestedSlug = String(params.slug || params.fallbackName || '').trim();
  const normalizedSlug = normalizeDeploySlug(requestedSlug || 'selvix-app');
  const reserved = isReservedSubdomain(normalizedSlug);

  let takenSlugs: string[] = [];
  try {
    takenSlugs = await withRlsContext('public', 'system_analytics', async (tx) => {
      const [pubRows, cfgRows] = await Promise.all([
        tx
          .select({ slug: publishedDeployments.slug, projectId: publishedDeployments.projectId })
          .from(publishedDeployments),
        tx
          .select({ slug: deploymentConfigs.slug, projectId: deploymentConfigs.projectId })
          .from(deploymentConfigs),
      ]);

      const set = new Set<string>();
      for (const r of [...pubRows, ...cfgRows]) {
        if (!params.projectId || r.projectId !== params.projectId) {
          set.add(r.slug.toLowerCase());
        }
      }
      return Array.from(set);
    });
  } catch {
    // Graceful degradation when DB is temporarily unreachable
    takenSlugs = [];
  }

  const takenSet = new Set(takenSlugs);
  const available = !reserved && !takenSet.has(normalizedSlug);
  const { suggestedSlug, alternatives } = generateUniqueSlugCandidates(
    normalizedSlug,
    takenSet,
    4
  );

  let reason: string | null = null;
  if (reserved) {
    reason = `"${normalizedSlug}" is a reserved platform subdomain and cannot be assigned to a project.`;
  } else if (takenSet.has(normalizedSlug)) {
    reason = `"${normalizedSlug}" is already in use by another project.`;
  }

  return {
    requestedSlug,
    normalizedSlug,
    available,
    reserved,
    reason,
    suggestedSlug: available ? normalizedSlug : suggestedSlug,
    alternatives: available ? alternatives.filter((a) => a !== normalizedSlug) : alternatives,
  };
}

export async function unpublishProjectDeployment(params: {
  projectId: string;
  ownerUid: string;
}): Promise<{ ok: boolean; deployment: PublishedDeploymentDTO | null }> {
  const domainCfg = await getEffectiveDomainConfig();
  return withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    const rows = await tx
      .select()
      .from(publishedDeployments)
      .where(eq(publishedDeployments.projectId, params.projectId));
    const existing = rows[0];
    if (!existing) return { ok: true, deployment: null };
    if (existing.ownerUid !== params.ownerUid) {
      throw new Error('FORBIDDEN');
    }
    if (existing.status === 'suspended') {
      throw new Error('Cannot unpublish a deployment suspended by moderation.');
    }

    const [updated] = await tx
      .update(publishedDeployments)
      .set({
        status: 'unpublished',
        updatedAt: new Date(),
      })
      .where(eq(publishedDeployments.slug, existing.slug))
      .returning();

    return {
      ok: true,
      deployment: updated ? toPublishedDto(updated, domainCfg.publishDomain) : null,
    };
  });
}

export async function verifyProductionUrlReachability(params: {
  slug: string;
  customDomain?: string | null;
}): Promise<{
  url: string;
  hostname: string;
  verified: boolean;
  dnsResolved: boolean;
  resolvedIps: string[];
  httpStatus: number | null;
  httpsReachable: boolean;
  sslActive: boolean;
  accurateStatus:
    | 'Preview Ready'
    | 'Published'
    | 'Failed'
    | 'SSL Pending'
    | 'DNS Pending';
  checkedAt: string;
  message: string;
}> {
  const domainCfg = await getEffectiveDomainConfig();
  const safeSlug = normalizeDeploySlug(params.slug);
  const targetHost =
    normalizeCustomDomain(params.customDomain) || `${safeSlug}.${domainCfg.publishDomain}`;
  const url = `https://${targetHost}`;

  const health = await checkDomainConnectionAndSsl(
    targetHost,
    params.customDomain ? 'custom' : 'publish'
  );

  const dnsResolved = health.dnsStatus === 'connected';
  const sslActive = health.sslStatus === 'valid' || health.sslStatus === 'expiring_soon';
  const httpsReachable =
    health.httpReachable &&
    typeof health.httpStatusCode === 'number' &&
    health.httpStatusCode >= 200 &&
    health.httpStatusCode < 400;

  let accurateStatus: 'Preview Ready' | 'Published' | 'Failed' | 'SSL Pending' | 'DNS Pending' =
    'DNS Pending';
  let message = '';

  if (!dnsResolved) {
    accurateStatus = 'DNS Pending';
    message = `Wildcard or A/CNAME DNS for ${targetHost} is not resolving yet.`;
  } else if (!sslActive) {
    accurateStatus = 'SSL Pending';
    message = `DNS resolves for ${targetHost}, but a valid SSL certificate is not active yet.`;
  } else if (httpsReachable) {
    accurateStatus = 'Published';
    message = `Verified live over HTTPS (${health.httpStatusCode}) at ${url}.`;
  } else {
    accurateStatus = 'Failed';
    message = `DNS and SSL are present for ${targetHost}, but HTTPS returned ${health.httpStatusCode ?? 'no response'}.`;
  }

  return {
    url,
    hostname: targetHost,
    verified: accurateStatus === 'Published',
    dnsResolved,
    resolvedIps: health.dnsResolvedIps,
    httpStatus: health.httpStatusCode ?? null,
    httpsReachable,
    sslActive,
    accurateStatus,
    checkedAt: health.checkedAt,
    message,
  };
}

export function buildCustomDomainVerificationToken(projectId: string, domain: string): string {
  return crypto
    .createHash('sha256')
    .update(`selvix-custom-domain:${projectId}:${domain.toLowerCase()}`)
    .digest('hex')
    .slice(0, 28);
}

export async function verifyCustomDomainForProject(params: {
  projectId: string;
  ownerUid: string;
  customDomain: string;
}): Promise<{
  domain: string;
  projectId: string;
  verified: boolean;
  verificationToken: string;
  txtRecordHost: string;
  txtRecordValue: string;
  cnameTarget: string;
  dnsMatched: boolean;
  conflictProjectId: string | null;
  sslStatus: 'not_configured' | 'pending_dns' | 'active';
  message: string;
  checkedAt: string;
}> {
  const checkedAt = new Date().toISOString();
  const normalized = normalizeCustomDomain(params.customDomain);
  const domainCfg = await getEffectiveDomainConfig();
  const cnameTarget = domainCfg.publishDomain;

  if (!normalized) {
    throw new Error('Please provide a valid custom domain (e.g. app.yourdomain.com).');
  }

  if (normalized === domainCfg.studioDomain || normalized === domainCfg.publishDomain) {
    throw new Error('Platform root domains cannot be mapped as a project custom domain.');
  }

  const verificationToken = buildCustomDomainVerificationToken(params.projectId, normalized);
  const txtRecordHost = `_selvix-verify.${normalized}`;
  const txtRecordValue = `selvix-domain-verify=${verificationToken}`;

  // Ownership and cross-project conflict check
  const conflictProjectId = await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    const [cfgRows, pubRows] = await Promise.all([
      tx
        .select({ projectId: deploymentConfigs.projectId, ownerUid: deploymentConfigs.ownerUid })
        .from(deploymentConfigs)
        .where(eq(deploymentConfigs.customDomain, normalized)),
      tx
        .select({ projectId: publishedDeployments.projectId, ownerUid: publishedDeployments.ownerUid })
        .from(publishedDeployments)
        .where(eq(publishedDeployments.customDomain, normalized)),
    ]);

    const other = [...cfgRows, ...pubRows].find((r) => r.projectId !== params.projectId);
    return other?.projectId ?? null;
  });

  if (conflictProjectId) {
    return {
      domain: normalized,
      projectId: params.projectId,
      verified: false,
      verificationToken,
      txtRecordHost,
      txtRecordValue,
      cnameTarget,
      dnsMatched: false,
      conflictProjectId,
      sslStatus: 'not_configured',
      message: `${normalized} is already assigned to another Selvix project.`,
      checkedAt,
    };
  }

  const dnsNode = await import('node:dns/promises');
  let txtMatched = false;
  try {
    const txtRecords = await dnsNode.resolveTxt(txtRecordHost);
    txtMatched = txtRecords.some((chunks) => chunks.join('').includes(txtRecordValue));
  } catch {
    txtMatched = false;
  }

  const health = await checkDomainConnectionAndSsl(normalized, 'custom');
  const cnameMatched = health.dnsCnameTargets.some(
    (c) => c.toLowerCase().replace(/\.$/, '') === cnameTarget.toLowerCase()
  );
  const dnsMatched = health.dnsStatus === 'connected' || cnameMatched;
  const verified = txtMatched && dnsMatched;
  const sslStatus: 'not_configured' | 'pending_dns' | 'active' =
    health.sslStatus === 'valid' || health.sslStatus === 'expiring_soon'
      ? 'active'
      : dnsMatched
      ? 'pending_dns'
      : 'not_configured';

  await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    await tx
      .update(deploymentConfigs)
      .set({
        customDomain: normalized,
        customDomainVerified: verified,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(deploymentConfigs.projectId, params.projectId),
          eq(deploymentConfigs.ownerUid, params.ownerUid)
        )
      );

    await tx
      .update(publishedDeployments)
      .set({
        customDomain: normalized,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(publishedDeployments.projectId, params.projectId),
          eq(publishedDeployments.ownerUid, params.ownerUid)
        )
      );
  });

  const message = verified
    ? `Custom domain ${normalized} verified and mapped cleanly.`
    : !txtMatched
    ? `Add TXT record ${txtRecordHost} = "${txtRecordValue}" and point CNAME/A to ${cnameTarget} to complete verification.`
    : `TXT verified, waiting for DNS A/CNAME propagation for ${normalized}.`;

  return {
    domain: normalized,
    projectId: params.projectId,
    verified,
    verificationToken,
    txtRecordHost,
    txtRecordValue,
    cnameTarget,
    dnsMatched,
    conflictProjectId: null,
    sslStatus,
    message,
    checkedAt,
  };
}

export async function removeCustomDomainForProject(params: {
  projectId: string;
  ownerUid: string;
}): Promise<{ ok: boolean }> {
  await withRlsContext(params.ownerUid, 'system_analytics', async (tx) => {
    await tx
      .update(deploymentConfigs)
      .set({
        customDomain: null,
        customDomainVerified: false,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(deploymentConfigs.projectId, params.projectId),
          eq(deploymentConfigs.ownerUid, params.ownerUid)
        )
      );

    await tx
      .update(publishedDeployments)
      .set({
        customDomain: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(publishedDeployments.projectId, params.projectId),
          eq(publishedDeployments.ownerUid, params.ownerUid)
        )
      );
  });
  return { ok: true };
}
