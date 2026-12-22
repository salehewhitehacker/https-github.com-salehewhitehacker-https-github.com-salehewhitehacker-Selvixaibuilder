import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  Maximize2,
  RefreshCw,
  Rocket,
  Server,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type {
  DeploymentLogEntry,
  DeploymentRunDTO,
  GeneratedFile,
  PublishedDeploymentDTO,
} from '../../shared/types/models.ts';
import { slugifySubdomain } from '../hooks/useProjects.ts';
import { getClientDomainConfig } from '../services/domainRuntime.ts';
import {
  deployProjectNative,
  fetchDeploymentInfrastructure,
  fetchProjectDeployment,
  generateUniqueDeploymentSlug,
} from '../services/platformApi.ts';
import {
  DEPLOY_ANALYSIS_DURATION_MS,
  DeployAnalysisPanel,
} from './DeployAnalysisPanel.tsx';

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
  onOpenDeploymentDashboard?: () => void;
  onExportZip: () => void;
  onExportCPanelZip?: () => void;
  onClose: () => void;
}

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
  onOpenDeploymentDashboard,
  onExportZip,
  onExportCPanelZip,
  onClose,
}) => {
  const [slugInput, setSlugInput] = useState(currentSlug || slugifySubdomain(projectName));
  const [customDomain, setCustomDomain] = useState('');
  const [baseDomain, setBaseDomain] = useState(() => getClientDomainConfig().publishDomain);
  const [infraNotice, setInfraNotice] = useState(
    'Preview Deployment Mode is active. No VPS, Docker, or Cloudflare credentials are required during development.'
  );

  const [copied, setCopied] = useState(false);
  const [slugChecking, setSlugChecking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [analysisElapsedMs, setAnalysisElapsedMs] = useState(0);
  const [pendingServerLogs, setPendingServerLogs] = useState<DeploymentLogEntry[] | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [liveDeployment, setLiveDeployment] = useState<PublishedDeploymentDTO | null>(null);
  const [latestRun, setLatestRun] = useState<DeploymentRunDTO | null>(null);
  const activeRunSeqRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      activeRunSeqRef.current += 1;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setPublishing(false);
      setAnalysisElapsedMs(0);
      setPendingServerLogs(null);
      return;
    }
    setSlugInput(currentSlug || slugifySubdomain(projectName));
    setPublishError(null);
    setPublishNotice(null);

    fetchProjectDeployment(projectId)
      .then((dep) => {
        if (dep) {
          setLiveDeployment(dep);
          setSlugInput(dep.slug);
          setCustomDomain(dep.customDomain || '');
        }
      })
      .catch(() => {});

    fetchDeploymentInfrastructure()
      .then((infra) => {
        setBaseDomain(infra.hostingBaseDomain || getClientDomainConfig().publishDomain);
        setInfraNotice(infra.noticeMessage);
      })
      .catch(() => {});

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, projectId, currentSlug, projectName]);

  if (!open) return null;

  const cleanSlug = slugifySubdomain(slugInput || projectName);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const localPreviewUrl = `${origin}/app/${liveDeployment?.slug || cleanSlug}`;
  const futureProductionUrl = `https://${cleanSlug}.${baseDomain}`;

  const handleGenerateUniqueSlug = async () => {
    setSlugChecking(true);
    setPublishError(null);
    try {
      const check = await generateUniqueDeploymentSlug({
        slug: slugInput || projectName,
        name: projectName,
        projectId,
      });
      const nextSlug = check.available ? check.alternatives[0] || check.suggestedSlug : check.suggestedSlug;
      setSlugInput(nextSlug);
      if (check.reason) {
        setPublishNotice(`${check.reason} Suggested unique slug: "${nextSlug}".`);
      } else {
        setPublishNotice(`Unique subdomain "${nextSlug}.${baseDomain}" is available.`);
      }
    } catch {
      setSlugInput(`${slugifySubdomain(projectName)}-${Math.random().toString(36).slice(2, 5)}`);
    } finally {
      setSlugChecking(false);
    }
  };

  const handleCopy = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;

    const seq = ++activeRunSeqRef.current;
    const startedAt = Date.now();
    setPublishing(true);
    setAnalysisElapsedMs(0);
    setPendingServerLogs(null);
    setLatestRun(null);
    setPublishError(null);
    setPublishNotice(null);

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    timerRef.current = window.setInterval(() => {
      if (activeRunSeqRef.current !== seq) return;
      const elapsed = Date.now() - startedAt;
      setAnalysisElapsedMs(Math.min(DEPLOY_ANALYSIS_DURATION_MS, elapsed));
    }, 100);

    try {
      const fileEntries = Object.values(files).map((f) => ({
        path: f.path,
        content: f.content,
      }));
      const resPromise = deployProjectNative({
        projectId,
        ownerUid,
        slug: cleanSlug,
        title: projectName,
        customDomain: customDomain.trim() || null,
        environment: 'local_dev',
        triggerType: liveDeployment ? 'redeploy' : 'manual',
        files: fileEntries,
      }).then((res) => {
        if (activeRunSeqRef.current === seq && res.run?.logs) {
          setPendingServerLogs(res.run.logs);
        }
        return res;
      });

      const minAnalysisWait = new Promise<void>((resolve) => {
        const remaining = Math.max(0, DEPLOY_ANALYSIS_DURATION_MS - (Date.now() - startedAt));
        window.setTimeout(resolve, remaining);
      });

      const [res] = await Promise.all([resPromise, minAnalysisWait]);
      if (activeRunSeqRef.current !== seq) return;

      setAnalysisElapsedMs(DEPLOY_ANALYSIS_DURATION_MS);
      setLatestRun(res.run);
      if (res.deployment) {
        setLiveDeployment(res.deployment);
        setSlugInput(res.deployment.slug);
        onSaveSubdomain(projectId, res.deployment.slug);
      }

      if (!res.ok) {
        if (res.requiresVpsSetup) {
          setPublishNotice(res.message);
        } else {
          setPublishError(res.message);
        }
      } else {
        setPublishNotice(res.message);
      }
    } catch (err) {
      const remaining = Math.max(0, DEPLOY_ANALYSIS_DURATION_MS - (Date.now() - startedAt));
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
      if (activeRunSeqRef.current !== seq) return;
      setPublishError(
        err instanceof Error ? err.message : 'Failed to run Selvix deployment pipeline.'
      );
    } finally {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (activeRunSeqRef.current === seq) {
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
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Builder</span>
          </button>
          <h3
            id="publish-modal-title"
            className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
          >
            Selvix Deploy — {projectName}
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenDeploymentDashboard && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDeploymentDashboard();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]"
            >
              <Terminal className="w-3.5 h-3.5 text-[#0B57D0]" />
              <span>Deployment Dashboard</span>
            </button>
          )}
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
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Native Selvix Deployment Engine
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {showWatermark ? 'Selvix Viral Badge Active · ' : 'White-Label Build · '}
                    Supports HTML, CSS, JS, React &amp; Vite with zero third-party lock-in.
                  </p>
                </div>
              </div>
            </div>

            {/* Honest Hosting Status Banner */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3.5 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <Info className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
              <span>{infraNotice}</span>
            </div>

            {publishError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{publishError}</span>
              </div>
            )}

            {publishNotice && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-600/40 bg-amber-50 dark:bg-amber-950/25 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{publishNotice}</span>
              </div>
            )}

            <form onSubmit={handleDeploy} className="space-y-4">
              <div className="rounded-xl border border-[#0B57D0]/30 bg-blue-50/70 dark:bg-[#0B57D0]/15 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Server className="w-3.5 h-3.5 text-[#0B57D0]" />
                    <span>Unique Subdomain: {cleanSlug}.{baseDomain}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Every project publishes at its own subdomain (<span className="font-mono">https://{cleanSlug}.{baseDomain}</span>), never a URL path like <span className="font-mono">{baseDomain}/{cleanSlug}</span>.
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  Ready Now
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Subdomain Slug (*.{baseDomain})
                </label>
                <button
                  type="button"
                  disabled={slugChecking}
                  onClick={handleGenerateUniqueSlug}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${slugChecking ? 'animate-spin' : ''}`} />
                  {slugChecking ? 'Checking...' : 'Generate unique slug'}
                </button>
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] overflow-hidden focus-within:ring-2 focus-within:ring-[#0B57D0]">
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
                  .{baseDomain}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Optional Custom Domain (Prepared for VPS Nginx + SSL)
                </label>
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="e.g. app.yourbusiness.com"
                  className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Published Subdomain URL
                  </div>
                  <div className="text-xs sm:text-sm font-mono font-semibold text-slate-900 dark:text-white truncate">
                    {futureProductionUrl}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    Local Preview: {localPreviewUrl}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(futureProductionUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Subdomain URL</span>
                      </>
                    )}
                  </button>

                  {liveDeployment && (
                    <a
                      href={liveDeployment.livePath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Local Preview</span>
                    </a>
                  )}

                  <button
                    type="submit"
                    disabled={publishing}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                  >
                    {publishing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="tabular-nums">
                          Analyzing ({Math.max(1, Math.ceil((DEPLOY_ANALYSIS_DURATION_MS - analysisElapsedMs) / 1000))}s)...
                        </span>
                      </>
                    ) : (
                      <>
                        <Rocket className="w-3.5 h-3.5" />
                        <span>{liveDeployment ? 'Redeploy Website' : 'Deploy Website'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {(publishing || latestRun) && (
                <DeployAnalysisPanel
                  projectName={projectName}
                  filesCount={Object.keys(files).length}
                  analyzing={publishing}
                  elapsedMs={publishing ? analysisElapsedMs : DEPLOY_ANALYSIS_DURATION_MS}
                  serverLogs={publishing ? pendingServerLogs : latestRun?.logs ?? null}
                  finalStatus={
                    publishing
                      ? null
                      : latestRun?.status === 'failed'
                      ? 'failed'
                      : 'ready'
                  }
                />
              )}

              {(liveDeployment || publishedAt) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {liveDeployment
                      ? `Last built ${new Date(liveDeployment.updatedAt).toLocaleString()} · ${liveDeployment.filesCount} files`
                      : `Configured ${new Date(publishedAt!).toLocaleString()}`}
                  </span>
                  {liveDeployment && (
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {liveDeployment.visitsCount.toLocaleString()} preview visits
                    </span>
                  )}
                </div>
              )}
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Preview or Export Portable Web Archive
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Download a portable Universal Web Bundle (.zip) for any host or Vite + React source anytime.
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
                <Maximize2 className="w-3.5 h-3.5 text-[#0B57D0]" />
                <span>Full Preview</span>
              </button>
              {onExportCPanelZip && (
                <button
                  type="button"
                  onClick={() => {
                    onExportCPanelZip();
                    onClose();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Universal Web ZIP</span>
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
      </main>
    </div>
  );
};
