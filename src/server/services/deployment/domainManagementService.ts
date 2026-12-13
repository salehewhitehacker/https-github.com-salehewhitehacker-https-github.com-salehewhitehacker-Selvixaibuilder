import crypto from 'crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { hostingInfrastructure, platformIntegrations } from '../../../db/schema.ts';
import {
  getEnvDomainDefaults,
  isValidFqdn,
  normalizeDomainHost,
} from '../../../shared/config/domainConfig.ts';
import type {
  AdminDomainManagementDTO,
  DnsInstructionRecord,
  DomainConfigDTO,
  DomainHealthCheckDTO,
} from '../../../shared/types/models.ts';

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  const ipv4Parts = clean.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d+$/.test(p))) {
    const [a, b] = ipv4Parts.map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

export function validateConfigurableDomain(raw?: string | null): {
  valid: boolean;
  domain: string;
  error?: string;
} {
  const cleaned = normalizeDomainHost(raw);
  if (!cleaned) {
    return { valid: false, domain: '', error: 'Please enter a valid domain name.' };
  }
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    net.isIP(cleaned) !== 0
  ) {
    return {
      valid: false,
      domain: cleaned,
      error: 'Domain must be a valid public domain name (not an IP address or localhost).',
    };
  }
  if (!isValidFqdn(cleaned)) {
    return {
      valid: false,
      domain: cleaned,
      error: `Invalid domain format "${cleaned}". Example: example.com or studio.example.com.`,
    };
  }
  return { valid: true, domain: cleaned };
}

export async function getEffectiveDomainConfig(): Promise<DomainConfigDTO> {
  const envDefaults = getEnvDomainDefaults();
  try {
    return await withRlsContext('public', 'public', async (tx) => {
      const [intRows, infraRows] = await Promise.all([
        tx.select().from(platformIntegrations).where(eq(platformIntegrations.id, 'default')),
        tx.select().from(hostingInfrastructure).where(eq(hostingInfrastructure.id, 'default')),
      ]);
      const intRow = intRows[0];
      const infraRow = infraRows[0];

      const rawStudio = normalizeDomainHost(intRow?.primaryDomain);
      const studioDomain = isValidFqdn(rawStudio) ? rawStudio : envDefaults.studioDomain;

      const rawPublish =
        normalizeDomainHost(infraRow?.hostingBaseDomain) ||
        normalizeDomainHost(intRow?.wildcardDomain);
      const publishDomain = isValidFqdn(rawPublish) ? rawPublish : envDefaults.publishDomain;

      const rawEmail = intRow?.supportEmail?.trim().toLowerCase();
      const supportEmail =
        rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
          ? rawEmail
          : `support@${studioDomain}`;

      const latestUpdatedAt =
        infraRow?.updatedAt && (!intRow?.updatedAt || infraRow.updatedAt > intRow.updatedAt)
          ? infraRow.updatedAt
          : intRow?.updatedAt ?? null;

      return {
        studioDomain,
        publishDomain,
        supportEmail,
        studioUrl: `https://${studioDomain}`,
        publishBaseUrl: `https://${publishDomain}`,
        updatedBy: intRow?.updatedBy ?? infraRow?.updatedBy ?? null,
        updatedAt: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
      };
    });
  } catch {
    return envDefaults;
  }
}

function getAppHostTarget(): string {
  const rawAppUrl = process.env.APP_URL?.trim() || '';
  try {
    if (rawAppUrl && rawAppUrl !== 'MY_APP_URL') {
      const parsed = new URL(rawAppUrl);
      if (parsed.hostname && !isPrivateOrReservedIp(parsed.hostname)) {
        return parsed.hostname;
      }
    }
  } catch {
    // Fallback below
  }
  return 'YOUR_SERVER_IP_OR_HOST';
}

function extractApexAndHost(domain: string): { hostLabel: string; apexDomain: string } {
  const parts = domain.split('.');
  if (parts.length <= 2) {
    return { hostLabel: '@', apexDomain: domain };
  }
  return {
    hostLabel: parts.slice(0, parts.length - 2).join('.'),
    apexDomain: parts.slice(-2).join('.'),
  };
}

