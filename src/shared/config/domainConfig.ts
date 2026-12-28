import type { DomainConfigDTO } from '../types/models.ts';

const FALLBACK_DEV_DOMAIN = 'builder.selvixtech.online';
const FALLBACK_PUBLISH_DOMAIN = 'builder.selvixtech.online';
const FALLBACK_SUPPORT_DOMAIN = 'selvixtech.online';

export function normalizeDomainHost(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/[^a-z0-9.-]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 120);
}

export function isValidFqdn(domain: string): boolean {
  if (!domain) return false;
  const domainRegex = /^(?=.{3,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
  return domainRegex.test(domain);
}

declare const __SELVIX_VITE_STUDIO_DOMAIN__: string | undefined;
declare const __SELVIX_VITE_PUBLISH_DOMAIN__: string | undefined;
declare const __SELVIX_VITE_SUPPORT_EMAIL__: string | undefined;

export function getEnvDomainDefaults(): DomainConfigDTO {
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && process.env ? process.env : {};

  const viteStudio =
    typeof __SELVIX_VITE_STUDIO_DOMAIN__ === 'string' ? __SELVIX_VITE_STUDIO_DOMAIN__ : '';
  const vitePublish =
    typeof __SELVIX_VITE_PUBLISH_DOMAIN__ === 'string' ? __SELVIX_VITE_PUBLISH_DOMAIN__ : '';
  const viteSupport =
    typeof __SELVIX_VITE_SUPPORT_EMAIL__ === 'string' ? __SELVIX_VITE_SUPPORT_EMAIL__ : '';

  const envStudio =
    normalizeDomainHost(procEnv.SELVIX_STUDIO_DOMAIN) ||
    normalizeDomainHost(viteStudio);

  const envPublish =
    normalizeDomainHost(procEnv.SELVIX_PUBLISH_DOMAIN) ||
    normalizeDomainHost(procEnv.SELVIX_HOSTING_DOMAIN) ||
    normalizeDomainHost(vitePublish);

  const studioDomain = isValidFqdn(envStudio) ? envStudio : FALLBACK_DEV_DOMAIN;
  const publishDomain = isValidFqdn(envPublish)
    ? envPublish
    : studioDomain === FALLBACK_DEV_DOMAIN
    ? FALLBACK_PUBLISH_DOMAIN
    : studioDomain;

  const rawSupport = procEnv.SELVIX_SUPPORT_EMAIL?.trim() || viteSupport.trim();
  const supportEmailDomain =
    publishDomain === FALLBACK_PUBLISH_DOMAIN ? FALLBACK_SUPPORT_DOMAIN : publishDomain;
  const supportEmail = rawSupport && rawSupport.includes('@') ? rawSupport : `support@${supportEmailDomain}`;

  return {
    studioDomain,
    publishDomain,
    supportEmail,
    studioUrl: `https://${studioDomain}`,
    publishBaseUrl: `https://${publishDomain}`,
  };
}
