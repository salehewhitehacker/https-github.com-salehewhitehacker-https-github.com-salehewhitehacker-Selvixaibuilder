import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Maximize2,
  RefreshCw,
  Rocket,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import type { GeneratedFile, PublishedDeploymentDTO } from '../../shared/types/models.ts';
import { slugifySubdomain } from '../hooks/useProjects.ts';
import {
  fetchPaymentMethods,
  fetchProjectDeployment,
  publishProjectLive,
} from '../services/platformApi.ts';

interface DeployModalProps {
  open: boolean;
  projectId: string;
  ownerUid: string;
  projectName: string;
  files: Record<string, GeneratedFile>;
  currentSlug?: string;
  publishedAt?: string;
  showWatermark?: boolean;
  onSaveSubdomain: (projectId: string, slug: string) => void;
  onOpenFullscreenPreview: () => void;
  onExportZip: () => void;
  onExportCPanelZip?: () => void;
  onClose: () => void;
}

const DEPLOY_DURATION_MS = 25000;

const DEPLOY_STAGES = [
  { threshold: 0, label: 'Packaging project files & dependencies' },
  { threshold: 22, label: 'Optimizing HTML5, CSS & JS production bundle' },
  { threshold: 48, label: 'Provisioning subdomain routing & SSL certificate' },
  { threshold: 74, label: 'Uploading build & syncing Selvix Cloud' },
  { threshold: 92, label: 'Verifying live site health & readiness' },
];

