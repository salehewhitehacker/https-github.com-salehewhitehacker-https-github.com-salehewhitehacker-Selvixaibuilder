import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

const rawCfg = defaultFirebaseConfig as {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
};

const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
const envDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim();
const isSameAppletProject = !envProjectId || envProjectId === rawCfg.projectId;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || rawCfg.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || rawCfg.authDomain,
  projectId: envProjectId || rawCfg.projectId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || rawCfg.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
    rawCfg.messagingSenderId,
  appId:
    isSameAppletProject && !envDatabaseId && rawCfg.appId
      ? rawCfg.appId
      : import.meta.env.VITE_FIREBASE_APP_ID?.trim() || rawCfg.appId,
};

const firestoreDatabaseId = envDatabaseId || rawCfg.firestoreDatabaseId?.trim();

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

const targetFirestoreDatabaseId =
  firestoreDatabaseId && firestoreDatabaseId !== '(default)'
    ? firestoreDatabaseId
    : undefined;

export const db = (() => {
  const firestoreSettings =
    typeof window !== 'undefined'
      ? {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 20 },
        }
      : {};
  try {
    return initializeFirestore(app, firestoreSettings, targetFirestoreDatabaseId);
  } catch {
    return targetFirestoreDatabaseId
      ? getFirestore(app, targetFirestoreDatabaseId)
      : getFirestore(app);
  }
})();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

function isOfflineOrUnavailableError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code === 'unavailable' || msg.includes('the client is offline');
}

async function verifyFirestoreConfigViaRest(): Promise<'valid' | 'invalid' | 'unreachable'> {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) return 'invalid';
  const dbSegment = encodeURIComponent(targetFirestoreDatabaseId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${dbSegment}/documents/test/connection?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    // 200 or 403 (PERMISSION_DENIED) confirms the database exists and API key is accepted.
    if (res.ok || res.status === 403) return 'valid';
    // 400/401/404 indicates invalid API key, wrong project, or missing database ID.
    if (res.status === 400 || res.status === 401 || res.status === 404) return 'invalid';
    return 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function waitForVisibleTab(): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onChange = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onChange);
        resolve();
      }
    };
    document.addEventListener('visibilitychange', onChange);
  });
}

async function testConnection(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !firebaseConfig.appId) {
    console.error('Please check your Firebase configuration.');
    return;
  }

  await waitForVisibleTab();
  // Let initial bundle hydration and API bootstrap finish before opening a Firestore watch probe.
  await new Promise((resolve) => window.setTimeout(resolve, 1500));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const restStatus = await verifyFirestoreConfigViaRest();
  if (restStatus === 'invalid') {
    console.error('Please check your Firebase configuration.');
    return;
  }
  if (restStatus === 'unreachable') {
    return;
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (!isOfflineOrUnavailableError(error)) {
      // Any server-side response such as permission-denied confirms Firestore is reachable.
      return;
    }
    // REST already confirmed the project, database ID, and API key are valid;
    // avoid logging a misleading configuration error on transient WebChannel delays.
  }
}

void testConnection();

export function formatFirebaseAuthError(err: unknown, providerLabel?: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : '';

  if (
    code === 'auth/permission-denied-on-the-service' ||
    msg.includes('permission-denied-on-the-service')
  ) {
    return `Firebase Authentication service (Identity Toolkit API) is currently blocked on project "${firebaseConfig.projectId}". Enable Identity Toolkit API & verify API key permissions in Google Cloud Console (or complete Firebase setup), then retry.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return `${providerLabel || 'This sign-in method'} is not enabled yet. Please enable it under Firebase Console -> Authentication -> Sign-in method.`;
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Log in below.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (code === 'auth/unauthorized-domain') {
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${currentHost}" is not authorized in Firebase Authentication yet. Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google authentication. Check your internet connection and try again.';
  }
  if (code === 'auth/internal-error') {
    return 'Google sign-in encountered a browser popup or cookie restriction. Allow pop-ups/cookies for this site or try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with the same email using another provider (try Google).';
  }
  return msg || 'Authentication failed. Please try again.';
}
