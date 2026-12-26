import React, { useEffect, useRef, useState } from 'react';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { auth, formatFirebaseAuthError, googleAuthProvider } from '../../lib/firebase.ts';
import {
  preloadGoogleIdentityScript,
  requestGoogleOAuthAccessToken,
  shouldUseGoogleIdentityPopup,
} from '../../lib/googleIdentity.ts';
import type { AdminSessionInfo } from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import {
  bootstrapOwnerAdmin,
  getAdminAuthStatus,
  loginAdminWithFirebase,
  loginAdminWithGoogleOAuth,
  loginAdminWithPassword,
  resendAdminMfa,
  verifyAdminMfa,
  type AdminMfaChallengeResponse,
} from '../services/adminApi.ts';
import {
  getGoogleOAuthConfig,
  type GoogleOAuthConfigResponse,
} from '../services/platformApi.ts';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: AdminSessionInfo) => void;
  onBackToApp: () => void;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onAuthenticated,
  onBackToApp,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  // Never pre-fill or expose any owner email or default username in frontend code
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);

  // Dual-channel MFA state (WhatsApp OTP + Email OTP simultaneously)
  const [mfaChallenge, setMfaChallenge] = useState<AdminMfaChallengeResponse | null>(null);
  const [whatsappOtp, setWhatsappOtp] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [expiresCountdown, setExpiresCountdown] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;
  const googlePopupRef = useRef<Window | null>(null);
  const googleOAuthCfgRef = useRef<GoogleOAuthConfigResponse | null>(null);

  useEffect(() => {
    if (!mfaChallenge?.requiresMfa) return;
    if (expiresCountdown <= 0 && resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setExpiresCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mfaChallenge?.requiresMfa, expiresCountdown > 0, resendCooldown > 0]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof window !== 'undefined') {
        const isAllowed =
          event.origin === window.location.origin ||
          event.origin.endsWith('.selvixtech.online') ||
          event.origin.endsWith('.run.app');
        if (!isAllowed) return;
      }
      const data = event.data as
        | {
            type?: string;
            token?: string;
            user?: AdminSessionInfo;
            error?: string;
          }
        | undefined;
      if (!data?.type) return;

      if (data.type === 'SELVIX_ADMIN_GOOGLE_AUTH_SUCCESS' && data.token && data.user) {
        googlePopupRef.current = null;
        setGoogleLoading(false);
        setError(null);
        onAuthenticatedRef.current(data.token, data.user);
      } else if (data.type === 'SELVIX_ADMIN_GOOGLE_AUTH_ERROR') {
        googlePopupRef.current = null;
        setGoogleLoading(false);
        setError(data.error || 'Google Admin sign-in failed.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (!googleLoading) return;
    const poll = window.setInterval(() => {
      if (googlePopupRef.current && googlePopupRef.current.closed) {
        googlePopupRef.current = null;
        setGoogleLoading(false);
      }
    }, 700);
    return () => window.clearInterval(poll);
  }, [googleLoading]);

  useEffect(() => {
    getAdminAuthStatus()
      .then((status) => {
        setNeedsBootstrap(status.needsBootstrap);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to check admin status.');
      })
      .finally(() => setLoadingStatus(false));

    getGoogleOAuthConfig('admin')
      .then((cfg) => {
        googleOAuthCfgRef.current = cfg;
        if (cfg.mode === 'gis_client') {
          void preloadGoogleIdentityScript().catch(() => {});
        }
      })
      .catch(() => {});

    if (shouldUseGoogleIdentityPopup()) {
      void preloadGoogleIdentityScript().catch(() => {});
      return;
    }

    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const hasCustomFirebase = Boolean(import.meta.env.VITE_FIREBASE_API_KEY?.trim());
    if (!hasCustomFirebase && !host.endsWith('.run.app') && host !== 'localhost' && host !== '127.0.0.1') {
      return;
    }

    getRedirectResult(auth)
      .then(async (cred) => {
        if (!cred?.user) return;
        setGoogleLoading(true);
        try {
          const idToken = await cred.user.getIdToken();
          const verified = await loginAdminWithFirebase(idToken);
          onAuthenticatedRef.current(verified.token, verified.user);
        } catch (err) {
          setError(formatFirebaseAuthError(err, 'Google Admin verification'));
        } finally {
          setGoogleLoading(false);
        }
      })
      .catch(() => {});
  }, []);

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await bootstrapOwnerAdmin({
        username: username.trim(),
        password,
        ownerEmail: ownerEmail.trim(),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await loginAdminWithPassword({
        username: username.trim(),
        password,
        totpCode: requiresTwoFactor ? totpCode.trim() : undefined,
      });

      if (res.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setInfoMsg(res.message || 'Enter your 6-digit authenticator code.');
        setSubmitting(false);
        return;
      }

      if (res.requiresMfa && res.challengeId) {
        setMfaChallenge(res);
        setWhatsappOtp('');
        setEmailOtp('');
        setExpiresCountdown(res.expiresInSeconds ?? 300);
        setResendCooldown(res.resendCooldownSeconds ?? 60);
        setInfoMsg(res.message || 'Verification codes sent.');
        setSubmitting(false);
        return;
      }

      if (res.token && res.user) {
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !mfaChallenge?.challengeId) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyAdminMfa({
        challengeId: mfaChallenge.challengeId,
        whatsappCode: mfaChallenge.channels?.whatsapp.required ? whatsappOtp.trim() : undefined,
        emailCode: mfaChallenge.channels?.email.required ? emailOtp.trim() : undefined,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification codes.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaResend = async () => {
    if (resending || resendCooldown > 0 || !mfaChallenge?.challengeId) return;
    setError(null);
    setResending(true);
    try {
      const res = await resendAdminMfa(mfaChallenge.challengeId);
      setMfaChallenge(res);
      setWhatsappOtp('');
      setEmailOtp('');
      setExpiresCountdown(res.expiresInSeconds ?? 300);
      setResendCooldown(res.resendCooldownSeconds ?? 60);
      setInfoMsg(res.message || 'New verification codes sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend codes.');
    } finally {
      setResending(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);

    const cachedCfg = googleOAuthCfgRef.current;

    if (cachedCfg?.mode === 'server_oauth') {
      const popup = window.open(
        '',
        'selvix_admin_google_oauth',
        'width=540,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setGoogleLoading(false);
        setError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
        return;
      }
      googlePopupRef.current = popup;
      try {
        const freshCfg = await getGoogleOAuthConfig('admin');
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
        setGoogleLoading(false);
        setError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
        return;
      }
    }

    if (cachedCfg?.mode === 'firebase_popup' && !shouldUseGoogleIdentityPopup()) {
      try {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        const idToken = await cred.user.getIdToken();
        const verified = await loginAdminWithFirebase(idToken);
        onAuthenticated(verified.token, verified.user);
        return;
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setError(formatFirebaseAuthError(err, 'Google Admin verification'));
          setGoogleLoading(false);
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
            const verified = await loginAdminWithGoogleOAuth(accessToken);
            onAuthenticated(verified.token, verified.user);
            return;
          } catch (gisErr) {
            setError(formatFirebaseAuthError(gisErr, 'Google Admin verification'));
            setGoogleLoading(false);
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
            setError(formatFirebaseAuthError(redirectErr, 'Google Admin verification'));
            setGoogleLoading(false);
            return;
          }
        }
        setError(formatFirebaseAuthError(err, 'Google Admin verification'));
        setGoogleLoading(false);
        return;
      }
    }

    try {
      const resolvedCfg = cachedCfg ?? (await getGoogleOAuthConfig('admin').catch(() => null));
      if (resolvedCfg) {
        googleOAuthCfgRef.current = resolvedCfg;
      }

      if (resolvedCfg?.mode === 'server_oauth' && resolvedCfg.url) {
        const popup = window.open(
          resolvedCfg.url,
          'selvix_admin_google_oauth',
          'width=540,height=680,menubar=no,toolbar=no,status=no'
        );
        if (!popup) {
          setGoogleLoading(false);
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
        const verified = await loginAdminWithGoogleOAuth(accessToken);
        onAuthenticated(verified.token, verified.user);
        return;
      }

      const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
      const hasCustomFirebase = Boolean(import.meta.env.VITE_FIREBASE_API_KEY?.trim());
      if (!hasCustomFirebase && !host.endsWith('.run.app') && host !== 'localhost' && host !== '127.0.0.1') {
        setError(
          `Google Admin SSO requires Google Client ID & Secret configured in Admin Vault (Callback: ${resolvedCfg?.redirectUri || `${window.location.origin}/api/auth/google/callback`}). Sign in with Admin Username & Password first to save them.`
        );
        setGoogleLoading(false);
        return;
      }

      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const verified = await loginAdminWithFirebase(idToken);
      onAuthenticated(verified.token, verified.user);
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
          setError(formatFirebaseAuthError(redirectErr, 'Google Admin verification'));
        }
      } else {
        setError(formatFirebaseAuthError(err, 'Google Admin verification'));
      }
      setGoogleLoading(false);
    } finally {
      if (!googlePopupRef.current) {
        setGoogleLoading(false);
      }
    }
  };

  const waReq = Boolean(mfaChallenge?.channels?.whatsapp.required);
  const emailReq = Boolean(mfaChallenge?.channels?.email.required);

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-[#05070D] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={26} />
          <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            SELVIX ADMIN
          </span>
        </div>

        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Builder</span>
        </button>
      </header>

      {/* Main Centered Admin Authentication Surface */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md rounded-2xl p-[1.5px] bg-gradient-to-br from-[#2589FF]/80 via-slate-300/60 dark:via-slate-600/30 to-[#F97316]/80 shadow-xl">
          <div className="rounded-[15px] bg-white dark:bg-[#0B1222] p-6 sm:p-8 space-y-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Restricted Administrative Access</span>
                </div>
                <BrandLogo size={34} className="shrink-0" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {mfaChallenge?.requiresMfa
                  ? 'Verify Your Identity'
                  : needsBootstrap
                    ? 'Initialize Super Admin'
                    : 'Admin Console Sign-In'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {mfaChallenge?.requiresMfa
                  ? waReq && emailReq
                    ? 'Code mbili tofauti zimetumwa kwa wakati mmoja. Weka zote mbili ili kuendelea.'
                    : 'Weka code ya tarakimu 6 iliyotumwa kuthibitisha akaunti yako.'
                  : needsBootstrap
                    ? 'Claim initial authorized Super Admin ownership and lock the bootstrap route.'
                    : 'Server-verified RBAC authentication with multi-factor verification and audit logging.'}
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {infoMsg && !error && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 p-3 text-xs text-blue-800 dark:text-blue-200">
                {infoMsg}
              </div>
            )}

            {loadingStatus ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
                <span>Verifying server security state...</span>
              </div>
            ) : mfaChallenge?.requiresMfa ? (
              <form onSubmit={handleMfaVerifySubmit} className="space-y-4">
                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-orange-500" />
                    <span>Muda uliobaki</span>
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      expiresCountdown <= 30
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {expiresCountdown > 0 ? formatCountdown(expiresCountdown) : 'IMEISHA'}
                  </span>
                </div>

                {waReq && (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                        <span>WhatsApp OTP</span>
                      </span>
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {mfaChallenge.channels?.whatsapp.maskedDestination || '***'}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={whatsappOtp}
                      onChange={(e) => setWhatsappOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {!mfaChallenge.channels?.whatsapp.sent && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Utumaji wa WhatsApp haukukamilika. Hakikisha mipangilio ya NextSMS iko tayari.
                      </p>
                    )}
                  </div>
                )}

                {emailReq && (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-blue-500" />
                        <span>Email OTP</span>
                      </span>
                      <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">
                        {mfaChallenge.channels?.email.maskedDestination || '***@***.***'}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-blue-300 dark:border-blue-700/60 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {!mfaChallenge.channels?.email.sent && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Utumaji wa Email OTP haukukamilika. Hakikisha provider ya barua pepe imesanidiwa.
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || expiresCountdown <= 0}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {waReq && emailReq
                      ? 'Verify Both Codes & Enter Console'
                      : 'Verify Code & Enter Console'}
                  </span>
                </button>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallenge(null);
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    Rudi nyuma
                  </button>
                  <button
                    type="button"
                    onClick={handleMfaResend}
                    disabled={resending || resendCooldown > 0}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B57D0] hover:text-blue-500 disabled:opacity-50 transition-colors"
                  >
                    {resending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {resendCooldown > 0
                        ? `Tuma tena (${resendCooldown}s)`
                        : 'Tuma code mpya'}
                    </span>
                  </button>
                </div>
              </form>
            ) : needsBootstrap ? (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Authorized Owner Email
                  </label>
                  <input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="Enter authorized owner email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Choose admin username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Set Super Admin Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose your Super Admin password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                  <span>Claim Super Admin &amp; Enter Console</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter admin username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                  />
                </div>

                {requiresTwoFactor && (
                  <div>
                    <label className="block text-xs font-semibold text-orange-600 dark:text-orange-400 mb-1">
                      Two-Factor Authenticator Code (6 digits)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-xl border border-orange-300 dark:border-orange-500/40 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {requiresTwoFactor ? 'Verify 2FA & Sign In' : 'Sign In to Admin Panel'}
                  </span>
                </button>
              </form>
            )}

            {!mfaChallenge?.requiresMfa && (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
                  <span className="shrink mx-3 text-[11px] text-slate-400">or verify via SSO</span>
                  <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleAdminLogin}
                  disabled={googleLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] hover:border-[#0B57D0] text-slate-800 dark:text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {googleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4 text-orange-500" />
                  )}
                  <span>Sign in with Google SSO</span>
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
