import React, { useEffect, useRef, useState } from 'react';
import {
  OAuthProvider,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
} from 'lucide-react';
import { auth, formatFirebaseAuthError, googleAuthProvider } from '../../lib/firebase.ts';
import {
  preloadGoogleIdentityScript,
  requestGoogleOAuthAccessToken,
  shouldUseGoogleIdentityPopup,
} from '../../lib/googleIdentity.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import {
  getGitHubOAuthUrl,
  getGoogleOAuthConfig,
  loginWithEmailPassword,
  registerWithEmailPassword,
  requestPasswordResetOtp,
  requestWhatsAppLoginOtp,
  requestWhatsAppRegisterOtp,
  resendSignupOtp,
  verifyFirebaseUserSession,
  verifyGoogleOAuthUserSession,
  verifyPasswordResetOtp,
  verifySignupOtp,
  verifyWhatsAppLoginOtp,
  verifyWhatsAppRegisterOtp,
  type GoogleOAuthConfigResponse,
  type VerifiedPublicUserDTO,
} from '../services/platformApi.ts';
import { setPublicSessionToken } from '../services/sessionTokenStore.ts';

export type AuthProviderId = 'google' | 'github' | 'apple' | 'email';

function isEnvFlagEnabled(raw: unknown, defaultValue: boolean): boolean {
  if (raw === undefined || raw === null) return defaultValue;
  const cleaned = String(raw).trim().toLowerCase();
  if (!cleaned) return defaultValue;
  if (cleaned === 'false' || cleaned === '0' || cleaned === 'no' || cleaned === 'off') {
    return false;
  }
  if (cleaned === 'true' || cleaned === '1' || cleaned === 'yes' || cleaned === 'on') {
    return true;
  }
  return defaultValue;
}

const GOOGLE_AUTH_ENABLED = isEnvFlagEnabled(import.meta.env.VITE_AUTH_GOOGLE_ENABLED, true);
const GITHUB_AUTH_ENABLED = isEnvFlagEnabled(import.meta.env.VITE_AUTH_GITHUB_ENABLED, true);
const APPLE_AUTH_ENABLED = isEnvFlagEnabled(import.meta.env.VITE_AUTH_APPLE_ENABLED, false);
const HAS_SOCIAL_AUTH = GOOGLE_AUTH_ENABLED || GITHUB_AUTH_ENABLED || APPLE_AUTH_ENABLED;

interface AuthPageProps {
  initialMode?: 'signup' | 'login';
  lastUsedProvider?: AuthProviderId | null;
  pendingPromptPreview?: string | null;
  supportEmail: string;
  studioDomain: string;
  onBack: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  onAuthenticated: (user: VerifiedPublicUserDTO, provider: AuthProviderId) => void;
}

function mapFirebaseAuthError(err: unknown, providerLabel?: string): string {
  return formatFirebaseAuthError(err, providerLabel);
}