export async function buildDnsInstructions(config: DomainConfigDTO): Promise<{
  dnsInstructions: DnsInstructionRecord[];
  appHostTarget: string;
  vpsHostTarget: string;
}> {
  const appHostTarget = getAppHostTarget();
  let vpsHostTarget = '';
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select({ vpsHost: hostingInfrastructure.vpsHost })
        .from(hostingInfrastructure)
        .where(eq(hostingInfrastructure.id, 'default'));
      vpsHostTarget = rows[0]?.vpsHost?.trim() || process.env.SELVIX_VPS_HOST?.trim() || '';
    });
  } catch {
    vpsHostTarget = process.env.SELVIX_VPS_HOST?.trim() || '';
  }

  const resolvedTarget = vpsHostTarget || appHostTarget;
  const isIpTarget = net.isIP(resolvedTarget) !== 0;
  const studioParsed = extractApexAndHost(config.studioDomain);
  const publishParsed = extractApexAndHost(config.publishDomain);
  const verifyToken = crypto
    .createHash('sha256')
    .update(`selvix-verify:${config.studioDomain}:${config.publishDomain}`)
    .digest('hex')
    .slice(0, 24);

  const records: DnsInstructionRecord[] = [
    {
      id: 'studio-primary',
      purpose: 'studio',
      label: `Main Studio (${config.studioDomain})`,
      recordType: isIpTarget || studioParsed.hostLabel === '@' ? 'A' : 'CNAME',
      host: studioParsed.hostLabel,
      value: isIpTarget ? resolvedTarget : resolvedTarget === 'YOUR_SERVER_IP_OR_HOST' ? 'YOUR_VPS_IP_OR_CNAME_TARGET' : resolvedTarget,
      ttl: 'Auto / 300',
      note:
        studioParsed.hostLabel === '@'
          ? `Points root domain ${config.studioDomain} to your Selvix AI Builder server.`
          : `Points subdomain ${config.studioDomain} to your Selvix AI Builder server.`,
    },
    {
      id: 'publish-root',
      purpose: 'published_apps',
      label: `Published Projects Root (${config.publishDomain})`,
      recordType: isIpTarget || publishParsed.hostLabel === '@' ? 'A' : 'CNAME',
      host: publishParsed.hostLabel,
      value: isIpTarget ? resolvedTarget : resolvedTarget === 'YOUR_SERVER_IP_OR_HOST' ? 'YOUR_VPS_IP_OR_CNAME_TARGET' : resolvedTarget,
      ttl: 'Auto / 300',
      note: `Root domain for published user projects (${config.publishDomain}).`,
    },
    {
      id: 'publish-wildcard',
      purpose: 'wildcard',
      label: `Published Projects Wildcard (*.${config.publishDomain})`,
      recordType: isIpTarget ? 'A' : 'CNAME',
      host: publishParsed.hostLabel === '@' ? '*' : `*.${publishParsed.hostLabel}`,
      value: isIpTarget ? resolvedTarget : config.publishDomain,
      ttl: 'Auto / 300',
      note: `Routes project-name.${config.publishDomain} dynamically for every user deployment.`,
    },
    {
      id: 'domain-verify-txt',
      purpose: 'verification',
      label: `Domain Verification TXT (${config.studioDomain})`,
      recordType: 'TXT',
      host: studioParsed.hostLabel === '@' ? '_selvix-verify' : `_selvix-verify.${studioParsed.hostLabel}`,
      value: `selvix-site-verification=${verifyToken}`,
      ttl: 'Auto / 300',
      note: 'Optional TXT record for confirming domain ownership inside Selvix Admin.',
    },
  ];

  return {
    dnsInstructions: records,
    appHostTarget,
    vpsHostTarget,
  };
}

export async function getAdminDomainManagementData(): Promise<AdminDomainManagementDTO> {
  const config = await getEffectiveDomainConfig();
  const { dnsInstructions, appHostTarget, vpsHostTarget } = await buildDnsInstructions(config);
  return {
    config,
    dnsInstructions,
    appHostTarget,
    vpsHostTarget,
  };
}

