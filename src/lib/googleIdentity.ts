import defaultFirebaseConfig from '../../firebase-applet-config.json';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClientError {
  type?: string;
  message?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsNamespace {
  oauth2?: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      prompt?: string;
      callback: (response: GoogleTokenResponse) => void;
      error_callback?: (err: GoogleTokenClientError) => void;
    }) => GoogleTokenClient;
  };
}

function getGoogleNamespace(): GoogleAccountsNamespace | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { google?: { accounts?: GoogleAccountsNamespace } }).google
    ?.accounts;
}

export function normalizeGoogleOAuthClientId(raw?: string | null): string {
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

export function getGoogleOAuthClientId(): string {
  const envClientId = normalizeGoogleOAuthClientId(
    import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || import.meta.env.VITE_GOOGLE_CLIENT_ID
  );
  const cfg = defaultFirebaseConfig as { oAuthClientId?: string };
  const cfgClientId = normalizeGoogleOAuthClientId(cfg.oAuthClientId);

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    const isAiStudioOrLocal =
      host.endsWith('.run.app') || host === 'localhost' || host === '127.0.0.1';
    if (isAiStudioOrLocal) {
      return envClientId || cfgClientId;
    }
    // Custom domains (e.g. builder.selvixtech.online) must NEVER send AI Studio's .run.app Client ID
    return envClientId;
  }

  return envClientId;
}

export function shouldUseGoogleIdentityPopup(): boolean {
  const envGoogleId = normalizeGoogleOAuthClientId(
    import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || import.meta.env.VITE_GOOGLE_CLIENT_ID
  );
  return Boolean(envGoogleId);
}

let scriptLoadPromise: Promise<void> | null = null;

function loadScriptFromUrl(src: string, timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      script.onload = null;
      script.onerror = null;
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Timed out loading Google Sign-In script (${src}).`));
    }, timeoutMs);

    const waitForOAuth2 = () => {
      const startedAt = Date.now();
      const check = () => {
        if (getGoogleNamespace()?.oauth2) {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeoutId);
            cleanup();
            resolve();
          }
          return;
        }
        if (settled) return;
        if (Date.now() - startedAt > Math.min(1800, timeoutMs)) {
          settled = true;
          window.clearTimeout(timeoutId);
          cleanup();
          reject(new Error(`Google Sign-In loaded from ${src} without oauth2 API.`));
          return;
        }
        window.setTimeout(check, 40);
      };
      check();
    };

    script.onload = () => {
      script.dataset.gsiState = 'loaded';
      waitForOAuth2();
    };
    script.onerror = () => {
      script.dataset.gsiState = 'error';
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();
      reject(new Error(`Failed to load Google Sign-In script from ${src}.`));
    };

    script.async = true;
    script.defer = true;
    script.src = src;
    document.head.appendChild(script);
  });
}

function waitForExistingScript(
  existingScript: HTMLScriptElement,
  timeoutMs: number
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (getGoogleNamespace()?.oauth2) {
      resolve();
      return;
    }

    const state = existingScript.dataset.gsiState;
    if (state === 'error') {
      reject(new Error('Initial Google Sign-In script was blocked or failed to load.'));
      return;
    }

    let settled = false;
    const deadline = Date.now() + timeoutMs;

    const finish = (ok: boolean, err?: Error) => {
      if (settled) return;
      settled = true;
      if (ok) resolve();
      else reject(err || new Error('Google Sign-In script did not finish initializing.'));
    };

    const onLoad = () => {
      existingScript.dataset.gsiState = 'loaded';
      if (getGoogleNamespace()?.oauth2) {
        finish(true);
      }
    };
    const onError = () => {
      existingScript.dataset.gsiState = 'error';
      finish(false, new Error('Initial Google Sign-In script was blocked or failed to load.'));
    };

    existingScript.addEventListener('load', onLoad, { once: true });
    existingScript.addEventListener('error', onError, { once: true });

    const poll = () => {
      if (settled) return;
      if (getGoogleNamespace()?.oauth2) {
        finish(true);
        return;
      }
      if (existingScript.dataset.gsiState === 'error') {
        finish(false, new Error('Initial Google Sign-In script was blocked or failed to load.'));
        return;
      }
      if (Date.now() >= deadline) {
        finish(false, new Error('Initial Google Sign-In script timed out.'));
        return;
      }
      window.setTimeout(poll, 50);
    };
    poll();
  });
}

async function loadSdkViaServerMirror(): Promise<void> {
  const res = await fetch('/api/auth/oauth-sdk.js', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Mirror endpoint returned HTTP ${res.status}`);
  }
  const code = await res.text();
  if (!code.includes('initTokenClient')) {
    throw new Error(`Unexpected SDK payload (${code.length} bytes)`);
  }

  // Execute via Blob script tag first so normal script context applies without URL filter blocking
  try {
    const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    try {
      await loadScriptFromUrl(blobUrl, 4000);
      if (getGoogleNamespace()?.oauth2) {
        return;
      }
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    // Fall back to global indirect eval if Blob URLs are restricted
  }

  try {
    (0, eval)(code);
  } catch (evalErr) {
    const msg = evalErr instanceof Error ? evalErr.message : String(evalErr);
    throw new Error(`SDK execution error: ${msg}`);
  }

  if (!getGoogleNamespace()?.oauth2) {
    const winGoogle = (window as unknown as Record<string, unknown>).google as
      | Record<string, unknown>
      | undefined;
    const gKeys =
      winGoogle && typeof winGoogle === 'object' ? Object.keys(winGoogle).join(',') : 'none';
    const accKeys =
      winGoogle?.accounts && typeof winGoogle.accounts === 'object'
        ? Object.keys(winGoogle.accounts as object).join(',')
        : 'none';
    throw new Error(
      `OAuth2 namespace unavailable after script run (google keys: ${gKeys}; accounts keys: ${accKeys}).`
    );
  }
}

