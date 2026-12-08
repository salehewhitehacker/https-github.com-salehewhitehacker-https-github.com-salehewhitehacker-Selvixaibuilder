import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || defaultFirebaseConfig.apiKey,
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || defaultFirebaseConfig.authDomain,
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || defaultFirebaseConfig.projectId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || defaultFirebaseConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
    defaultFirebaseConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || defaultFirebaseConfig.appId,
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function formatFirebaseAuthError(err: unknown, providerLabel?: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : '';

  if (code === 'auth/permission-denied-on-the-service' || msg.includes('permission-denied-on-the-service')) {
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