export async function saveAdminDomainConfig(params: {
  actorUid: string;
  actorEmail: string;
  studioDomain: string;
  publishDomain: string;
  supportEmail?: string;
}): Promise<AdminDomainManagementDTO> {
  const studioCheck = validateConfigurableDomain(params.studioDomain);
  if (!studioCheck.valid) {
    throw new Error(studioCheck.error || 'Invalid main Studio domain.');
  }

  const publishCheck = validateConfigurableDomain(params.publishDomain);
  if (!publishCheck.valid) {
    throw new Error(publishCheck.error || 'Invalid published projects domain.');
  }

  const rawEmail = (params.supportEmail || '').trim().toLowerCase().slice(0, 120);
  const supportEmail =
    rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
      ? rawEmail
      : `support@${studioCheck.domain}`;

  await withRlsContext(params.actorUid, 'super_admin', async (tx) => {
    await tx
      .insert(platformIntegrations)
      .values({
        id: 'default',
        primaryDomain: studioCheck.domain,
        wildcardDomain: publishCheck.domain,
        supportEmail,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformIntegrations.id,
        set: {
          primaryDomain: studioCheck.domain,
          wildcardDomain: publishCheck.domain,
          supportEmail,
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      });

    await tx
      .insert(hostingInfrastructure)
      .values({
        id: 'default',
        hostingBaseDomain: publishCheck.domain,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: hostingInfrastructure.id,
        set: {
          hostingBaseDomain: publishCheck.domain,
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      });
  });

  return getAdminDomainManagementData();
}

function matchesCertificateNames(domain: string, subjectAltName?: string, commonName?: string): boolean {
  const targets: string[] = [];
  if (subjectAltName) {
    for (const part of subjectAltName.split(',')) {
      const trimmed = part.trim();
      if (trimmed.toLowerCase().startsWith('dns:')) {
        targets.push(trimmed.slice(4).trim().toLowerCase());
      }
    }
  }
  if (commonName) {
    targets.push(commonName.trim().toLowerCase());
  }

  const lowerDomain = domain.toLowerCase();
  return targets.some((pattern) => {
    if (pattern === lowerDomain) return true;
    if (pattern.startsWith('*.')) {
      const suffix = pattern.slice(1); // '.example.com'
      const prefix = lowerDomain.slice(0, Math.max(0, lowerDomain.length - suffix.length));
      return lowerDomain.endsWith(suffix) && !prefix.includes('.') && prefix.length > 0;
    }
    return false;
  });
}

function inspectTlsCertificate(domain: string, connectHost: string): Promise<{
  reachable: boolean;
  authorized: boolean;
  authError: string | null;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  matchesDomain: boolean;
  error: string | null;
}> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: {
      reachable: boolean;
      authorized: boolean;
      authError: string | null;
      issuer: string | null;
      subject: string | null;
      validFrom: string | null;
      validTo: string | null;
      daysRemaining: number | null;
      matchesDomain: boolean;
      error: string | null;
    }) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const socket = tls.connect(
      {
        host: connectHost,
        port: 443,
        servername: domain,
        rejectUnauthorized: false,
        timeout: 4500,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate(false);
          const hasCert = Boolean(cert && (cert.valid_to || cert.subject || cert.issuer));
          if (!hasCert) {
            socket.destroy();
            finish({
              reachable: true,
              authorized: false,
              authError: 'No TLS certificate presented.',
              issuer: null,
              subject: null,
              validFrom: null,
              validTo: null,
              daysRemaining: null,
              matchesDomain: false,
              error: 'No TLS certificate presented by host.',
            });
            return;
          }

          const validToDate = cert.valid_to ? new Date(cert.valid_to) : null;
          const validFromDate = cert.valid_from ? new Date(cert.valid_from) : null;
          const daysRemaining =
            validToDate && !Number.isNaN(validToDate.getTime())
              ? Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
              : null;

          const issuerName =
            typeof cert.issuer?.O === 'string'
              ? cert.issuer.O
              : typeof cert.issuer?.CN === 'string'
              ? cert.issuer.CN
              : null;
          const subjectCn = typeof cert.subject?.CN === 'string' ? cert.subject.CN : null;
          const matchesDomain = matchesCertificateNames(domain, cert.subjectaltname, subjectCn ?? undefined);

          socket.destroy();
          finish({
            reachable: true,
            authorized: Boolean(socket.authorized),
            authError: socket.authorizationError ? String(socket.authorizationError) : null,
            issuer: issuerName,
            subject: subjectCn || domain,
            validFrom: validFromDate && !Number.isNaN(validFromDate.getTime()) ? validFromDate.toISOString() : null,
            validTo: validToDate && !Number.isNaN(validToDate.getTime()) ? validToDate.toISOString() : null,
            daysRemaining,
            matchesDomain,
            error: null,
          });
        } catch (err) {
          socket.destroy();
          finish({
            reachable: false,
            authorized: false,
            authError: null,
            issuer: null,
            subject: null,
            validFrom: null,
            validTo: null,
            daysRemaining: null,
            matchesDomain: false,
            error: err instanceof Error ? err.message : 'TLS inspection failed.',
          });
        }
      }
    );

    socket.setTimeout(4500, () => {
      socket.destroy();
      finish({
        reachable: false,
        authorized: false,
        authError: null,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        matchesDomain: false,
        error: 'TLS connection timed out on port 443.',
      });
    });

    socket.on('error', (err) => {
      socket.destroy();
      finish({
        reachable: false,
        authorized: false,
        authError: null,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        matchesDomain: false,
        error: err.message || 'Could not establish TLS connection on port 443.',
      });
    });
  });
}

async function resolveWithTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('DNS lookup timed out')), ms)),
  ]);
}

