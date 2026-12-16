import { decryptSecret, encryptSecret, maskApiKey } from './cryptoSecurity.ts';

export interface ParsedOAuthPair {
  clientId: string;
  clientSecret: string;
}

export function normalizeGoogleClientIdValue(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
  if (!cleaned || /\s/.test(cleaned) || cleaned.includes('/')) {
    return '';
  }
  return cleaned;
}

export function isLikelyValidGitHubClientId(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return false;
  if (cleaned.includes('.') || cleaned.includes('/') || cleaned.includes(':')) return false;
  return /^[A-Za-z0-9_-]{12,64}$/.test(cleaned);
}

export function parseStoredOAuthPair(
  rawPlain?: string | null,
  provider: 'github' | 'google' = 'github'
): ParsedOAuthPair {
  const trimmed = (rawPlain ?? '').trim();
  if (!trimmed) return { clientId: '', clientSecret: '' };

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        clientId?: unknown;
        clientSecret?: unknown;
      };
      const rawId = typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
      const rawSec = typeof parsed.clientSecret === 'string' ? parsed.clientSecret.trim() : '';
      return {
        clientId:
          provider === 'google'
            ? normalizeGoogleClientIdValue(rawId)
            : isLikelyValidGitHubClientId(rawId)
            ? rawId
            : '',
        clientSecret: rawSec,
      };
    } catch {
      // Fall back to string parsing
    }
  }

  if (trimmed.includes(':') && !trimmed.startsWith('http')) {
    const idx = trimmed.indexOf(':');
    const maybeId = trimmed.slice(0, idx).trim();
    const maybeSec = trimmed.slice(idx + 1).trim();
    if (provider === 'google') {
      const cleanId = normalizeGoogleClientIdValue(maybeId);
      if (cleanId) {
        return { clientId: cleanId, clientSecret: maybeSec };
      }
    } else if (isLikelyValidGitHubClientId(maybeId)) {
      return { clientId: maybeId, clientSecret: maybeSec };
    }
  }

  // Google Client IDs always end in .apps.googleusercontent.com
  if (provider === 'google' && trimmed.includes('.apps.googleusercontent.com')) {
    return { clientId: normalizeGoogleClientIdValue(trimmed), clientSecret: '' };
  }

  return { clientId: '', clientSecret: trimmed };
}

export function mergeAndEncryptOAuthPair(params: {
  provider: 'github' | 'google';
  existingEncrypted?: string | null;
  clearFlag?: unknown;
  combinedInput?: unknown;
  clientIdInput?: unknown;
  clientSecretInput?: unknown;
}): string | null {
  if (params.clearFlag === true) return null;

  const existingPlain = params.existingEncrypted
    ? decryptSecret(params.existingEncrypted) ?? ''
    : '';
  const current = parseStoredOAuthPair(existingPlain, params.provider);

  const combined =
    typeof params.combinedInput === 'string' ? params.combinedInput.trim() : '';
  const nextClientIdRaw =
    typeof params.clientIdInput === 'string' ? params.clientIdInput.trim() : undefined;
  const nextClientSecretRaw =
    typeof params.clientSecretInput === 'string'
      ? params.clientSecretInput.trim()
      : undefined;

  let hasChange = false;
  let finalClientId = current.clientId;
  let finalClientSecret = current.clientSecret;

  if (combined) {
    hasChange = true;
    const parsedCombined = parseStoredOAuthPair(combined, params.provider);
    if (parsedCombined.clientId) finalClientId = parsedCombined.clientId;
    if (parsedCombined.clientSecret) finalClientSecret = parsedCombined.clientSecret;
  }

  if (nextClientIdRaw !== undefined) {
    if (nextClientIdRaw) {
      hasChange = true;
      finalClientId =
        params.provider === 'google'
          ? normalizeGoogleClientIdValue(nextClientIdRaw)
          : isLikelyValidGitHubClientId(nextClientIdRaw)
          ? nextClientIdRaw
          : finalClientId;
    } else if (nextClientIdRaw === '' && params.clientIdInput === '') {
      // Empty string from UI form means "keep existing client ID unless cleared via Clear button"
    }
  }

  if (nextClientSecretRaw) {
    hasChange = true;
    finalClientSecret = nextClientSecretRaw;
  }

  if (!hasChange) {
    return params.existingEncrypted ?? null;
  }

  if (!finalClientId && !finalClientSecret) {
    return null;
  }

  return encryptSecret(
    JSON.stringify({
      clientId: finalClientId,
      clientSecret: finalClientSecret,
    })
  );
}

export function summarizeStoredOAuthPair(
  encrypted: string | null | undefined,
  envClientId: string | undefined,
  envClientSecret: string | undefined,
  provider: 'github' | 'google'
): {
  configured: boolean;
  clientId: string;
  maskedDisplay: string;
  source: 'database' | 'env' | 'none';
} {
  const dbPlain = encrypted ? decryptSecret(encrypted) ?? '' : '';
  const dbPair = parseStoredOAuthPair(dbPlain, provider);

  const cleanEnvId =
    provider === 'google'
      ? normalizeGoogleClientIdValue(envClientId)
      : isLikelyValidGitHubClientId(envClientId || '')
      ? (envClientId || '').trim()
      : '';
  const cleanEnvSecret = (envClientSecret || '').trim();

  const clientId = dbPair.clientId || cleanEnvId;
  const clientSecret = dbPair.clientSecret || cleanEnvSecret;

  const hasDb = Boolean(dbPair.clientId || dbPair.clientSecret);
  const hasEnv = Boolean(cleanEnvId || cleanEnvSecret);
  const source: 'database' | 'env' | 'none' = hasDb ? 'database' : hasEnv ? 'env' : 'none';

  const maskedSecret = clientSecret ? maskApiKey(clientSecret) : '';
  const maskedId = clientId ? maskApiKey(clientId) : '';
  const maskedDisplay =
    clientId && clientSecret
      ? `${maskedId} · ${maskedSecret}`
      : maskedSecret || maskedId;

  return {
    configured: Boolean(clientId || clientSecret),
    clientId,
    maskedDisplay,
    source,
  };
}