function isAllowedPopupOrigin(origin: string, studioDomain?: string): boolean {
  if (typeof window !== 'undefined' && origin === window.location.origin) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const cleanStudio = (studioDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '');
    if (cleanStudio && (host === cleanStudio || host.endsWith(`.${cleanStudio}`))) {
      return true;
    }
    return (
      host.endsWith('.run.app') ||
      host === 'selvixtech.online' ||
      host.endsWith('.selvixtech.online') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'signup',
  lastUsedProvider,
  pendingPromptPreview,
  studioDomain,
  onBack,
  onOpenLegal,
  onAuthenticated,
}) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode);
  const [step, setStep] = useState<
    'email' | 'password' | 'verify-signup' | 'otp-reset' | 'whatsapp-phone' | 'whatsapp-otp'
  >('email');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  // WhatsApp phone & OTP state (via NextSMS API v2)
  const [waPhone, setWaPhone] = useState('');
  const [waMaskedPhone, setWaMaskedPhone] = useState('');
  const [waOtpCode, setWaOtpCode] = useState('');
  const [waExpiresSec, setWaExpiresSec] = useState(0);
  const [waBusy, setWaBusy] = useState(false);

  // Dual-channel Email + WhatsApp signup verification state
  const [signupPendingUser, setSignupPendingUser] = useState<VerifiedPublicUserDTO | null>(null);
  const [signupMaskedEmail, setSignupMaskedEmail] = useState('');
  const [signupEmailSent, setSignupEmailSent] = useState(false);
  const [signupWaSent, setSignupWaSent] = useState(false);
  const [signupVerifyCode, setSignupVerifyCode] = useState('');
  const [signupVerifyBusy, setSignupVerifyBusy] = useState(false);

  const [busyProvider, setBusyProvider] = useState<AuthProviderId | null>(null);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const githubPopupRef = useRef<Window | null>(null);
  const googlePopupRef = useRef<Window | null>(null);
  const googleOAuthCfgRef = useRef<GoogleOAuthConfigResponse | null>(null);
  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isAllowedPopupOrigin(event.origin, studioDomain)) return;
      const data = event.data as
        | {
            type?: string;
            token?: string;
            user?: VerifiedPublicUserDTO;
            error?: string;
          }
        | undefined;
      if (!data?.type) return;

      if (data.type === 'SELVIX_GITHUB_AUTH_SUCCESS' && data.user && data.token) {
        setPublicSessionToken(data.token);
        setBusyProvider(null);
        setError(null);
        githubPopupRef.current = null;
        onAuthenticatedRef.current(data.user, 'github');
      } else if (data.type === 'SELVIX_GITHUB_AUTH_ERROR') {
        setBusyProvider(null);
        githubPopupRef.current = null;
        setError(data.error || 'Failed to sign in with GitHub.');
      } else if (data.type === 'SELVIX_GOOGLE_AUTH_SUCCESS' && data.user && data.token) {
        setPublicSessionToken(data.token);
        setBusyProvider(null);
        setError(null);
        googlePopupRef.current = null;
        onAuthenticatedRef.current(data.user, 'google');
      } else if (data.type === 'SELVIX_GOOGLE_AUTH_ERROR') {
        setBusyProvider(null);
        googlePopupRef.current = null;
        setError(data.error || 'Failed to sign in with Google.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [studioDomain]);

  useEffect(() => {
    if (busyProvider !== 'github' && busyProvider !== 'google') return;
    const poll = window.setInterval(() => {
      if (busyProvider === 'github' && githubPopupRef.current && githubPopupRef.current.closed) {
        githubPopupRef.current = null;
        setBusyProvider((cur) => (cur === 'github' ? null : cur));
      }
      if (googlePopupRef.current && googlePopupRef.current.closed) {
        googlePopupRef.current = null;
        setBusyProvider((cur) => (cur === 'google' ? null : cur));
      }
    }, 700);
    return () => window.clearInterval(poll);
  }, [busyProvider]);

  useEffect(() => {
    let cancelled = false;

    getGoogleOAuthConfig('public')
      .then((cfg) => {
        if (cancelled) return;
        googleOAuthCfgRef.current = cfg;
        if (cfg.mode === 'gis_client') {
          void preloadGoogleIdentityScript().catch(() => {});
        }
      })
      .catch(() => {});

    if (shouldUseGoogleIdentityPopup()) {
      void preloadGoogleIdentityScript().catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const hasCustomFirebase = Boolean(import.meta.env.VITE_FIREBASE_API_KEY?.trim());
    const allowFirebaseRedirectCheck =
      hasCustomFirebase ||
      host.endsWith('.run.app') ||
      host === 'localhost' ||
      host === '127.0.0.1';

    if (!allowFirebaseRedirectCheck) {
      return () => {
        cancelled = true;
      };
    }

    getRedirectResult(auth)
      .then(async (cred) => {
        if (cancelled || !cred?.user) return;
        const providerId = cred.providerId?.includes('apple') ? 'apple' : 'google';
        setBusyProvider(providerId);
        try {
          const idToken = await cred.user.getIdToken();
          const verified = await verifyFirebaseUserSession(idToken);
          if (!cancelled) {
            onAuthenticatedRef.current(verified, providerId);
          }
        } catch (err) {
          if (!cancelled) {
            setError(mapFirebaseAuthError(err, 'Google sign-in'));
          }
        } finally {
          if (!cancelled) setBusyProvider(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(mapFirebaseAuthError(err, 'Google sign-in'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Google Sign-In bound to active domain (Server OAuth Code -> Dynamic GIS -> Firebase when configured)
  const handleGoogle = async () => {
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('google');

    const cachedCfg = googleOAuthCfgRef.current;

    // 1. If server OAuth is already known active, open popup synchronously so browsers never block it
    if (cachedCfg?.mode === 'server_oauth') {
      const canSameTabRedirect =
        window.self === window.top && !window.location.hostname.toLowerCase().endsWith('.run.app');
      const popup = window.open(
        '',
        'selvix_google_oauth',
        'width=540,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        if (canSameTabRedirect) {
          try {
            const freshCfg = await getGoogleOAuthConfig('public');
            googleOAuthCfgRef.current = freshCfg;
            if (freshCfg.mode === 'server_oauth' && freshCfg.url) {
              window.location.assign(freshCfg.url);
              return;
            }
          } catch (err) {
            setBusyProvider(null);
            setError(err instanceof Error ? err.message : 'Google sign-in failed.');
            return;
          }
        }
        setBusyProvider(null);
        setError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
        return;
      }
      googlePopupRef.current = popup;
      try {
        const freshCfg = await getGoogleOAuthConfig('public');
        googleOAuthCfgRef.current = freshCfg;
        if (freshCfg.mode === 'server_oauth' && freshCfg.url) {
          popup.location.replace(freshCfg.url);
          return;
        }
        popup.close();
        googlePopupRef.current = null;
      } catch (err) {
        popup.close();
        googlePopupRef.current = null;
        setBusyProvider(null);
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
        return;
      }
    }

    // 2. If Firebase Auth popup mode is active (AI Studio preview), invoke signInWithPopup synchronously
    if (cachedCfg?.mode === 'firebase_popup' && !shouldUseGoogleIdentityPopup()) {
      try {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        const idToken = await cred.user.getIdToken();
        const verified = await verifyFirebaseUserSession(idToken);
        onAuthenticated(verified, 'google');
        return;
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setError(mapFirebaseAuthError(err, 'Google sign-in'));
          setBusyProvider(null);
          return;
        }
        if (
          (code === 'auth/internal-error' ||
            code === 'auth/unauthorized-domain' ||
            code === 'auth/operation-not-allowed') &&
          cachedCfg.clientId
        ) {
          try {
            const accessToken = await requestGoogleOAuthAccessToken({
              clientId: cachedCfg.clientId,
              scopes: ['openid', 'email', 'profile'],
              prompt: 'select_account',
            });
            const verified = await verifyGoogleOAuthUserSession(accessToken);
            onAuthenticated(verified, 'google');
            return;
          } catch (gisErr) {
            setError(mapFirebaseAuthError(gisErr, 'Google sign-in'));
            setBusyProvider(null);
            return;
          }
        }
        if (
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment') &&
          !window.location.hostname.endsWith('.run.app') &&
          window.self === window.top
        ) {
          try {
            await signInWithRedirect(auth, googleAuthProvider);
            return;
          } catch (redirectErr) {
            setError(mapFirebaseAuthError(redirectErr, 'Google sign-in'));
            setBusyProvider(null);
            return;
          }
        }
        setError(mapFirebaseAuthError(err, 'Google sign-in'));
        setBusyProvider(null);
        return;
      }
    }

    try {
      // 3. Resolve config and execute server_oauth -> gis_client -> Firebase popup
      const resolvedCfg = cachedCfg ?? (await getGoogleOAuthConfig('public').catch(() => null));
      if (resolvedCfg) {
        googleOAuthCfgRef.current = resolvedCfg;
      }

      if (resolvedCfg?.mode === 'server_oauth' && resolvedCfg.url) {
        const canSameTabRedirect =
          window.self === window.top && !window.location.hostname.toLowerCase().endsWith('.run.app');
        const popup = window.open(
          resolvedCfg.url,
          'selvix_google_oauth',
          'width=540,height=680,menubar=no,toolbar=no,status=no'
        );
        if (!popup) {
          if (canSameTabRedirect) {
            window.location.assign(resolvedCfg.url);
            return;
          }
          setBusyProvider(null);
          setError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
          return;
        }
        googlePopupRef.current = popup;
        return;
      }

      if (resolvedCfg?.mode === 'gis_client' || shouldUseGoogleIdentityPopup()) {
        const accessToken = await requestGoogleOAuthAccessToken({
          clientId: resolvedCfg?.clientId,
          scopes: ['openid', 'email', 'profile'],
          prompt: 'select_account',
        });
        const verified = await verifyGoogleOAuthUserSession(accessToken);
        onAuthenticated(verified, 'google');
        return;
      }

      const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
      const hasCustomFirebase = Boolean(import.meta.env.VITE_FIREBASE_API_KEY?.trim());
      if (!hasCustomFirebase && !host.endsWith('.run.app') && host !== 'localhost' && host !== '127.0.0.1') {
        const expectedCallback =
          resolvedCfg?.redirectUri || `${window.location.origin}/api/auth/google/callback`;
        setError(
          `Google Sign-In is not yet configured for ${window.location.origin}. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (or configure them in Admin Vault > Google OAuth) with Authorized JS Origin ${window.location.origin} and Redirect URI ${expectedCallback}.`
        );
        setBusyProvider(null);
        return;
      }

      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const verified = await verifyFirebaseUserSession(idToken);
      onAuthenticated(verified, 'google');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        !shouldUseGoogleIdentityPopup() &&
        !window.location.hostname.endsWith('.run.app') &&
        window.self === window.top &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleAuthProvider);
          return;
        } catch (redirectErr) {
          setError(mapFirebaseAuthError(redirectErr, 'Google sign-in'));
        }
      } else {
        setError(mapFirebaseAuthError(err, 'Google sign-in'));
      }
      setBusyProvider(null);
    } finally {
      if (!googlePopupRef.current) {
        setBusyProvider(null);
      }
    }
  };

  // Direct Third-Party GitHub OAuth Popup Flow (oauth-integration skill)
  const handleGitHub = async () => {
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('github');
    const authWindow = window.open(
      '',
      'selvix_github_oauth',
      'width=620,height=720,menubar=no,toolbar=no,status=no'
    );
    if (!authWindow) {
      setBusyProvider(null);
      setError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      return;
    }
    githubPopupRef.current = authWindow;
    try {
      const { url } = await getGitHubOAuthUrl();
      authWindow.location.replace(url);
    } catch (err) {
      authWindow.close();
      githubPopupRef.current = null;
      setBusyProvider(null);
      setError(err instanceof Error ? err.message : 'GitHub sign-in failed.');
    }
  };

  const handleApple = async () => {
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('apple');
    try {
      const provider = new OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      const cred = await signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      const verified = await verifyFirebaseUserSession(idToken);
      onAuthenticated(verified, 'apple');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          const provider = new OAuthProvider('apple.com');
          provider.addScope('email');
          provider.addScope('name');
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          setError(mapFirebaseAuthError(redirectErr, 'Apple sign-in'));
        }
      } else {
        setError(mapFirebaseAuthError(err, 'Apple sign-in'));
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleEmailStepContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSent(null);
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setError('Please enter a valid email address to continue.');
      return;
    }
    setEmail(cleaned);
    setStep('password');
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyProvider) return;
    setError(null);
    setResetSent(null);

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'signup' && waPhone.trim().replace(/\D/g, '').length < 9) {
      setError('Weka namba sahihi ya WhatsApp (mfano: 0750012345).');
      return;
    }

    setBusyProvider('email');
    try {
      if (mode === 'signup') {
        const res = await registerWithEmailPassword({
          email: cleanedEmail,
          fullName: fullName.trim(),
          password,
          whatsappPhone: waPhone.trim(),
        });
        if (res.verification?.required) {
          setSignupPendingUser(res.user);
          setSignupMaskedEmail(res.verification.maskedEmail || cleanedEmail);
          setWaMaskedPhone(res.verification.maskedPhone || '');
          setSignupEmailSent(res.verification.emailSent);
          setSignupWaSent(res.verification.whatsappSent);
          setSignupVerifyCode('');
          setOtpCooldown(res.verification.resendCooldownSeconds || 60);
          setResetSent(
            res.verification.whatsappSent && res.verification.emailSent
              ? 'Code ya tarakimu 6 imetumwa kwenye Email na WhatsApp yako.'
              : res.verification.whatsappSent
              ? 'Code ya tarakimu 6 imetumwa kwenye WhatsApp yako.'
              : 'Code ya tarakimu 6 imetumwa kwenye Email yako.'
          );
          setStep('verify-signup');
        } else {
          onAuthenticated(res.user, 'email');
        }
      } else {
        try {
          const res = await loginWithEmailPassword({
            email: cleanedEmail,
            password,
          });
          onAuthenticated(res.user, 'email');
        } catch (loginErr) {
          const code = (loginErr as { code?: string })?.code;
          if (code === 'USE_FIREBASE_FALLBACK') {
            const cred = await signInWithEmailAndPassword(auth, cleanedEmail, password);
            const idToken = await cred.user.getIdToken(true);
            const verified = await verifyFirebaseUserSession(idToken);
            onAuthenticated(verified, 'email');
          } else {
            throw loginErr;
          }
        }
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err, 'Email & Password sign-in'));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleRequestPasswordOtp = async () => {
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('email');
    try {
      const res = await requestPasswordResetOtp(cleanedEmail);
      setStep('otp-reset');
      setOtpCooldown(45);
      setResetSent(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP code.');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleVerifyOtpAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyProvider) return;
    setError(null);

    const cleanedEmail = email.trim().toLowerCase();
    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError('Enter the 6-digit OTP code sent to your email.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusyProvider('email');
    try {
      const res = await verifyPasswordResetOtp({
        email: cleanedEmail,
        otpCode: cleanedOtp,
        newPassword,
      });
      onAuthenticated(res.user, 'email');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify OTP code.');
    } finally {
      setBusyProvider(null);
    }
  };

  const switchMode = (nextMode: 'signup' | 'login') => {
    setMode(nextMode);
    if (step === 'otp-reset') {
      setStep('password');
    }
    setError(null);
    setResetSent(null);
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#05070D] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Subtle Ambient Aura */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-60 dark:opacity-35"
        aria-hidden="true"
      >
        <div
          className="absolute -top-36 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full blur-[120px]"
          style={{
            background:
              'radial-gradient(circle, rgba(37,137,255,0.22) 0%, rgba(249,115,22,0.12) 55%, transparent 80%)',
          }}
        />
      </div>

      {/* Top Navigation Return */}
      <header className="relative z-10 h-16 px-4 sm:px-8 flex items-center justify-between max-w-6xl w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <BrandLogo size={18} className="shrink-0" />
          <span>Back to Selvix AI Builder</span>
        </button>

        <div className="flex items-center gap-3">
          <span
            data-no-translate="true"
            className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:inline"
          >
            {studioDomain}
          </span>
          <LanguageSelector variant="compact" />
        </div>
      </header>

      {/* Main Centered Auth Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[420px] rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-xl shadow-[0_18px_50px_-16px_rgba(11,31,74,0.14)] p-6 sm:p-8 space-y-6">
          {/* Logo & Headline */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="flex flex-col items-center gap-1.5">
              <BrandLogo size={54} className="drop-shadow-[0_6px_18px_rgba(11,87,208,0.22)]" />
              <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#0B57D0] dark:text-[#60A5FA]">
                Selvix AI Builder
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white">
                {step === 'otp-reset'
                  ? 'Reset password with OTP'
                  : step === 'verify-signup'
                  ? 'Thibitisha akaunti yako'
                  : mode === 'signup'
                  ? 'Create your account'
                  : 'Welcome back'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 'otp-reset'
                  ? 'Enter the 6-digit OTP sent to your Email & WhatsApp and set a new password.'
                  : step === 'verify-signup'
                  ? 'Ingiza code ya tarakimu 6 iliyotumwa kwenye Email na WhatsApp yako.'
                  : mode === 'signup'
                  ? 'Start building full-stack apps and websites with Selvix AI Builder.'
                  : 'Sign in to continue to your Selvix AI Builder projects.'}
              </p>
            </div>
          </div>

          {/* Pending Prompt Callout if user started from Landing Hero */}
          {pendingPromptPreview && (
            <div className="rounded-xl border border-[#0B57D0]/20 bg-blue-50/70 dark:bg-[#0B57D0]/15 px-3.5 py-2.5 text-left space-y-0.5">
              <div className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                Ready to build after sign-in
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2">
                &ldquo;{pendingPromptPreview}&rdquo;
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(error)}</span>
            </div>
          )}

          {resetSent && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(resetSent)}</span>
            </div>
          )}

          {/* OAuth Provider Stack */}
          {HAS_SOCIAL_AUTH && step !== 'otp-reset' && step !== 'verify-signup' && (
            <>
              <div className="space-y-2.5">
                {GOOGLE_AUTH_ENABLED && (
                  <div className="relative">
                    <button
                      type="button"
                      disabled={busyProvider !== null}
                      onClick={handleGoogle}
                      className={`w-full h-11 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                        lastUsedProvider === 'google'
                          ? 'border-[#0B57D0]/60 bg-blue-50/40 dark:bg-[#0B57D0]/10 text-slate-900 dark:text-white hover:bg-blue-50/80 dark:hover:bg-[#0B57D0]/20'
                          : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {busyProvider === 'google' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
                      ) : (
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                          />
                        </svg>
                      )}
                      <span>Continue with Google</span>
                      {lastUsedProvider === 'google' && (
                        <span className="text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] ml-auto">
                          Last used
                        </span>
                      )}
                    </button>
                  </div>
                )}

                {GITHUB_AUTH_ENABLED && (
                  <button
                    type="button"
                    disabled={busyProvider !== null}
                    onClick={handleGitHub}
                    className={`w-full h-11 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                      lastUsedProvider === 'github'
                        ? 'border-[#0B57D0]/60 bg-blue-50/40 dark:bg-[#0B57D0]/10 text-slate-900 dark:text-white hover:bg-blue-50/80 dark:hover:bg-[#0B57D0]/20'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {busyProvider === 'github' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fillRule="evenodd"
                          clipRule="evenodd"
                          d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2Z"
                        />
                      </svg>
                    )}
                    <span>Continue with GitHub</span>
                    {lastUsedProvider === 'github' && (
                      <span className="text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] ml-auto">
                        Last used
                      </span>
                    )}
                  </button>
                )}

                {APPLE_AUTH_ENABLED && (
                  <button
                    type="button"
                    disabled={busyProvider !== null}
                    onClick={handleApple}
                    className={`w-full h-11 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                      lastUsedProvider === 'apple'
                        ? 'border-[#0B57D0]/60 bg-blue-50/40 dark:bg-[#0B57D0]/10 text-slate-900 dark:text-white hover:bg-blue-50/80 dark:hover:bg-[#0B57D0]/20'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {busyProvider === 'apple' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                      </svg>
                    )}
                    <span>Continue with Apple</span>
                  </button>
                )}
              </div>

              {/* OR Divider */}
              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
                <span className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  OR
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
              </div>
            </>
          )}

          {/* Progressive Email / Password / 6-Digit OTP / WhatsApp OTP Form */}
          {step === 'email' ? (
            <div className="space-y-3">
              <form onSubmit={handleEmailStepContinue} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    autoComplete="email"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyProvider !== null}
                  className="w-full h-11 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Continue
                </button>
              </form>
            </div>
          ) : step === 'whatsapp-phone' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (waBusy) return;
                setError(null);
                setResetSent(null);
                setWaBusy(true);
                try {
                  const res =
                    mode === 'signup'
                      ? await requestWhatsAppRegisterOtp({
                          phone: waPhone.trim(),
                          fullName: fullName.trim() || undefined,
                          email: email.trim() || undefined,
                        })
                      : await requestWhatsAppLoginOtp(waPhone.trim());
                  setWaMaskedPhone(res.maskedPhone);
                  setWaExpiresSec(res.expiresInSeconds || 300);
                  setOtpCooldown(res.resendCooldownSeconds || 60);
                  setWaOtpCode('');
                  setResetSent(res.message);
                  setStep('whatsapp-otp');
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Imeshindikana kutuma WhatsApp OTP.'
                  );
                } finally {
                  setWaBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {mode === 'signup' ? 'Jisajili kwa WhatsApp OTP' : 'Ingia kwa WhatsApp OTP'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                    setResetSent(null);
                  }}
                  className="text-[#0B57D0] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
                >
                  Tumia Email
                </button>
              </div>

              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Asha Mwangi"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Namba ya WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="0750012345"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={waBusy}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {waBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Tuma Code ya WhatsApp</span>
              </button>
            </form>
          ) : step === 'whatsapp-otp' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (waBusy) return;
                setError(null);
                setWaBusy(true);
                try {
                  const res =
                    mode === 'signup'
                      ? await verifyWhatsAppRegisterOtp({
                          phone: waPhone.trim(),
                          otp: waOtpCode.trim(),
                        })
                      : await verifyWhatsAppLoginOtp({
                          phone: waPhone.trim(),
                          otp: waOtpCode.trim(),
                        });
                  onAuthenticated(res.user, 'email');
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Code ya OTP si sahihi au imeisha.'
                  );
                } finally {
                  setWaBusy(false);
                }
              }}
              className="space-y-3.5"
            >
              <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/60 dark:bg-emerald-950/20 text-xs">
                <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                  {waMaskedPhone || '***'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('whatsapp-phone');
                    setError(null);
                    setResetSent(null);
                  }}
                  className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                >
                  Badilisha
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                    <span>6-Digit WhatsApp OTP</span>
                  </label>
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || waBusy}
                    onClick={async () => {
                      if (otpCooldown > 0 || waBusy) return;
                      setError(null);
                      setWaBusy(true);
                      try {
                        const res =
                          mode === 'signup'
                            ? await requestWhatsAppRegisterOtp({
                                phone: waPhone.trim(),
                                fullName: fullName.trim() || undefined,
                                email: email.trim() || undefined,
                              })
                            : await requestWhatsAppLoginOtp(waPhone.trim());
                        setWaMaskedPhone(res.maskedPhone);
                        setWaExpiresSec(res.expiresInSeconds || 300);
                        setOtpCooldown(res.resendCooldownSeconds || 60);
                        setResetSent(res.message);
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Imeshindikana kutuma tena OTP.'
                        );
                      } finally {
                        setWaBusy(false);
                      }
                    }}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {otpCooldown > 0 ? `Tuma tena (${otpCooldown}s)` : 'Tuma tena OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={waOtpCode}
                  onChange={(e) => setWaOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-12 px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-slate-50/70 dark:bg-[#060B16] text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {waExpiresSec > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1 text-center">
                    Code inaisha muda wake ndani ya dakika {Math.ceil(waExpiresSec / 60)}.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={waBusy}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {waBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Thibitisha &amp; {mode === 'signup' ? 'Unda Akaunti' : 'Ingia'}</span>
              </button>
            </form>
          ) : step === 'verify-signup' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (signupVerifyBusy) return;
                setError(null);
                setSignupVerifyBusy(true);
                try {
                  const res = await verifySignupOtp({
                    email: email.trim().toLowerCase(),
                    otpCode: signupVerifyCode.replace(/\D/g, ''),
                  });
                  onAuthenticated(res.user, 'email');
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : 'Code ya OTP si sahihi au imeisha muda wake.'
                  );
                } finally {
                  setSignupVerifyBusy(false);
                }
              }}
              className="space-y-4"
            >
              {/* Dual delivery badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/50 bg-blue-50/70 dark:bg-blue-950/25 px-3 py-2 flex items-center gap-2 text-xs">
                  <Mail className="w-4 h-4 text-[#0B57D0] dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                      Email {signupEmailSent ? '• Sent' : ''}
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                      {signupMaskedEmail || email}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2 flex items-center gap-2 text-xs">
                  <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      WhatsApp {signupWaSent ? '• Sent' : ''}
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                      {waMaskedPhone || '***'}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                    <span>6-Digit Verification Code</span>
                  </label>
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || signupVerifyBusy}
                    onClick={async () => {
                      if (otpCooldown > 0 || signupVerifyBusy) return;
                      setError(null);
                      setSignupVerifyBusy(true);
                      try {
                        const res = await resendSignupOtp(email.trim().toLowerCase());
                        setSignupEmailSent(res.emailSent);
                        setSignupWaSent(res.whatsappSent);
                        setOtpCooldown(res.resendCooldownSeconds || 60);
                        setResetSent(res.message);
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Imeshindikana kutuma tena OTP.'
                        );
                      } finally {
                        setSignupVerifyBusy(false);
                      }
                    }}
                    className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {otpCooldown > 0 ? `Tuma tena (${otpCooldown}s)` : 'Tuma tena OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={signupVerifyCode}
                  onChange={(e) =>
                    setSignupVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  className="w-full h-12 px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-slate-50/70 dark:bg-[#060B16] text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 text-center">
                  Tumia code iliyotumwa kwenye Email au WhatsApp yako. Inaisha muda wake ndani ya dakika 10.
                </p>
              </div>

              <button
                type="submit"
                disabled={signupVerifyBusy}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {signupVerifyBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Thibitisha &amp; Anza Kutumia</span>
              </button>

              {signupPendingUser && !signupEmailSent && !signupWaSent && (
                <button
                  type="button"
                  onClick={() => onAuthenticated(signupPendingUser, 'email')}
                  className="w-full text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                >
                  Endelea na uthibitishe baadaye
                </button>
              )}
            </form>
          ) : step === 'password' ? (
            <form onSubmit={handleEmailPasswordSubmit} className="space-y-3">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                  {email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                  }}
                  className="text-[#0B57D0] dark:text-[#60A5FA] font-semibold hover:underline shrink-0 ml-2 cursor-pointer"
                >
                  Change
                </button>
              </div>

              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Asha Mwangi"
                      autoComplete="name"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Namba ya WhatsApp</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="0750012345"
                      autoComplete="tel"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Tutakutumia code ya uthibitisho kwenye WhatsApp na Email yako (hata ukisahau nenosiri).
                    </p>
                  </div>
                </>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={busyProvider !== null}
                      onClick={handleRequestPasswordOtp}
                      className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup'
                        ? t('Create password (min 6 chars)')
                        : t('Enter your password')
                    }
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyProvider !== null}
                className="w-full h-11 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {busyProvider === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'signup' ? 'Create Account' : 'Sign In'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndReset} className="space-y-3.5">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                  {email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('password');
                    setError(null);
                    setResetSent(null);
                  }}
                  className="text-[#0B57D0] dark:text-[#60A5FA] font-semibold hover:underline shrink-0 ml-2 cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0B57D0]" />
                    <span>6-Digit OTP (Email &amp; WhatsApp)</span>
                  </label>
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || busyProvider !== null}
                    onClick={handleRequestPasswordOtp}
                    className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full h-12 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t('Create password (min 6 chars)')}
                    autoComplete="new-password"
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#060B16] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showNewPassword ? t('Hide password') : t('Show password')}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyProvider !== null}
                className="w-full h-11 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {busyProvider === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Verify OTP &amp; Reset Password</span>
              </button>
            </form>
          )}

          {/* Switch Signup / Login & Legal */}
          <div className="space-y-4 pt-1 text-center">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {mode === 'signup' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-slate-950 dark:text-white underline underline-offset-2 hover:text-[#0B57D0] cursor-pointer"
                  >
                    Log in
                  </button>
                </>
              ) : (
                <>
                  New to Selvix AI Builder?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-slate-950 dark:text-white underline underline-offset-2 hover:text-[#0B57D0] cursor-pointer"
                  >
                    Create account
                  </button>
                </>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              By signing up you agree to our{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Terms of Service
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>

            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t('SSO & RBAC are available on Business and Enterprise plans')}</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