export async function checkDomainConnectionAndSsl(
  rawDomain: string,
  role: 'studio' | 'publish' | 'custom'
): Promise<DomainHealthCheckDTO> {
  const checkedAt = new Date().toISOString();
  const check = validateConfigurableDomain(rawDomain);
  if (!check.valid) {
    return {
      domain: check.domain || rawDomain,
      role,
      checkedAt,
      dnsStatus: 'error',
      dnsResolvedIps: [],
      dnsCnameTargets: [],
      dnsError: check.error || 'Invalid domain name.',
      httpReachable: false,
      httpStatusCode: null,
      sslStatus: 'unavailable',
      sslIssuer: null,
      sslSubject: null,
      sslValidFrom: null,
      sslValidTo: null,
      sslDaysRemaining: null,
      sslMatchesDomain: false,
      sslError: 'Skipped SSL check because domain syntax is invalid.',
    };
  }

  const domain = check.domain;
  const [v4Res, v6Res, cnameRes] = await Promise.allSettled([
    resolveWithTimeout(dns.resolve4(domain)),
    resolveWithTimeout(dns.resolve6(domain)),
    resolveWithTimeout(dns.resolveCname(domain)),
  ]);

  const ipv4s = v4Res.status === 'fulfilled' ? v4Res.value : [];
  const ipv6s = v6Res.status === 'fulfilled' ? v6Res.value : [];
  const cnames = cnameRes.status === 'fulfilled' ? cnameRes.value : [];
  const allIps = [...ipv4s, ...ipv6s];

  const safePublicIps = allIps.filter((ip) => !isPrivateOrReservedIp(ip));
  const blockedPrivateIps = allIps.some((ip) => isPrivateOrReservedIp(ip));

  if (blockedPrivateIps) {
    return {
      domain,
      role,
      checkedAt,
      dnsStatus: 'error',
      dnsResolvedIps: [],
      dnsCnameTargets: cnames,
      dnsError: 'Domain resolved to a private or reserved network address and was blocked for security.',
      httpReachable: false,
      httpStatusCode: null,
      sslStatus: 'unavailable',
      sslMatchesDomain: false,
      sslError: 'Blocked private target address.',
    };
  }

  const dnsStatus: DomainHealthCheckDTO['dnsStatus'] =
    safePublicIps.length > 0 ? 'connected' : cnames.length > 0 ? 'partial' : 'unconfigured';

  const dnsError =
    dnsStatus === 'unconfigured'
      ? `No public A/AAAA/CNAME records found for ${domain} yet.`
      : null;

  if (safePublicIps.length === 0) {
    return {
      domain,
      role,
      checkedAt,
      dnsStatus,
      dnsResolvedIps: [],
      dnsCnameTargets: cnames,
      dnsError,
      httpReachable: false,
      httpStatusCode: null,
      sslStatus: 'unavailable',
      sslMatchesDomain: false,
      sslError: 'Waiting for DNS A/CNAME propagation before verifying SSL certificate.',
    };
  }

  // Inspect TLS certificate directly against the verified public IP
  const tlsResult = await inspectTlsCertificate(domain, safePublicIps[0]);

  let sslStatus: DomainHealthCheckDTO['sslStatus'] = 'unavailable';
  if (tlsResult.reachable) {
    if (
      tlsResult.authorized &&
      tlsResult.matchesDomain &&
      (tlsResult.daysRemaining === null || tlsResult.daysRemaining > 14)
    ) {
      sslStatus = 'valid';
    } else if (
      tlsResult.authorized &&
      tlsResult.matchesDomain &&
      tlsResult.daysRemaining !== null &&
      tlsResult.daysRemaining > 0
    ) {
      sslStatus = 'expiring_soon';
    } else {
      sslStatus = 'invalid';
    }
  }

  let httpReachable = false;
  let httpStatusCode: number | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://${domain}`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    }).catch(() =>
      fetch(`http://${domain}`, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
      })
    );
    clearTimeout(timer);
    if (res) {
      httpReachable = true;
      httpStatusCode = res.status;
    }
  } catch {
    httpReachable = tlsResult.reachable;
  }

  return {
    domain,
    role,
    checkedAt,
    dnsStatus,
    dnsResolvedIps: safePublicIps,
    dnsCnameTargets: cnames,
    dnsError,
    httpReachable,
    httpStatusCode,
    sslStatus,
    sslIssuer: tlsResult.issuer,
    sslSubject: tlsResult.subject,
    sslValidFrom: tlsResult.validFrom,
    sslValidTo: tlsResult.validTo,
    sslDaysRemaining: tlsResult.daysRemaining,
    sslMatchesDomain: tlsResult.matchesDomain,
    sslError:
      tlsResult.error ||
      (!tlsResult.matchesDomain && tlsResult.reachable
        ? `Certificate SAN/CN does not match ${domain}.`
        : tlsResult.authError),
  };
}
