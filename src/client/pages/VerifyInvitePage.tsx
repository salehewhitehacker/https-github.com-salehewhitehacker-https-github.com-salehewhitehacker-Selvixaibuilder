import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FolderGit2,
  Loader2,
  LogIn,
  MailCheck,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { Project } from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import {
  previewProjectInvitationApi,
  verifyProjectInvitationApi,
  type ProjectInvitationPreviewDTO,
} from '../services/platformApi.ts';

interface VerifyInvitePageProps {
  token: string;
  isAuthenticated: boolean;
  currentUserEmail?: string;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onVerified: (project: Project | null) => void;
  onSwitchAccount: () => void;
  onBackHome: () => void;
}

export const VerifyInvitePage: React.FC<VerifyInvitePageProps> = ({
  token,
  isAuthenticated,
  currentUserEmail,
  onOpenAuth,
  onVerified,
  onSwitchAccount,
  onBackHome,
}) => {
  const [preview, setPreview] = useState<ProjectInvitationPreviewDTO | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingPreview(true);
    setError(null);
    previewProjectInvitationApi(token)
      .then((inv) => {
        if (!cancelled) setPreview(inv);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Kiungo cha mwaliko hakipatikani.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleConfirmVerify = async () => {
    if (verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await verifyProjectInvitationApi(token);
      setVerifiedSuccess(true);
      window.setTimeout(() => {
        onVerified(res.project);
      }, 650);
    } catch (err) {
      const requiresAuth = Boolean((err as { requiresAuth?: boolean })?.requiresAuth);
      if (requiresAuth) {
        onOpenAuth('login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Imeshindwa kuthibitisha mwaliko.');
    } finally {
      setVerifying(false);
    }
  };

  // Auto-verify once authenticated and preview loaded without expiry/revocation
  useEffect(() => {
    if (
      !loadingPreview &&
      preview &&
      !preview.expired &&
      preview.status !== 'revoked' &&
      isAuthenticated &&
      !verifiedSuccess &&
      !verifying &&
      !error
    ) {
      handleConfirmVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingPreview, preview?.id, isAuthenticated]);

  const roleLabel =
    preview?.role === 'editor'
      ? 'Can edit'
      : preview?.role === 'admin'
      ? 'Admin'
      : preview?.role === 'owner'
      ? 'Owner'
      : 'Can view';

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#05070D] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 px-4 sm:px-8 flex items-center justify-between max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1222] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Selvix AI Builder</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1222] shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <BrandLogo size={50} />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Thibitisha Mwaliko wa Mradi
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verify project collaborator access to open the shared workspace in your account.
            </p>
          </div>

          {loadingPreview ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0]" />
              <span>Inakagua kiungo cha mwaliko...</span>
            </div>
          ) : preview ? (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <FolderGit2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {preview.projectName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Mmiliki: <strong className="text-slate-700 dark:text-slate-200">{preview.ownerName}</strong>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <MailCheck className="w-3.5 h-3.5 text-[#0B57D0]" />
                  <span>{preview.inviteeEmailMasked}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {roleLabel}
                </span>
              </div>
            </div>
          ) : null}

          {error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{error}</p>
                {isAuthenticated && currentUserEmail && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="font-semibold underline hover:text-red-900 dark:hover:text-white"
                  >
                    Badili akaunti (sasa umeingia kama {currentUserEmail})
                  </button>
                )}
              </div>
            </div>
          )}

          {verifiedSuccess && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Uthibitisho umekamilika! Inafungua mradi kwenye akaunti yako...</span>
            </div>
          )}

          {!loadingPreview && preview && !preview.expired && preview.status !== 'revoked' && (
            <div className="space-y-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  disabled={verifying || verifiedSuccess}
                  onClick={handleConfirmVerify}
                  className="w-full h-11 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Inathibitisha mwaliko...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Thibitisha &amp; Fungua Mradi</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-center text-slate-600 dark:text-slate-300">
                    Ingia au fungua akaunti kwa barua pepe iliyoalikwa (<strong>{preview.inviteeEmailMasked}</strong>) ili mradi uonekane kwenye akaunti yako.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="w-full h-11 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Ingia ili Kuthibitisha</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070C18] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-slate-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Fungua Akaunti Mpya</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
