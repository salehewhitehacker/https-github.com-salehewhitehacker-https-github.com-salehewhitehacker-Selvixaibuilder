import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { hostingInfrastructure } from '../../../db/schema.ts';
import { getEnvDomainDefaults, normalizeDomainHost } from '../../../shared/config/domainConfig.ts';
import type { DeploymentInfrastructureStatusDTO } from '../../../shared/types/models.ts';
import { decryptSecret, encryptSecret, maskApiKey } from '../admin/cryptoSecurity.ts';

export const SELVIX_NOT_CONFIGURED_MESSAGE =
  'Preview Deployment Mode is active. No VPS, Docker, or Cloudflare credentials are required during development—future VPS and custom-domain support remains ready.';

export const LOCAL_ARTIFACTS_ROOT = path.resolve('/tmp', 'selvix-deployments');

export const DEPLOYMENT_LIMITS = {
  maxCpuCores: '1.0',
  maxMemoryMb: 512,
  maxBuildTimeoutSec: 60,
  maxFilesPerDeploy: 120,
  maxBundleMb: 10,
};

let infraSeeded = false;

export async function ensureHostingInfrastructureSeeded(): Promise<void> {
  if (infraSeeded) return;
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx
        .insert(hostingInfrastructure)
        .values({
          id: 'default',
          vpsHostingEnabled: false,
          vpsHost: process.env.SELVIX_VPS_HOST?.trim() || null,
          vpsAgentUrl: process.env.SELVIX_VPS_AGENT_URL?.trim() || null,
          vpsDockerImage: process.env.SELVIX_VPS_DOCKER_IMAGE?.trim() || 'node:22-alpine',
          cloudflareZoneId: process.env.CLOUDFLARE_ZONE_ID?.trim() || null,
          hostingBaseDomain: getEnvDomainDefaults().publishDomain,
          nginxAutoReload: true,
          maxCpuCores: DEPLOYMENT_LIMITS.maxCpuCores,
          maxMemoryMb: DEPLOYMENT_LIMITS.maxMemoryMb,
          maxTimeoutSec: DEPLOYMENT_LIMITS.maxBuildTimeoutSec,
          updatedBy: 'system',
        })
        .onConflictDoNothing({ target: hostingInfrastructure.id });
    });
    infraSeeded = true;
  } catch {
    // Non-fatal fallback to env/defaults if DB is temporarily unavailable
  }
}

