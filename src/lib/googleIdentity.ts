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
  return (window as unknown as { google?: GoogleAccountsNamespace }).google;
}

export function getGoogleOAuthClientId(): string {
  const envClientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim();
  if (envClientId) return envClientId;
  const cfg = defaultFirebaseConfig as { oAuthClientId?: string };
  return typeof cfg.oAuthClientId === 'string' ? cfg.oAuthClientId.trim() : '';
}

export function shouldUseGoogleIdentityPopup(): boolean {
  const envGoogleId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim();
  if (envGoogleId) return true;
  const envFirebaseKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  if (envFirebaseKey) return false;
  return Boolean(getGoogleOAuthClientId());
}

let scriptLoadPromise: Promise<void> | null = null;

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

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );

    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      scriptLoadPromise = null;
      reject(new Error('Google Sign-In service timed out while loading. Please try again.'));
    }, 8000);

    const finish = (ok: boolean, err?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (ok) {
        resolve();
      } else {
        scriptLoadPromise = null;
        reject(err || new Error('Failed to load Google Sign-In script.'));
      }
    };

    const pollReady = () => {
      const startedAt = Date.now();
      const check = () => {
        if (getGoogleNamespace()?.oauth2) {
          finish(true);
          return;
        }
        if (Date.now() - startedAt > 7500) {
          finish(false, new Error('Google Sign-In library did not initialize in time.'));
          return;
        }
        window.setTimeout(check, 50);
      };
      check();
    };

    if (existingScript) {
      if (getGoogleNamespace()?.oauth2) {
        finish(true);
        return;
      }
      existingScript.addEventListener('load', pollReady, { once: true });
      existingScript.addEventListener(
        'error',
        () => finish(false, new Error('Unable to reach Google Sign-In servers.')),
        { once: true }
      );
      pollReady();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = pollReady;
    script.onerror = () => finish(false, new Error('Unable to reach Google Sign-In servers.'));
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

function createAuthCodedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export async function requestGoogleOAuthAccessToken(params: {
  scopes: string[];
  prompt?: 'select_account' | 'consent select_account' | 'consent';
}): Promise<string> {
  const clientId = getGoogleOAuthClientId();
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