export const DeployModal: React.FC<DeployModalProps> = ({
  open,
  projectId,
  ownerUid,
  projectName,
  files,
  currentSlug,
  publishedAt,
  showWatermark = true,
  onSaveSubdomain,
  onOpenFullscreenPreview,
  onExportZip,
  onExportCPanelZip,
  onClose,
}) => {
  const [slugInput, setSlugInput] = useState(
    currentSlug || slugifySubdomain(projectName)
  );
  const [customDomain, setCustomDomain] = useState('');
  const [deployTarget, setDeployTarget] = useState<'selvix_cloud' | 'external_edge'>('selvix_cloud');
  const [externalCloudAvailable, setExternalCloudAvailable] = useState(false);

  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deployProgress, setDeployProgress] = useState(0);
  const [deployRemainingSec, setDeployRemainingSec] = useState(25);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [liveDeployment, setLiveDeployment] = useState<PublishedDeploymentDTO | null>(null);
  const [publishedToast, setPublishedToast] = useState(false);
  const deployIntervalRef = React.useRef<number | null>(null);
  const deployTimeoutRef = React.useRef<number | null>(null);
  const deployAttemptIdRef = React.useRef(0);

  const clearDeployTimer = () => {
    if (deployIntervalRef.current !== null) {
      window.clearInterval(deployIntervalRef.current);
      deployIntervalRef.current = null;
    }
    if (deployTimeoutRef.current !== null) {
      window.clearTimeout(deployTimeoutRef.current);
      deployTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      deployAttemptIdRef.current += 1;
      clearDeployTimer();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      deployAttemptIdRef.current += 1;
      clearDeployTimer();
      setPublishing(false);
      setDeployProgress(0);
      setDeployRemainingSec(Math.ceil(DEPLOY_DURATION_MS / 1000));
      return;
    }
    setSlugInput(currentSlug || slugifySubdomain(projectName));
    setPublishError(null);
    setPublishedToast(false);

    fetchProjectDeployment(projectId)
      .then((dep) => {
        if (dep) {
          setLiveDeployment(dep);
          setSlugInput(dep.slug);
          setCustomDomain(dep.customDomain || '');
        }
      })
      .catch(() => {});

    fetchPaymentMethods()
      .then((methods) => {
        setExternalCloudAvailable(Boolean(methods.externalCloudAvailable));
      })
      .catch(() => setExternalCloudAvailable(false));
  }, [open, projectId, currentSlug, projectName]);

  if (!open) return null;

  const cleanSlug = slugifySubdomain(slugInput);
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://builder.selvixtech.online';
  const liveAppUrl =
    liveDeployment?.externalUrl || `${origin}/app/${liveDeployment?.slug || cleanSlug}`;
  const fullSubdomainUrl = `https://${cleanSlug}.selvixtech.online`;

  const handleCopy = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePublishLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    clearDeployTimer();
    const attemptId = ++deployAttemptIdRef.current;
    setPublishing(true);
    setPublishError(null);
    setDeployProgress(2);
    setDeployRemainingSec(Math.ceil(DEPLOY_DURATION_MS / 1000));

    const startedAt = Date.now();
    deployIntervalRef.current = window.setInterval(() => {
      if (deployAttemptIdRef.current !== attemptId) return;
      const elapsed = Date.now() - startedAt;
      const ratio = Math.min(1, elapsed / DEPLOY_DURATION_MS);
      const eased = Math.min(99, Math.max(2, Math.round(ratio * 100)));
      const remaining = Math.max(0, Math.ceil((DEPLOY_DURATION_MS - elapsed) / 1000));
      setDeployProgress(eased);
      setDeployRemainingSec(remaining);
    }, 200);

    try {
      const fileEntries = Object.values(files).map((f) => ({
        path: f.path,
        content: f.content,
      }));
      const minimumDelayPromise = new Promise<void>((resolve) => {
        deployTimeoutRef.current = window.setTimeout(resolve, DEPLOY_DURATION_MS);
      });
      const [dep] = await Promise.all([
        publishProjectLive({
          projectId,
          ownerUid,
          slug: cleanSlug,
          title: projectName,
          customDomain: customDomain.trim() || undefined,
          deployTarget,
          files: fileEntries,
        }),
        minimumDelayPromise,
      ]);

      if (deployAttemptIdRef.current !== attemptId) return;

      clearDeployTimer();
      setDeployProgress(100);
      setDeployRemainingSec(0);
      setLiveDeployment(dep);
      setSlugInput(dep.slug);
      onSaveSubdomain(projectId, dep.slug);
      setPublishedToast(true);
      setTimeout(() => setPublishedToast(false), 2500);
    } catch (err) {
      if (deployAttemptIdRef.current !== attemptId) return;
      clearDeployTimer();
      setDeployProgress(0);
      setPublishError(
        err instanceof Error ? err.message : 'Failed to bundle and deploy application.'
      );
    } finally {
      if (deployAttemptIdRef.current === attemptId) {
        clearDeployTimer();
        setPublishing(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-[#05070D] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-modal-title"
    >
      {/* Full-Width Header */}
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Builder</span>
          </button>
          <h3
            id="publish-modal-title"
            className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
          >
            Publish &amp; Deploy Live — {projectName}
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              showWatermark
                ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            {showWatermark ? 'Selvix Viral Badge Active' : 'White-Label (Clean)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close publish view"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#155EEF]/10 text-[#155EEF] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Publish Your App to *.selvixtech.online
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Selvix bundles lightweight HTML5/JS/CSS ready for instant launch on cPanel wildcard subdomains or Selvix Cloud.
                </p>
              </div>
            </div>

            {publishError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{publishError}</span>
              </div>
            )}

            <form onSubmit={handlePublishLive} className="space-y-4">
              {/* Dual Deployment Engine Selector */}
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeployTarget('selvix_cloud')}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    deployTarget === 'selvix_cloud'
                      ? 'border-[#155EEF] bg-blue-50/70 dark:bg-[#155EEF]/15'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Server className="w-3.5 h-3.5 text-[#155EEF]" />
                      Selvix Instant Cloud
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      Recommended
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Instant live launch at /app/{cleanSlug} &amp; {cleanSlug}.selvixtech.online
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => externalCloudAvailable && setDeployTarget('external_edge')}
                  disabled={!externalCloudAvailable}
                  className={`text-left p-3.5 rounded-xl border transition-all disabled:opacity-55 ${
                    deployTarget === 'external_edge'
                      ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-500/15'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Cloud className="w-3.5 h-3.5 text-orange-500" />
                      Private Edge Hosting
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {externalCloudAvailable ? 'Available' : 'Admin Setup Needed'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Global CDN edge distribution managed securely via Selvix Cloud Engine
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Live Subdomain Slug (*.selvixtech.online)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSlugInput(
                      `${slugifySubdomain(projectName)}-${Math.random().toString(36).slice(2, 5)}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#155EEF] dark:text-[#60A5FA] hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Generate unique slug
                </button>
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] overflow-hidden focus-within:ring-2 focus-within:ring-[#155EEF]">
                <span className="pl-4 pr-1 text-xs sm:text-sm font-mono text-slate-400 select-none">
                  https://
                </span>
                <input
                  type="text"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="your-app-name"
                  className="flex-1 min-w-0 py-3 bg-transparent text-sm font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
                />
                <span className="pr-4 pl-2 text-xs font-mono font-semibold text-orange-600 dark:text-orange-400 select-none">
                  .selvixtech.online
                </span>
              </div>

              {/* Optional Custom Domain */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Optional Custom Domain (Pro / White-Label)
                </label>
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="e.g. shop.yourbrand.co.tz"
                  className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {liveDeployment ? 'Live Deployed URL' : 'Target Deployment URL'}
                  </div>
                  <div className="text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-100 truncate">
                    {liveAppUrl}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Wildcard Domain: {fullSubdomainUrl}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(liveAppUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#155EEF]"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>

                  {liveDeployment && (
                    <a
                      href={liveAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Live Site</span>
                    </a>
                  )}

                  <button
                    type="submit"
                    disabled={publishing}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#155EEF] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                  >
                    {publishing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="tabular-nums">Deploying... {deployProgress}%</span>
                      </>
                    ) : (
                      <>
                        <Rocket className="w-3.5 h-3.5" />
                        <span>
                          {publishedToast
                            ? 'Deployed Live!'
                            : liveDeployment
                            ? 'Republish Live'
                            : 'Publish & Deploy Live'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {publishing && (
                <div className="rounded-xl border border-blue-200 dark:border-[#155EEF]/40 bg-blue-50/70 dark:bg-[#155EEF]/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#155EEF] dark:text-[#60A5FA]" />
                      <span>Building &amp; deploying to {cleanSlug}.selvixtech.online</span>
                    </div>
                    <span className="font-mono font-semibold text-[#155EEF] dark:text-[#60A5FA] tabular-nums">
                      {deployProgress}% · ~{deployRemainingSec}s left
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#155EEF] to-orange-500 transition-all duration-200 ease-out"
                      style={{ width: `${deployProgress}%` }}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-1.5 pt-0.5">
                    {DEPLOY_STAGES.map((stage, idx) => {
                      const nextThreshold = DEPLOY_STAGES[idx + 1]?.threshold ?? 100;
                      const isDone = deployProgress >= nextThreshold;
                      const isActive =
                        deployProgress >= stage.threshold && deployProgress < nextThreshold;
                      return (
                        <div
                          key={stage.label}
                          className={`flex items-center gap-2 text-[11px] ${
                            isDone
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : isActive
                              ? 'text-slate-900 dark:text-white font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                          ) : isActive ? (
                            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#155EEF]" />
                          ) : (
                            <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            </span>
                          )}
                          <span className="truncate">{stage.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(liveDeployment || publishedAt) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {liveDeployment
                      ? `Last deployed ${new Date(liveDeployment.updatedAt).toLocaleString()} · ${liveDeployment.filesCount} bundled files`
                      : `Configured ${new Date(publishedAt!).toLocaleString()}`}
                  </span>
                  {liveDeployment && (
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {liveDeployment.visitsCount.toLocaleString()} live visits tracked
                    </span>
                  )}
                </div>
              )}
            </form>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Server className="w-4 h-4 text-orange-500" />
                <span>cPanel Wildcard &amp; Live Analytics</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Every deployed app at <span className="font-mono font-semibold">{cleanSlug}.selvixtech.online</span> and <span className="font-mono font-semibold">/app/{cleanSlug}</span> includes live visitor tracking inside your SELVIX Analytics dashboard with zero vendor lock-in.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Preview or Clean ZIP Export
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Download a zero-Node cPanel bundle (HTML5 + Tailwind + PHP) or full Vite + React source on desktop.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullscreenPreview();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#155EEF]" />
                  <span>Full Preview</span>
                </button>
                {onExportCPanelZip && (
                  <button
                    type="button"
                    onClick={() => {
                      onExportCPanelZip();
                      onClose();
                    }}
                    className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>cPanel ZIP (HTML/PHP)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onExportZip();
                    onClose();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Vite + React ZIP</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

