import { getEnvDomainDefaults } from '../../shared/config/domainConfig.ts';
import type { DomainConfigDTO } from '../../shared/types/models.ts';

let runtimeDomainConfig: DomainConfigDTO = getEnvDomainDefaults();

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
