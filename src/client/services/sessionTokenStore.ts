import { auth } from '../../lib/firebase.ts';

// Strictly in-memory session token (never written to localStorage or sessionStorage)
let inMemoryPublicToken: string | null = null;
let sessionRestorePromise: Promise<string | null> | null = null;

export function setPublicSessionToken(token: string | null): void {
  inMemoryPublicToken = token && token.trim() ? token.trim() : null;
}

export function getPublicSessionToken(): string | null {
  return inMemoryPublicToken;
}

export async function restorePublicSessionTokenFromCookie(): Promise<string | null> {
  if (inMemoryPublicToken) return inMemoryPublicToken;
  if (sessionRestorePromise) return sessionRestorePromise;

  sessionRestorePromise = (async () => {
    try {
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) return null;
      const data = (await res.json().catch(() => ({}))) as { token?: string };
      if (typeof data.token === 'string' && data.token.trim()) {
        inMemoryPublicToken = data.token.trim();
        return inMemoryPublicToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      sessionRestorePromise = null;
    }
  })();

  return sessionRestorePromise;
}

export async function getPublicAuthBearerHeader(
  explicitToken?: string
): Promise<Record<string, string>> {
  if (explicitToken && explicitToken.trim()) {
    return { Authorization: `Bearer ${explicitToken.trim()}` };
  }

  if (inMemoryPublicToken) {
    return { Authorization: `Bearer ${inMemoryPublicToken}` };
  }

  try {
    await auth.authStateReady();
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        return { Authorization: `Bearer ${idToken}` };
      }
    }
  } catch {
    // Ignore Firebase state errors and check server cookie session
  }

  const restored = await restorePublicSessionTokenFromCookie();
  if (restored) {
    return { Authorization: `Bearer ${restored}` };
  }

  return {};
}
