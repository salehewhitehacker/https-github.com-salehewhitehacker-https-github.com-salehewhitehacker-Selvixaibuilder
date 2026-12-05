import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GithubAuthProvider,
  OAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import {
  verifyFirebaseUserSession,
  type VerifiedPublicUserDTO,
} from '../services/platformApi.ts';

export type AuthProviderId = 'google' | 'github' | 'apple' | 'email';

interface AuthPageProps {
  initialMode?: 'signup' | 'login';
  lastUsedProvider?: AuthProviderId | null;
  pendingPromptPreview?: string | null;
  supportEmail: string;
  studioDomain: string;
  onBack: () => void;
  onAuthenticated: (user: VerifiedPublicUserDTO, provider: AuthProviderId) => void;
}

function mapFirebaseAuthError(err: unknown, providerLabel?: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return `${providerLabel || 'This sign-in method'} is not enabled yet in Firebase Authentication. Please continue with Google right above.`;
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Log in below.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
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
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with the same email using another provider (try Google).';
  }
  return msg || 'Authentication failed. Please try again.';
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'signup',
  lastUsedProvider,
  pendingPromptPreview,
  supportEmail,
  studioDomain,
  onBack,
  onAuthenticated,
}) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode);
  const [step, setStep] = useState<'email' | 'password'>('email');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busyProvider, setBusyProvider] = useState<AuthProviderId | null>(null);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  const handleGoogle = async () => {
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('google');
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const verified = await verifyFirebaseUserSession(idToken);
      onAuthenticated(verified, 'google');
    } catch (err) {
      setError(mapFirebaseAuthError(err, 'Google sign-in'));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleGitHub = async () => {
    if (busyProvider) return;
    setError(null);
    setResetSent(null);
    setBusyProvider('github');
    try {
      const provider = new GithubAuthProvider();
      provider.addScope('user:email');
      const cred = await signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      const verified = await verifyFirebaseUserSession(idToken);
      onAuthenticated(verified, 'github');
    } catch (err) {
      setError(mapFirebaseAuthError(err, 'GitHub sign-in'));
    } finally {
      setBusyProvider(null);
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
      setError(mapFirebaseAuthError(err, 'Apple sign-in'));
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

    setBusyProvider('email');
    try {
      const cred =
        mode === 'signup'
          ? await createUserWithEmailAndPassword(auth, cleanedEmail, password)
          : await signInWithEmailAndPassword(auth, cleanedEmail, password);

      if (mode === 'signup' && fullName.trim()) {
        await updateProfile(cred.user, { displayName: fullName.trim() }).catch(() => {});
      }

      const idToken = await cred.user.getIdToken(true);
      const verified = await verifyFirebaseUserSession(
        idToken,
        mode === 'signup' ? fullName.trim() : undefined
      );
      onAuthenticated(verified, 'email');
    } catch (err) {
      setError(mapFirebaseAuthError(err, 'Email & Password sign-in'));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleForgotPassword = async () => {
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Enter your email address first to receive a password reset link.');
      return;
    }
    setError(null);
    setResetSent(null);
    try {
      await sendPasswordResetEmail(auth, cleanedEmail);
      setResetSent(`Password reset instructions sent to ${cleanedEmail}.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err, 'Password reset'));
    }
  };

  const switchMode = (nextMode: 'signup' | 'login') => {
    setMode(nextMode);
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
          <span>Back to Selvix AI Studio</span>
        </button>

        <div className="flex items-center gap-3">
          <span data-no-translate="true" className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:inline">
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
            <BrandLogo size={52} className="drop-shadow-[0_6px_18px_rgba(11,87,208,0.22)]" />
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white">
                {mode === 'signup' ? 'Create your account' : 'Welcome back'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {mode === 'signup'
                  ? 'Start building full-stack apps and websites with Selvix AI Studio.'
                  : 'Sign in to continue to your Selvix AI Studio projects.'}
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
          <div className="space-y-2.5">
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

            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={handleGitHub}
              className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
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
            </button>

            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={handleApple}
              className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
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
          </div>

          {/* OR Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
            <span className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
              OR
            </span>
            <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
          </div>

          {/* Progressive Email / Password Form */}
          {step === 'email' ? (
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
          ) : (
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
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline cursor-pointer"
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
                  New to Selvix AI Studio?{' '}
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
                onClick={() => setLegalDoc('terms')}
                className="underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Terms of Service
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>

            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t('SSO & RBAC are available on Business and Enterprise plans')}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Inline Legal Summary Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1222] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {legalDoc === 'terms'
                  ? 'Selvix AI Studio — Terms of Service'
                  : 'Selvix AI Studio — Privacy Policy'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close legal dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2.5 leading-relaxed">
              {legalDoc === 'terms' ? (
                <>
                  <p>
                    Selvix AI Studio lets you generate, edit, preview, export, and publish web applications. You retain ownership of the source code you generate and export from your workspace.
                  </p>
                  <p>
                    Free accounts include starter credits and carry the Selvix badge on published previews. Upgrading to a paid tier removes the badge where configured.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Your authentication tokens, project configurations, and secrets are protected on the server with PostgreSQL Row-Level Security and encrypted credential storage.
                  </p>
                  <p>
                    <span>
                      We only store the profile, project metadata, and usage data needed to operate your workspace. Questions? Contact
                    </span>{' '}
                    <span data-no-translate="true" className="font-mono font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                      {supportEmail}
                    </span>
                    .
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="px-4 py-2 rounded-lg bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
