import { getEnvDomainDefaults } from '../../shared/config/domainConfig.ts';
import type { DomainConfigDTO } from '../../shared/types/models.ts';

let runtimeDomainConfig: DomainConfigDTO = getEnvDomainDefaults();
let runtimeWatermarkTargetUrl = '';

export function setClientDomainConfig(next?: DomainConfigDTO | null): void {
  if (!next || !next.studioDomain || !next.publishDomain) return;
  runtimeDomainConfig = {
    ...next,
    studioUrl: next.studioUrl || `https://${next.studioDomain}`,
    publishBaseUrl: next.publishBaseUrl || `https://${next.publishDomain}`,
  };
}

export function getClientDomainConfig(): DomainConfigDTO {
  return runtimeDomainConfig;
}

export function setClientWatermarkTargetUrl(next?: string | null): void {
  const cleaned = typeof next === 'string' ? next.trim() : '';
  runtimeWatermarkTargetUrl = cleaned;
}

export function getClientWatermarkTargetUrl(): string {
  return runtimeWatermarkTargetUrl || runtimeDomainConfig.studioUrl;
}