export function preloadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google sign-in requires a browser environment.'));
  }
  if (getGoogleNamespace()?.oauth2) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = (async () => {
    try {
      const existingDirect = document.querySelector<HTMLScriptElement>(
        'script[src^="https://accounts.google.com/gsi/client"]'
      );

      if (existingDirect) {
        try {
          await waitForExistingScript(existingDirect, 2500);
          return;
        } catch {
          existingDirect.remove();
        }
      } else {
        try {
          await loadScriptFromUrl('https://accounts.google.com/gsi/client', 3000);
          return;
        } catch {
          // Fall through to neutral same-origin mirror
        }
      }

      if (getGoogleNamespace()?.oauth2) {
        return;
      }

      await loadSdkViaServerMirror();
    } catch (err) {
      scriptLoadPromise = null;
      throw new Error(
        err instanceof Error
          ? `Google Sign-In library could not be loaded (${err.message}).`
          : 'Google Sign-In library could not be loaded. Please check your connection and retry.'
      );
    }
  })();

  return scriptLoadPromise;
}

function createAuthCodedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export async function requestGoogleOAuthAccessToken(params: {
  clientId?: string;
  scopes: string[];
  prompt?: 'select_account' | 'consent select_account' | 'consent';
}): Promise<string> {
  const clientId =
    normalizeGoogleOAuthClientId(params.clientId) || getGoogleOAuthClientId();
  if (!clientId) {
    throw createAuthCodedError(
      'auth/configuration-not-found',
      'Google OAuth Client ID is not configured.'
    );
  }

  // Call synchronously when GIS is already loaded so browser popup blockers allow the window.
  if (!getGoogleNamespace()?.oauth2) {
    await preloadGoogleIdentityScript();
  }

  const oauth2 = getGoogleNamespace()?.oauth2;
  if (!oauth2) {
    throw createAuthCodedError(
      'auth/network-request-failed',
      'Google Sign-In library failed to initialize. Check your connection and retry.'
    );
  }

  const scopeString = Array.from(new Set(params.scopes)).join(' ');
  const promptMode = params.prompt ?? 'select_account';

  return new Promise<string>((resolve, reject) => {
    let settled = false;

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: scopeString,
      prompt: promptMode,
      callback: (response: GoogleTokenResponse) => {
        if (settled) return;
        settled = true;
        if (response.error) {
          if (response.error === 'access_denied' || response.error === 'popup_closed_by_user') {
            reject(
              createAuthCodedError(
                'auth/popup-closed-by-user',
                'Sign-in window was closed before completing.'
              )
            );
            return;
          }
          reject(
            createAuthCodedError(
              'auth/internal-error',
              response.error_description || response.error || 'Google authentication failed.'
            )
          );
          return;
        }

        if (!response.access_token) {
          reject(
            createAuthCodedError(
              'auth/internal-error',
              'Google sign-in completed without returning an access token.'
            )
          );
          return;
        }

        resolve(response.access_token);
      },
      error_callback: (err: GoogleTokenClientError) => {
        if (settled) return;
        settled = true;
        if (err.type === 'popup_closed') {
          reject(
            createAuthCodedError(
              'auth/popup-closed-by-user',
              'Sign-in window was closed before completing.'
            )
          );
          return;
        }
        if (err.type === 'popup_failed_to_open') {
          reject(
            createAuthCodedError(
              'auth/popup-blocked',
              'Pop-up was blocked by your browser. Please allow pop-ups and try again.'
            )
          );
          return;
        }
        const originText =
          typeof window !== 'undefined' ? window.location.origin : 'this domain';
        const errMsg = (err.message || '').toLowerCase();
        if (errMsg.includes('origin_mismatch') || errMsg.includes('not allowed')) {
          reject(
            createAuthCodedError(
              'auth/unauthorized-domain',
              `Google OAuth origin mismatch for ${originText}. Add "${originText}" under Authorized JavaScript origins in Google Cloud Console.`
            )
          );
          return;
        }
        reject(
          createAuthCodedError(
            'auth/internal-error',
            err.message || 'Google sign-in popup encountered an error.'
          )
        );
      },
    });

    client.requestAccessToken({ prompt: promptMode });
  });
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Failed to load Google account profile.');
  }
  const data = (await res.json()) as { email?: string };
  if (!data.email) {
    throw new Error('Google account did not return an email address.');
  }
  return data.email;
}