export async function getDecryptedHostingInfrastructure(): Promise<{
  vpsHostingEnabled: boolean;
  vpsHost: string;
  vpsAgentUrl: string;
  vpsAgentSecret: string;
  vpsDockerImage: string;
  cloudflareToken: string;
  cloudflareZoneId: string;
  hostingBaseDomain: string;
  nginxAutoReload: boolean;
  maxCpuCores: string;
  maxMemoryMb: number;
  maxTimeoutSec: number;
  updatedBy: string | null;
  updatedAt: string | null;
  keySources: { vpsAgentSecret: 'database' | 'env' | 'none'; cloudflareToken: 'database' | 'env' | 'none' };
}> {
  await ensureHostingInfrastructureSeeded();
  try {
    return await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(hostingInfrastructure)
        .where(eq(hostingInfrastructure.id, 'default'));
      const row = rows[0];

      const dbSecret = row?.vpsAgentSecretEncrypted
        ? decryptSecret(row.vpsAgentSecretEncrypted) ?? ''
        : '';
      const envSecret = process.env.SELVIX_VPS_AGENT_SECRET?.trim() || '';
      const vpsAgentSecret = dbSecret || envSecret;

      const dbCf = row?.cloudflareTokenEncrypted
        ? decryptSecret(row.cloudflareTokenEncrypted) ?? ''
        : '';
      const envCf = process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
      const cloudflareToken = dbCf || envCf;

      const hostingBaseDomain =
        normalizeDomainHost(row?.hostingBaseDomain) ||
        getEnvDomainDefaults().publishDomain;

      return {
        vpsHostingEnabled: row?.vpsHostingEnabled ?? false,
        vpsHost: row?.vpsHost?.trim() || process.env.SELVIX_VPS_HOST?.trim() || '',
        vpsAgentUrl: row?.vpsAgentUrl?.trim() || process.env.SELVIX_VPS_AGENT_URL?.trim() || '',
        vpsAgentSecret,
        vpsDockerImage:
          row?.vpsDockerImage?.trim() ||
          process.env.SELVIX_VPS_DOCKER_IMAGE?.trim() ||
          'node:22-alpine',
        cloudflareToken,
        cloudflareZoneId:
          row?.cloudflareZoneId?.trim() || process.env.CLOUDFLARE_ZONE_ID?.trim() || '',
        hostingBaseDomain,
        nginxAutoReload: row?.nginxAutoReload ?? true,
        maxCpuCores: row?.maxCpuCores || DEPLOYMENT_LIMITS.maxCpuCores,
        maxMemoryMb: row?.maxMemoryMb || DEPLOYMENT_LIMITS.maxMemoryMb,
        maxTimeoutSec: row?.maxTimeoutSec || DEPLOYMENT_LIMITS.maxBuildTimeoutSec,
        updatedBy: row?.updatedBy ?? null,
        updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
        keySources: {
          vpsAgentSecret: dbSecret ? 'database' : envSecret ? 'env' : 'none',
          cloudflareToken: dbCf ? 'database' : envCf ? 'env' : 'none',
        },
      };
    });
  } catch {
    const envSecret = process.env.SELVIX_VPS_AGENT_SECRET?.trim() || '';
    const envCf = process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
    return {
      vpsHostingEnabled: false,
      vpsHost: process.env.SELVIX_VPS_HOST?.trim() || '',
      vpsAgentUrl: process.env.SELVIX_VPS_AGENT_URL?.trim() || '',
      vpsAgentSecret: envSecret,
      vpsDockerImage: process.env.SELVIX_VPS_DOCKER_IMAGE?.trim() || 'node:22-alpine',
      cloudflareToken: envCf,
      cloudflareZoneId: process.env.CLOUDFLARE_ZONE_ID?.trim() || '',
      hostingBaseDomain: getEnvDomainDefaults().publishDomain,
      nginxAutoReload: true,
      maxCpuCores: DEPLOYMENT_LIMITS.maxCpuCores,
      maxMemoryMb: DEPLOYMENT_LIMITS.maxMemoryMb,
      maxTimeoutSec: DEPLOYMENT_LIMITS.maxBuildTimeoutSec,
      updatedBy: null,
      updatedAt: null,
      keySources: {
        vpsAgentSecret: envSecret ? 'env' : 'none',
        cloudflareToken: envCf ? 'env' : 'none',
      },
    };
  }
}

export async function getAdminHostingSummary() {
  const cfg = await getDecryptedHostingInfrastructure();
  return {
    vpsHostingEnabled: cfg.vpsHostingEnabled,
    vpsHost: cfg.vpsHost,
    vpsAgentUrl: cfg.vpsAgentUrl,
    hasVpsAgentSecret: Boolean(cfg.vpsAgentSecret),
    maskedVpsAgentSecret: maskApiKey(cfg.vpsAgentSecret),
    vpsDockerImage: cfg.vpsDockerImage,
    hasCloudflareToken: Boolean(cfg.cloudflareToken),
    maskedCloudflareToken: maskApiKey(cfg.cloudflareToken),
    cloudflareZoneId: cfg.cloudflareZoneId,
    hostingBaseDomain: cfg.hostingBaseDomain,
    keySources: cfg.keySources,
    updatedBy: cfg.updatedBy,
    updatedAt: cfg.updatedAt,
  };
}

export async function saveAdminHostingInfrastructure(params: {
  actorUid: string;
  actorEmail: string;
  body: Record<string, unknown>;
}) {
  await ensureHostingInfrastructureSeeded();
  await withRlsContext(params.actorUid, 'super_admin', async (tx) => {
    const rows = await tx
      .select()
      .from(hostingInfrastructure)
      .where(eq(hostingInfrastructure.id, 'default'));
    const existing = rows[0];

    const maybeEncrypt = (
      incoming: unknown,
      clearFlag: unknown,
      currentEncrypted: string | null | undefined
    ) => {
      if (clearFlag === true) return null;
      if (typeof incoming === 'string' && incoming.trim()) {
        return encryptSecret(incoming.trim());
      }
      return currentEncrypted ?? null;
    };

    const fallbackPublish = getEnvDomainDefaults().publishDomain;
    const nextBaseDomain =
      typeof params.body.hostingBaseDomain === 'string' && params.body.hostingBaseDomain.trim()
        ? normalizeDomainHost(params.body.hostingBaseDomain) || fallbackPublish
        : existing?.hostingBaseDomain ?? fallbackPublish;

    await tx
      .update(hostingInfrastructure)
      .set({
        vpsHostingEnabled:
          typeof params.body.vpsHostingEnabled === 'boolean'
            ? params.body.vpsHostingEnabled
            : existing?.vpsHostingEnabled ?? false,
        vpsHost:
          typeof params.body.vpsHost === 'string'
            ? params.body.vpsHost.trim().slice(0, 160) || null
            : existing?.vpsHost ?? null,
        vpsAgentUrl:
          typeof params.body.vpsAgentUrl === 'string'
            ? params.body.vpsAgentUrl.trim().slice(0, 240) || null
            : existing?.vpsAgentUrl ?? null,
        vpsAgentSecretEncrypted: maybeEncrypt(
          params.body.vpsAgentSecret,
          params.body.clearVpsAgentSecret,
          existing?.vpsAgentSecretEncrypted
        ),
        vpsDockerImage:
          typeof params.body.vpsDockerImage === 'string' && params.body.vpsDockerImage.trim()
            ? params.body.vpsDockerImage.trim().slice(0, 120)
            : existing?.vpsDockerImage ?? 'node:22-alpine',
        cloudflareTokenEncrypted: maybeEncrypt(
          params.body.cloudflareToken,
          params.body.clearCloudflareToken,
          existing?.cloudflareTokenEncrypted
        ),
        cloudflareZoneId:
          typeof params.body.cloudflareZoneId === 'string'
            ? params.body.cloudflareZoneId.trim().slice(0, 120) || null
            : existing?.cloudflareZoneId ?? null,
        hostingBaseDomain: nextBaseDomain,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .where(eq(hostingInfrastructure.id, 'default'));
  });
}

export async function getDeploymentInfrastructureStatus(): Promise<DeploymentInfrastructureStatusDTO> {
  const infra = await getDecryptedHostingInfrastructure();
  const vpsConfigured = Boolean(
    infra.vpsHostingEnabled && infra.vpsAgentUrl && infra.vpsAgentSecret
  );
  const cloudflareConfigured = Boolean(infra.cloudflareToken && infra.cloudflareZoneId);

  return {
    vpsConfigured,
    vpsHostingEnabled: infra.vpsHostingEnabled,
    cloudflareConfigured,
    dockerSandboxReady: vpsConfigured,
    nginxTemplatesReady: true,
    hostingBaseDomain: infra.hostingBaseDomain || getEnvDomainDefaults().publishDomain,
    mode: vpsConfigured ? 'vps_production' : 'local_development',
    noticeMessage: vpsConfigured
      ? `Connected to Selvix VPS node (${infra.vpsHost || 'configured'}) for *.${infra.hostingBaseDomain} deployments.`
      : SELVIX_NOT_CONFIGURED_MESSAGE,
    limits: {
      maxCpuCores: infra.maxCpuCores,
      maxMemoryMb: infra.maxMemoryMb,
      maxBuildTimeoutSec: infra.maxTimeoutSec,
      maxFilesPerDeploy: DEPLOYMENT_LIMITS.maxFilesPerDeploy,
      maxBundleMb: DEPLOYMENT_LIMITS.maxBundleMb,
    },
    supportedFrameworks: [
      { id: 'react-vite', label: 'React + Vite', defaultOutputDir: 'dist' },
      { id: 'react', label: 'React SPA', defaultOutputDir: 'dist' },
      { id: 'vite', label: 'Vite Web App', defaultOutputDir: 'dist' },
      { id: 'html-css-js', label: 'HTML / CSS / JS', defaultOutputDir: '.' },
    ],
  };
}

export const RESERVED_SUBDOMAINS = new Set([
  'builder',
  'www',
  'api',
  'admin',
  'app',
  'apps',
  'auth',
  'login',
  'signup',
  'register',
  'oauth',
  'mail',
  'webmail',
  'smtp',
  'imap',
  'pop',
  'static',
  'assets',
  'cdn',
  'media',
  'uploads',
  'docs',
  'status',
  'blog',
  'support',
  'help',
  'billing',
  'pay',
  'payments',
  'checkout',
  'webhook',
  'webhooks',
  'staging',
  'stage',
  'dev',
  'development',
  'preview',
  'test',
  'testing',
  'sandbox',
  'supabase',
  'db',
  'database',
  'postgres',
  'redis',
  'ftp',
  'sftp',
  'ssh',
  'ns1',
  'ns2',
  'ns3',
  'dns',
  'mx',
  'dashboard',
  'console',
  'portal',
  'studio',
  'selvix',
  'root',
  'system',
  'internal',
  'localhost',
]);

export function normalizeDeploySlug(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `selvix-app-${Date.now().toString(36)}`;
}

export function isReservedSubdomain(slug: string): boolean {
  const normalized = slug.toLowerCase().trim();
  return RESERVED_SUBDOMAINS.has(normalized);
}

export function generateUniqueSlugCandidates(
  baseRaw: string,
  takenSlugs: Iterable<string>,
  count = 4
): { suggestedSlug: string; alternatives: string[] } {
  const taken = new Set(Array.from(takenSlugs, (s) => s.toLowerCase().trim()));
  let base = normalizeDeploySlug(baseRaw).slice(0, 38).replace(/-+$/g, '');
  if (!base || isReservedSubdomain(base)) {
    base = base ? `${base}-app` : 'selvix-app';
  }

  const results: string[] = [];
  const tryPush = (candidate: string) => {
    const clean = candidate.slice(0, 48).replace(/-+$/g, '');
    if (!clean || isReservedSubdomain(clean) || taken.has(clean) || results.includes(clean)) {
      return;
    }
    results.push(clean);
  };

  tryPush(base);
  const suffixes = ['app', 'web', 'live', 'site', 'hq', 'studio', '2', '3', '4', '5'];
  for (const sfx of suffixes) {
    if (results.length >= count) break;
    tryPush(`${base}-${sfx}`);
  }
  let counter = 2;
  while (results.length < count && counter < 200) {
    tryPush(`${base}-${counter}`);
    counter += 1;
  }
  if (results.length === 0) {
    const fallback = `${base}-${crypto.randomBytes(2).toString('hex')}`;
    results.push(fallback);
  }

  return {
    suggestedSlug: results[0],
    alternatives: results.slice(1, count),
  };
}

export function validateIncomingHostname(rawHost?: string | null): string | null {
  if (!rawHost || typeof rawHost !== 'string') return null;
  const first = rawHost.split(',')[0]?.trim().toLowerCase() || '';
  if (!first) return null;
  // Reject path characters, control chars, whitespace, wildcards, credentials
  if (/[\s/\\@?#*]/.test(first) || /[^\x21-\x7e]/.test(first)) return null;
  // Strip IPv4 port safely (leave bracketed IPv6 rejected since not a project domain)
  if (first.startsWith('[')) return null;
  const hostOnly = first.split(':')[0]?.replace(/\.+$/, '') || '';
  if (!hostOnly || hostOnly.length > 253) return null;
  if (hostOnly.includes('..') || hostOnly.startsWith('-') || hostOnly.endsWith('-')) return null;
  const hostRegex = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;
  return hostRegex.test(hostOnly) ? hostOnly : null;
}

export function extractProjectSubdomain(
  rawHost: string | null | undefined,
  baseDomain: string
): string | null {
  const host = validateIncomingHostname(rawHost);
  const base = normalizeDomainHost(baseDomain);
  if (!host || !base) return null;
  const suffix = `.${base}`;
  if (!host.endsWith(suffix)) return null;
  const label = host.slice(0, host.length - suffix.length);
  // Single-level subdomain only (reject nested a.b.selvixtech.online)
  if (!label || label.includes('.')) return null;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(label)) return null;
  if (isReservedSubdomain(label)) return null;
  return label;
}

export function normalizeCustomDomain(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  if (!cleaned) return null;
  const domainRegex = /^(?=.{3,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
  return domainRegex.test(cleaned) ? cleaned : null;
}

export function resolveConfinedArtifactDir(slug: string, runId?: string): string {
  const safeSlug = normalizeDeploySlug(slug);
  const safeRun = runId ? runId.replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const target = safeRun
    ? path.resolve(LOCAL_ARTIFACTS_ROOT, safeSlug, safeRun)
    : path.resolve(LOCAL_ARTIFACTS_ROOT, safeSlug);

  if (!target.startsWith(LOCAL_ARTIFACTS_ROOT + path.sep)) {
    throw new Error('Invalid deployment artifact directory path.');
  }
  return target;
}

export async function writeConfinedDeploymentArtifacts(params: {
  slug: string;
  runId: string;
  htmlContent: string;
  manifest: Record<string, unknown>;
}): Promise<{ artifactDir: string; checksum: string; totalBytes: number }> {
  await fs.mkdir(LOCAL_ARTIFACTS_ROOT, { recursive: true });
  const artifactDir = resolveConfinedArtifactDir(params.slug, params.runId);
  await fs.mkdir(artifactDir, { recursive: true });

  const indexPath = path.resolve(artifactDir, 'index.html');
  const manifestPath = path.resolve(artifactDir, 'selvix-build.json');
  if (
    !indexPath.startsWith(artifactDir + path.sep) ||
    !manifestPath.startsWith(artifactDir + path.sep)
  ) {
    throw new Error('Blocked unsafe artifact output path.');
  }

  const manifestJson = JSON.stringify(params.manifest, null, 2);
  await Promise.all([
    fs.writeFile(indexPath, params.htmlContent, 'utf8'),
    fs.writeFile(manifestPath, manifestJson, 'utf8'),
  ]);

  const checksum = crypto.createHash('sha256').update(params.htmlContent, 'utf8').digest('hex').slice(0, 16);
  const totalBytes = Buffer.byteLength(params.htmlContent, 'utf8');
  return { artifactDir, checksum, totalBytes };
}

export async function deleteConfinedDeploymentArtifacts(slug: string, runId?: string): Promise<void> {
  try {
    const targetDir = resolveConfinedArtifactDir(slug, runId);
    await fs.rm(targetDir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup for local temp artifact files
  }
}

export function generateDockerSandboxSpec(params: {
  slug: string;
  dockerImage?: string;
  cpuCores?: string;
  memoryMb?: number;
  timeoutSec?: number;
  buildCommand?: string;
}): {
  dockerfile: string;
  dockerRunCommand: string;
} {
  const safeSlug = normalizeDeploySlug(params.slug);
  const image = (params.dockerImage || 'node:22-alpine').replace(/[^a-zA-Z0-9._:/-]/g, '');
  const cpu = params.cpuCores || DEPLOYMENT_LIMITS.maxCpuCores;
  const mem = params.memoryMb || DEPLOYMENT_LIMITS.maxMemoryMb;
  const timeout = params.timeoutSec || DEPLOYMENT_LIMITS.maxBuildTimeoutSec;
  const buildCmd = params.buildCommand || 'npm run build';

  const dockerfile = [
    `FROM ${image}`,
    `RUN addgroup -S selvix && adduser -S selvix -G selvix`,
    `WORKDIR /workspace`,
    `COPY --chown=selvix:selvix package*.json ./`,
    `USER selvix`,
    `RUN npm ci --ignore-scripts --no-audit --no-fund`,
    `COPY --chown=selvix:selvix . .`,
    `RUN ${buildCmd}`,
  ].join('\n');

  const dockerRunCommand = [
    `timeout ${timeout}s docker run --rm`,
    `--name selvix-build-${safeSlug}`,
    `--cpus="${cpu}"`,
    `--memory="${mem}m"`,
    `--pids-limit=64`,
    `--network=none`,
    `--read-only`,
    `--tmpfs /tmp:rw,noexec,nosuid,size=128m`,
    `--cap-drop=ALL`,
    `--security-opt=no-new-privileges`,
    `selvix-builder:${safeSlug}`,
  ].join(' ');

  return { dockerfile, dockerRunCommand };
}

export function generateNginxServerBlock(params: {
  slug: string;
  baseDomain?: string;
  customDomain?: string | null;
}): string {
  const safeSlug = normalizeDeploySlug(params.slug);
  const baseDomain = normalizeDomainHost(params.baseDomain) || getEnvDomainDefaults().publishDomain;
  const custom = normalizeCustomDomain(params.customDomain);
  const serverNames = custom
    ? `${safeSlug}.${baseDomain} ${custom}`
    : `${safeSlug}.${baseDomain}`;

  return [
    `server {`,
    `    listen 80;`,
    `    listen 443 ssl http2;`,
    `    server_name ${serverNames};`,
    ``,
    `    root /var/www/selvix-deployments/${safeSlug}/dist;`,
    `    index index.html;`,
    ``,
    `    ssl_certificate /etc/letsencrypt/live/${safeSlug}.${baseDomain}/fullchain.pem;`,
    `    ssl_certificate_key /etc/letsencrypt/live/${safeSlug}.${baseDomain}/privkey.pem;`,
    ``,
    `    add_header X-Frame-Options "SAMEORIGIN" always;`,
    `    add_header X-Content-Type-Options "nosniff" always;`,
    `    add_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
    ``,
    `    gzip on;`,
    `    gzip_types text/plain text/css application/javascript application/json image/svg+xml;`,
    ``,
    `    location / {`,
    `        try_files $uri $uri/ /index.html;`,
    `    }`,
    `}`,
  ].join('\n');
}

export function isAllowedVpsAgentUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata SSRF targets and loopback
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function provisionCloudflareDnsIfConfigured(params: {
  slug: string;
  customDomain?: string | null;
}): Promise<{ provisioned: boolean; message: string; dnsRecordTarget: string }> {
  const infra = await getDecryptedHostingInfrastructure();
  const baseDomain = infra.hostingBaseDomain || getEnvDomainDefaults().publishDomain;
  const safeSlug = normalizeDeploySlug(params.slug);
  const fqdn = `${safeSlug}.${baseDomain}`;

  if (!infra.vpsHostingEnabled || !infra.cloudflareToken || !infra.cloudflareZoneId || !infra.vpsHost) {
    return {
      provisioned: false,
      dnsRecordTarget: fqdn,
      message: SELVIX_NOT_CONFIGURED_MESSAGE,
    };
  }

  // Real Cloudflare API integration ready for when VPS + Cloudflare Zone are configured
  const cfRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(infra.cloudflareZoneId)}/dns_records`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${infra.cloudflareToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'A',
        name: fqdn,
        content: infra.vpsHost,
        ttl: 1,
        proxied: true,
        comment: `Selvix AI Builder deployment (${safeSlug})`,
      }),
    }
  );

  if (!cfRes.ok) {
    const data = (await cfRes.json().catch(() => ({}))) as { errors?: Array<{ message?: string }> };
    throw new Error(
      data.errors?.[0]?.message || `Cloudflare DNS provisioning returned HTTP ${cfRes.status}.`
    );
  }

  return {
    provisioned: true,
    dnsRecordTarget: fqdn,
    message: `Cloudflare DNS & Full SSL provisioned for ${fqdn}.`,
  };
}

export async function dispatchBuildToVpsAgent(params: {
  runId: string;
  slug: string;
  framework: string;
  buildCommand: string;
  outputDirectory: string;
  files: Array<{ path: string; content: string }>;
  customDomain?: string | null;
}): Promise<{ ok: boolean; liveUrl?: string; message: string }> {
  const infra = await getDecryptedHostingInfrastructure();
  if (!infra.vpsHostingEnabled || !infra.vpsAgentUrl || !infra.vpsAgentSecret) {
    return {
      ok: false,
      message: SELVIX_NOT_CONFIGURED_MESSAGE,
    };
  }

  if (!isAllowedVpsAgentUrl(infra.vpsAgentUrl)) {
    throw new Error(
      'VPS Build Agent URL must be a valid public HTTPS endpoint (private/loopback endpoints are blocked).'
    );
  }

  const endpoint = `${infra.vpsAgentUrl.replace(/\/+$/, '')}/api/v1/builds`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${infra.vpsAgentSecret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      runId: params.runId,
      slug: params.slug,
      framework: params.framework,
      buildCommand: params.buildCommand,
      outputDirectory: params.outputDirectory,
      dockerImage: infra.vpsDockerImage,
      limits: {
        cpus: infra.maxCpuCores,
        memoryMb: infra.maxMemoryMb,
        timeoutSec: infra.maxTimeoutSec,
      },
      nginxConfig: generateNginxServerBlock({
        slug: params.slug,
        baseDomain: infra.hostingBaseDomain,
        customDomain: params.customDomain,
      }),
      files: params.files,
    }),
  });

  if (!response.ok) {
    const errData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || `Selvix VPS agent rejected build (${response.status}).`);
  }

  const data = (await response.json().catch(() => ({}))) as { liveUrl?: string };
  return {
    ok: true,
    liveUrl: data.liveUrl || `https://${params.slug}.${infra.hostingBaseDomain}`,
    message: `Deployed to Selvix VPS node at https://${params.slug}.${infra.hostingBaseDomain}`,
  };
}
