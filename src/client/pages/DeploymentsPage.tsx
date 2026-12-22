import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  ExternalLink,
  FolderGit2,
  Globe,
  History,
  Info,
  Layers,
  Loader2,
  Menu,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Server,
  Settings2,
  Shield,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  AppRoute,
  DeploymentEnvironment,
  DeploymentFramework,
  DeploymentLogEntry,
  DeploymentRunDTO,
  Project,
  UserProfile,
} from '../../shared/types/models.ts';
import { slugifySubdomain } from '../hooks/useProjects.ts';
import { getClientDomainConfig } from '../services/domainRuntime.ts';
import {
  deleteProjectDeploymentNative,
  deployProjectNative,
  generateUniqueDeploymentSlug,
  inspectDeploymentWorkspace,
  redeployProjectNative,
  removeCustomDomainNative,
  rollbackProjectNative,
  unpublishProjectDeploymentNative,
  updateDeploymentBuildConfig,
  verifyCustomDomainNative,
  verifyProductionDeploymentUrl,
  type DeploymentWorkspacePayload,
} from '../services/platformApi.ts';
import type {
  CustomDomainVerificationDTO,
  ProductionUrlVerificationDTO,
} from '../../shared/types/models.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import {
  DEPLOY_ANALYSIS_DURATION_MS,
  DeployAnalysisPanel,
} from '../components/DeployAnalysisPanel.tsx';

interface DeploymentsPageProps {
  projects: Project[];
  activeProject: Project | null;
  userProfile: UserProfile;
  onSelectProject: (projectId: string) => void;
  onUpdateSubdomain: (projectId: string, slug: string) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenMobileMenu: () => void;
}

type DashboardSection = 'overview' | 'logs' | 'history' | 'config' | 'settings';

const EIGHT_STEP_WORKFLOW = [
  { step: 1, title: 'Collect Files' },
  { step: 2, title: 'Validate Structure' },
  { step: 3, title: 'Detect Framework' },
  { step: 4, title: 'Prepare Config' },
  { step: 5, title: 'Isolated Build' },
  { step: 6, title: 'Prepare Output' },
  { step: 7, title: 'Publish' },
  { step: 8, title: 'Live URL Ready' },
];

export const DeploymentsPage: React.FC<DeploymentsPageProps> = ({
  projects,
  activeProject,
  userProfile,
  onSelectProject,
  onUpdateSubdomain,
  onNavigate,
  onOpenMobileMenu,
}) => {
  const selectedProject = activeProject ?? projects[0] ?? null;

  const [section, setSection] = useState<DashboardSection>('overview');
  const [workspace, setWorkspace] = useState<DeploymentWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [analysisElapsedMs, setAnalysisElapsedMs] = useState(0);
  const [pendingServerLogs, setPendingServerLogs] = useState<DeploymentLogEntry[] | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const activeRunSeqRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      activeRunSeqRef.current += 1;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [slugChecking, setSlugChecking] = useState(false);
  const [verifyingUrl, setVerifyingUrl] = useState(false);
  const [urlVerification, setUrlVerification] = useState<ProductionUrlVerificationDTO | null>(null);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [domainVerification, setDomainVerification] = useState<CustomDomainVerificationDTO | null>(null);
  const [unpublishing, setUnpublishing] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    mode: 'live' | 'run';
    runId?: string;
    label: string;
  } | null>(null);

  // Editable deployment settings & build configuration form state
  const [slugInput, setSlugInput] = useState('');
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [autoSslEnabled, setAutoSslEnabled] = useState(true);
  const [environmentMode, setEnvironmentMode] = useState<DeploymentEnvironment>('local_dev');
  const [frameworkInput, setFrameworkInput] = useState<DeploymentFramework>('auto');
  const [buildCommandInput, setBuildCommandInput] = useState('vite build');
  const [installCommandInput, setInstallCommandInput] = useState('npm ci');
  const [outputDirInput, setOutputDirInput] = useState('dist');
  const [rootDirInput, setRootDirInput] = useState('.');
  const [nodeVersionInput, setNodeVersionInput] = useState('22');

  const syncFormFromWorkspace = useCallback((data: DeploymentWorkspacePayload) => {
    setSlugInput(data.config.slug);
    setCustomDomainInput(data.config.customDomain || '');
    setAutoSslEnabled(data.config.autoSslEnabled);
    setEnvironmentMode(data.config.environmentMode);
    setFrameworkInput(data.config.framework);
    setBuildCommandInput(data.config.buildCommand);
    setInstallCommandInput(data.config.installCommand);
    setOutputDirInput(data.config.outputDirectory);
    setRootDirInput(data.config.rootDirectory);
    setNodeVersionInput(data.config.nodeVersion);
    setSelectedRunId((prev) =>
      prev && data.history.some((r) => r.id === prev) ? prev : data.history[0]?.id ?? null
    );
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!selectedProject) return;
    setLoading(true);
    try {
      const files = Object.values(selectedProject.files).map((f) => ({
        path: f.path,
        content: f.content,
      }));
      const data = await inspectDeploymentWorkspace({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
        name: selectedProject.name,
        slug: selectedProject.subdomainSlug || slugifySubdomain(selectedProject.name),
        files,
      });
      setWorkspace(data);
      syncFormFromWorkspace(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load deployment dashboard.',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedProject, userProfile.id, syncFormFromWorkspace]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeRun: DeploymentRunDTO | null = useMemo(() => {
    if (!workspace?.history.length) return null;
    if (selectedRunId) {
      const match = workspace.history.find((r) => r.id === selectedRunId);
      if (match) return match;
    }
    return workspace.history[0];
  }, [workspace, selectedRunId]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleDeploy = async (trigger: 'manual' | 'redeploy') => {
    if (!selectedProject || deploying) return;
    const seq = ++activeRunSeqRef.current;
    const startedAt = Date.now();
    setDeploying(true);
    setAnalysisElapsedMs(0);
    setPendingServerLogs(null);
    setFeedback(null);
    const targetEnv: DeploymentEnvironment = 'local_dev';

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    timerRef.current = window.setInterval(() => {
      if (activeRunSeqRef.current !== seq) return;
      setAnalysisElapsedMs(Math.min(DEPLOY_ANALYSIS_DURATION_MS, Date.now() - startedAt));
    }, 100);

    try {
      const files = Object.values(selectedProject.files).map((f) => ({
        path: f.path,
        content: f.content,
      }));

      const resPromise = (
        trigger === 'redeploy'
          ? redeployProjectNative({
              projectId: selectedProject.id,
              ownerUid: userProfile.id,
              slug: slugifySubdomain(slugInput || selectedProject.name),
              title: selectedProject.name,
              environment: targetEnv,
              files,
            })
          : deployProjectNative({
              projectId: selectedProject.id,
              ownerUid: userProfile.id,
              slug: slugifySubdomain(slugInput || selectedProject.name),
              title: selectedProject.name,
              customDomain: customDomainInput.trim() || null,
              environment: targetEnv,
              triggerType: 'manual',
              files,
            })
      ).then((res) => {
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

      if (res.deployment?.slug) {
        onUpdateSubdomain(selectedProject.id, res.deployment.slug);
      }

      if (!res.ok) {
        setFeedback({
          type: res.requiresVpsSetup ? 'warn' : 'err',
          text: res.message,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: res.message,
        });
      }

      setSelectedRunId(res.run.id);
      setSection('logs');
      await loadWorkspace();
    } catch (err) {
      const remaining = Math.max(0, DEPLOY_ANALYSIS_DURATION_MS - (Date.now() - startedAt));
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
      if (activeRunSeqRef.current !== seq) return;
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Deployment workflow failed.',
      });
    } finally {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (activeRunSeqRef.current === seq) {
        setDeploying(false);
      }
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || savingConfig) return;
    setSavingConfig(true);
    setFeedback(null);
    try {
      const cleanSlug = slugifySubdomain(slugInput || selectedProject.name);
      const updated = await updateDeploymentBuildConfig({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
        slug: cleanSlug,
        framework: frameworkInput,
        buildCommand: buildCommandInput,
        installCommand: installCommandInput,
        outputDirectory: outputDirInput,
        rootDirectory: rootDirInput,
        nodeVersion: nodeVersionInput,
        customDomain: customDomainInput.trim() || null,
        autoSslEnabled,
        environmentMode,
      });
      onUpdateSubdomain(selectedProject.id, updated.slug);
      setFeedback({ type: 'ok', text: 'Deployment settings and build configuration saved.' });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save configuration.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRollback = async (runId: string) => {
    if (!selectedProject || deploying) return;
    setDeploying(true);
    setFeedback(null);
    try {
      const res = await rollbackProjectNative({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
        runId,
      });
      setSelectedRunId(res.run.id);
      setFeedback({
        type: 'ok',
        text: `Rolled back live preview to version v${res.run.versionNumber}.`,
      });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Rollback failed.',
      });
    } finally {
      setDeploying(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedProject || !deleteConfirm) return;
    const target = deleteConfirm;
    setDeleteConfirm(null);
    try {
      await deleteProjectDeploymentNative({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
        runId: target.mode === 'run' ? target.runId : undefined,
      });
      setFeedback({
        type: 'ok',
        text:
          target.mode === 'run'
            ? 'Deployment run removed from history.'
            : 'Live deployment removed cleanly.',
      });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete deployment.',
      });
    }
  };

  const handleGenerateUniqueSlug = async () => {
    if (!selectedProject) return;
    setSlugChecking(true);
    setFeedback(null);
    try {
      const check = await generateUniqueDeploymentSlug({
        slug: slugInput || selectedProject.name,
        name: selectedProject.name,
        projectId: selectedProject.id,
      });
      const nextSlug = check.available ? check.alternatives[0] || check.suggestedSlug : check.suggestedSlug;
      setSlugInput(nextSlug);
      setFeedback({
        type: check.reason ? 'warn' : 'ok',
        text: check.reason
          ? `${check.reason} Suggested unique slug: "${nextSlug}".`
          : `Subdomain "${nextSlug}" is available.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to check subdomain uniqueness.',
      });
    } finally {
      setSlugChecking(false);
    }
  };

  const handleUnpublish = async () => {
    if (!selectedProject || unpublishing) return;
    setUnpublishing(true);
    setFeedback(null);
    try {
      await unpublishProjectDeploymentNative({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
      });
      setUrlVerification(null);
      setFeedback({
        type: 'ok',
        text: 'Project unpublished safely. Deployment history remains intact for future republishing.',
      });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to unpublish deployment.',
      });
    } finally {
      setUnpublishing(false);
    }
  };

  const handleVerifyProductionUrl = async () => {
    if (!selectedProject || verifyingUrl) return;
    setVerifyingUrl(true);
    setFeedback(null);
    try {
      const verification = await verifyProductionDeploymentUrl({
        projectId: selectedProject.id,
        slug: workspace?.deployment?.slug || slugifySubdomain(slugInput || selectedProject.name),
        customDomain: customDomainInput.trim() || null,
      });
      setUrlVerification(verification);
      setFeedback({
        type: verification.verified ? 'ok' : 'warn',
        text: verification.message,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to verify production URL.',
      });
    } finally {
      setVerifyingUrl(false);
    }
  };

  const handleVerifyCustomDomain = async () => {
    if (!selectedProject || verifyingDomain) return;
    const domain = customDomainInput.trim();
    if (!domain) {
      setFeedback({ type: 'warn', text: 'Enter a custom domain before running verification.' });
      return;
    }
    setVerifyingDomain(true);
    setFeedback(null);
    try {
      const result = await verifyCustomDomainNative({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
        customDomain: domain,
      });
      setDomainVerification(result);
      setFeedback({
        type: result.verified ? 'ok' : 'warn',
        text: result.message,
      });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Custom domain verification failed.',
      });
    } finally {
      setVerifyingDomain(false);
    }
  };

  const handleRemoveCustomDomain = async () => {
    if (!selectedProject) return;
    try {
      await removeCustomDomainNative({
        projectId: selectedProject.id,
        ownerUid: userProfile.id,
      });
      setCustomDomainInput('');
      setDomainVerification(null);
      setFeedback({ type: 'ok', text: 'Custom domain mapping removed.' });
      await loadWorkspace();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove custom domain.',
      });
    }
  };

  if (!selectedProject) {
    return (
      <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#05070D]">
        <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenMobileMenu}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">Deployments</h1>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
          <Server className="w-10 h-10 text-slate-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            No Project Selected for Deployment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
            Generate or open a website project first, then deploy it in preview mode or reserve its future domain.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
          >
            Go to AI Builder Home
          </button>
        </div>
      </div>
    );
  }

  const infra = workspace?.infrastructure;
  const liveDep = workspace?.deployment;
  const validation = workspace?.validationPreview;
  const baseDomain = infra?.hostingBaseDomain || getClientDomainConfig().publishDomain;
  const cleanSlug = slugifySubdomain(slugInput || selectedProject.name);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const localPreviewUrl = liveDep ? `${origin}${liveDep.livePath}` : `${origin}/app/${cleanSlug}`;
  const futureProductionUrl = `https://${liveDep?.slug || cleanSlug}.${baseDomain}`;
  const latestReadyRun = workspace?.history.find((r) => r.status === 'ready') ?? null;

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#05070D] overflow-y-auto">
      {/* Top Bar Contract: Context / Project Switcher — Single Primary Action */}
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white whitespace-nowrap">
              Selvix Deployments
            </h1>
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <select
              value={selectedProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="Select project to manage deployments"
              className="max-w-[200px] sm:max-w-[260px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] text-xs font-semibold text-slate-900 dark:text-white truncate"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('builder')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Open Code</span>
          </button>

          {liveDep && (
            <button
              type="button"
              disabled={deploying}
              onClick={() => handleDeploy('redeploy')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${deploying ? 'animate-spin' : ''}`} />
              <span>Redeploy</span>
            </button>
          )}

          <button
            type="button"
            disabled={deploying}
            onClick={() => handleDeploy('manual')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {deploying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="tabular-nums">
                  Analyzing ({Math.max(1, Math.ceil((DEPLOY_ANALYSIS_DURATION_MS - analysisElapsedMs) / 1000))}s)...
                </span>
              </>
            ) : (
              <>
                <Rocket className="w-3.5 h-3.5" />
                <span>Deploy Website</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-7 space-y-6">
        {/* Preview Deployment Status Notice */}
        <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                Preview Deployment Mode
              </span>
              <span aria-hidden="true">·</span>
              <span>Reserved domain structure: *.{baseDomain}</span>
              <span aria-hidden="true">·</span>
              <span>No deployment credentials required</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {infra?.noticeMessage ||
                'Preview Deployment Mode is active. No VPS, Docker, or Cloudflare credentials are required during development—future VPS and custom-domain support remains ready.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 self-start lg:self-auto">
            <Check className="w-3.5 h-3.5" />
            <span>Preview Ready</span>
          </div>
        </section>

        {feedback && (
          <div
            className={`rounded-xl border p-4 flex items-start justify-between gap-3 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                : feedback.type === 'warn'
                ? 'border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                : 'border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'ok' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : feedback.type === 'warn' ? (
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-semibold opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0D1322] border border-slate-200 dark:border-white/10">
            {(
              [
                { id: 'overview', label: 'Overview', icon: Globe },
                { id: 'logs', label: 'Build Logs', icon: Terminal },
                { id: 'history', label: `History (${workspace?.history.length ?? 0})`, icon: History },
                { id: 'config', label: 'Build Config & Sandbox', icon: Layers },
                { id: 'settings', label: 'Domains & Settings', icon: Settings2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    section === tab.id
                      ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {liveDep && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deploying}
                onClick={() => handleDeploy('redeploy')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${deploying ? 'animate-spin' : ''}`} />
                <span>Redeploy</span>
              </button>
              {liveDep.status === 'active' && (
                <button
                  type="button"
                  disabled={unpublishing}
                  onClick={handleUnpublish}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/50 bg-white dark:bg-[#0D1322] text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-60"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{unpublishing ? 'Unpublishing...' : 'Unpublish'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirm({
                    mode: 'live',
                    label: `Remove live local deployment for "${selectedProject.name}" (/app/${liveDep.slug})? Build history remains intact unless deleted individually.`,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-white dark:bg-[#0D1322] text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Deployment</span>
              </button>
            </div>
          )}
        </div>

        {deploying && (
          <DeployAnalysisPanel
            projectName={selectedProject.name}
            filesCount={Object.keys(selectedProject.files).length}
            analyzing={deploying}
            elapsedMs={analysisElapsedMs}
            serverLogs={pendingServerLogs}
          />
        )}

        {loading && !workspace ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
            <span>Inspecting project structure &amp; deployment records...</span>
          </div>
        ) : (
          <>
            {/* TAB 1: OVERVIEW */}
            {section === 'overview' && (
              <div className="space-y-6">
                {/* 4 KPI Summary Row */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Deployment Status</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white">
                      {deploying
                        ? 'Building'
                        : liveDep
                        ? liveDep.status === 'suspended'
                          ? 'Suspended'
                          : liveDep.status === 'unpublished'
                          ? 'Unpublished'
                          : urlVerification
                          ? urlVerification.accurateStatus
                          : 'Preview Ready'
                        : 'Not Deployed'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {liveDep
                        ? `${liveDep.visitsCount.toLocaleString()} preview visits`
                        : 'Run local build to test'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Detected Framework</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white uppercase font-mono">
                      {validation?.framework || workspace?.config.detectedFramework || 'react-vite'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                      Entry: {validation?.entryFile || 'src/App.tsx'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Latest Bundle</div>
                    <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {latestReadyRun
                        ? `${(latestReadyRun.bundleSizeBytes / 1024).toFixed(1)} KB`
                        : `${Object.keys(selectedProject.files).length} files`}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {latestReadyRun
                        ? `v${latestReadyRun.versionNumber} · ${latestReadyRun.durationMs}ms build`
                        : 'Ready for compilation'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Hosting Mode</div>
                    <div className="text-lg font-bold text-[#0B57D0] dark:text-[#60A5FA]">
                      Preview Mode
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      *.{baseDomain} reserved for launch
                    </div>
                  </div>
                </div>

                {/* Live Website URL vs Future Selvix Hosting Domain Card */}
                <div className="grid lg:grid-cols-2 gap-5">
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Live Website &amp; Domain Endpoints
                      </h2>
                      <span className="text-xs font-mono text-slate-500">
                        {liveDep ? 'Local Build Active' : 'Pending First Deploy'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-white/10">
                      <div className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Published Subdomain URL (*.{baseDomain})
                          </div>
                          <div className="text-xs sm:text-sm font-mono font-semibold text-slate-900 dark:text-white truncate">
                            {futureProductionUrl}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Unique subdomain format — e.g. <span className="font-mono">myshop.{baseDomain}</span> (never a URL path)
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={verifyingUrl}
                            onClick={handleVerifyProductionUrl}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] disabled:opacity-60"
                          >
                            <Shield className="w-3.5 h-3.5 text-[#0B57D0]" />
                            <span>{verifyingUrl ? 'Checking...' : 'Verify URL'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy('future-url', futureProductionUrl)}
                            className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#0B57D0] shrink-0"
                            title={`Copy subdomain URL (${baseDomain})`}
                          >
                            {copiedKey === 'future-url' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Local Preview URL (Testing Only)
                          </div>
                          <div className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 truncate">
                            {localPreviewUrl}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy('local-url', localPreviewUrl)}
                            className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#0B57D0]"
                            title="Copy Local Preview URL"
                          >
                            {copiedKey === 'local-url' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {liveDep && (
                            <a
                              href={liveDep.livePath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Preview</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Custom Domain
                          </div>
                          <div className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                            {workspace?.config.customDomain || 'Not configured'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSection('settings')}
                          className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline shrink-0"
                        >
                          Configure
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 8-Step Native Pipeline Summary */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Selvix 8-Step Deployment Pipeline
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSection('logs')}
                        className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                      >
                        Inspect Build Logs
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {EIGHT_STEP_WORKFLOW.map((item) => {
                        const matchedLogs = activeRun?.logs.filter((l) => l.step === item.step) ?? [];
                        const hasErr = matchedLogs.some((l) => l.level === 'error');
                        const hasWarn = matchedLogs.some((l) => l.level === 'warn');
                        const isDone =
                          activeRun?.status === 'ready' ||
                          matchedLogs.some((l) => l.level === 'success' || l.level === 'info');

                        return (
                          <div
                            key={item.step}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14]"
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {item.step}. {item.title}
                            </span>
                            <span
                              className={`text-[11px] font-mono font-semibold ${
                                hasErr
                                  ? 'text-red-600 dark:text-red-400'
                                  : hasWarn
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : isDone
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {hasErr ? 'Failed' : hasWarn ? 'Pending' : isDone ? 'Passed' : 'Queued'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={deploying}
                        onClick={() => handleDeploy('manual')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Deploy Preview</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BUILD LOGS */}
            {section === 'logs' && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Build &amp; Deployment Logs
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {activeRun
                        ? `Run ${activeRun.id} · Version v${activeRun.versionNumber} · ${activeRun.environment === 'vps_production' ? 'VPS Production' : 'Local Dev Preview'}`
                        : 'Trigger a deployment to stream real step-by-step build logs.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {workspace && workspace.history.length > 0 && (
                      <select
                        value={activeRun?.id || ''}
                        onChange={(e) => setSelectedRunId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] text-xs font-mono text-slate-800 dark:text-slate-200"
                      >
                        {workspace.history.map((run) => (
                          <option key={run.id} value={run.id}>
                            v{run.versionNumber} · {run.status} ({run.environment})
                          </option>
                        ))}
                      </select>
                    )}

                    {activeRun && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'logs',
                            activeRun.logs
                              .map(
                                (l) =>
                                  `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.stage}] ${l.message}`
                              )
                              .join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {copiedKey === 'logs' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Copy Logs</span>
                      </button>
                    )}
                  </div>
                </div>

                {!activeRun ? (
                  <div className="p-12 text-center space-y-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No build logs recorded yet for this project.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDeploy('manual')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>Deploy Website</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-[#070B14] text-slate-200 p-5 font-mono text-xs space-y-2 overflow-x-auto">
                    {activeRun.logs.map((entry, idx) => (
                      <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-3 leading-relaxed">
                        <span className="text-slate-500 tabular-nums shrink-0">
                          {new Date(entry.timestamp).toLocaleTimeString()}
                        </span>
                        <span
                          className={`uppercase font-semibold w-16 shrink-0 ${
                            entry.level === 'error'
                              ? 'text-red-400'
                              : entry.level === 'warn'
                              ? 'text-amber-400'
                              : entry.level === 'success'
                              ? 'text-emerald-400'
                              : 'text-blue-400'
                          }`}
                        >
                          [{entry.level}]
                        </span>
                        <span className="text-slate-400 shrink-0 w-36 truncate">
                          {entry.step}. {entry.stage}
                        </span>
                        <span className="text-slate-100 break-words">{entry.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: DEPLOYMENT HISTORY */}
            {section === 'history' && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Deployment History &amp; Rollbacks
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Every build run is versioned and stored with isolated bundle artifacts for instant rollback.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deploying}
                    onClick={() => handleDeploy('redeploy')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${deploying ? 'animate-spin' : ''}`} />
                    <span>New Redeploy</span>
                  </button>
                </div>

                {!workspace || workspace.history.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No deployments exist for this project yet.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Version</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold">Environment</th>
                          <th className="py-2.5 px-4 font-semibold">Framework</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Size</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Duration</th>
                          <th className="py-2.5 px-4 font-semibold">Created</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {workspace.history.map((run) => {
                          const isCurrentActive = liveDep?.activeRunId === run.id;
                          return (
                            <tr key={run.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                v{run.versionNumber} · {run.triggerType}
                                {isCurrentActive && (
                                  <span className="ml-2 text-[11px] font-sans font-semibold text-emerald-600 dark:text-emerald-400">
                                    Active
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-semibold capitalize">
                                <span
                                  className={
                                    run.status === 'ready'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : run.status === 'failed'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }
                                >
                                  {run.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                                {run.environment === 'vps_production' ? 'VPS Production' : 'Local Dev'}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                                {run.framework}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {run.bundleSizeBytes > 0
                                  ? `${(run.bundleSizeBytes / 1024).toFixed(1)} KB`
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {run.durationMs}ms
                              </td>
                              <td className="py-3 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                                {new Date(run.createdAt).toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedRunId(run.id);
                                      setSection('logs');
                                    }}
                                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]"
                                  >
                                    Logs
                                  </button>
                                  {run.status === 'ready' && (
                                    <a
                                      href={`/app/${run.slug}?run=${encodeURIComponent(run.id)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]"
                                    >
                                      Preview
                                    </a>
                                  )}
                                  {run.status === 'ready' && !isCurrentActive && (
                                    <button
                                      type="button"
                                      disabled={deploying}
                                      onClick={() => handleRollback(run.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Rollback</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteConfirm({
                                        mode: 'run',
                                        runId: run.id,
                                        label: `Delete deployment version v${run.versionNumber} (${run.id})?`,
                                      })
                                    }
                                    className="p-1.5 rounded text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                                    title="Delete deployment run"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: PROJECT BUILD CONFIGURATION & DOCKER/NGINX SANDBOX */}
            {section === 'config' && (
              <div className="grid lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleSaveConfig}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4"
                >
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Project Build Configuration
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Configure framework detection, build command, output folder, and runtime isolation parameters.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Framework Preset
                      </label>
                      <select
                        value={frameworkInput}
                        onChange={(e) => setFrameworkInput(e.target.value as DeploymentFramework)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      >
                        <option value="auto">
                          Auto-Detect ({workspace?.config.detectedFramework || 'react-vite'})
                        </option>
                        <option value="react-vite">React + Vite</option>
                        <option value="react">React SPA</option>
                        <option value="vite">Vite Web App</option>
                        <option value="html-css-js">HTML / CSS / JavaScript</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Target Node.js Version
                      </label>
                      <select
                        value={nodeVersionInput}
                        onChange={(e) => setNodeVersionInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      >
                        <option value="22">Node 22 LTS (Recommended)</option>
                        <option value="20">Node 20 LTS</option>
                        <option value="18">Node 18</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Build Command
                      </label>
                      <select
                        value={buildCommandInput}
                        onChange={(e) => setBuildCommandInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      >
                        <option value="vite build">vite build</option>
                        <option value="npm run build">npm run build</option>
                        <option value="npx vite build">npx vite build</option>
                        <option value="static-pack">static-pack (HTML/CSS/JS)</option>
                        <option value="none">none (raw static files)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Output Directory
                      </label>
                      <input
                        type="text"
                        value={outputDirInput}
                        onChange={(e) => setOutputDirInput(e.target.value)}
                        placeholder="dist"
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Install Command
                      </label>
                      <input
                        type="text"
                        value={installCommandInput}
                        onChange={(e) => setInstallCommandInput(e.target.value)}
                        placeholder="npm ci"
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Root Directory
                      </label>
                      <input
                        type="text"
                        value={rootDirInput}
                        onChange={(e) => setRootDirInput(e.target.value)}
                        placeholder="."
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Security Isolation Limits */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Shield className="w-3.5 h-3.5 text-[#0B57D0]" />
                      <span>Isolated Build Limits (Enforced per Deployment)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-white/10">
                        CPU: {infra?.limits.maxCpuCores || '1.0'} vCPU
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-white/10">
                        RAM: {infra?.limits.maxMemoryMb || 512} MB
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-white/10">
                        Timeout: {infra?.limits.maxBuildTimeoutSec || 60}s
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingConfig ? 'Saving...' : 'Save Build Config'}</span>
                    </button>
                  </div>
                </form>

                {/* Project Structure & Build Inspection Card */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Project Structure &amp; Validation
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Automatic entry detection and pre-bundle safety checks for HTML, CSS, JS, React &amp; Vite.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                    {[
                      { label: 'Detected Framework', val: validation?.framework || 'react-vite' },
                      { label: 'Entry File', val: validation?.entryFile || 'None detected' },
                      { label: 'Files Analyzed', val: String(validation?.filesAnalyzed ?? 0) },
                      { label: 'package.json', val: validation?.hasPackageJson ? 'Present' : 'Optional (static)' },
                      { label: 'index.html', val: validation?.hasIndexHtml ? 'Present' : 'Auto-generated shell' },
                      { label: 'Stylesheets (CSS)', val: validation?.hasCss ? 'Detected' : 'Inline / Tailwind' },
                    ].map((row) => (
                      <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">{row.label}</span>
                        <span className="font-mono text-slate-900 dark:text-white font-semibold">{row.val}</span>
                      </div>
                    ))}
                  </div>

                  {validation && validation.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-300/60 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                      {validation.warnings.map((w, i) => (
                        <div key={i}>{w}</div>
                      ))}
                    </div>
                  )}

                  {validation && validation.errors.length > 0 && (
                    <div className="rounded-lg border border-red-300/60 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 p-3 text-xs text-red-700 dark:text-red-300 space-y-1">
                      {validation.errors.map((err, i) => (
                        <div key={i}>{err}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: DEPLOYMENT SETTINGS & DOMAINS */}
            {section === 'settings' && (
              <div className="grid lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleSaveConfig}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4"
                >
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Domain &amp; Deployment Settings
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Configure your {baseDomain} project subdomain and optional custom domain for future VPS routing.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Project Subdomain ({baseDomain})
                      </label>
                      <button
                        type="button"
                        disabled={slugChecking}
                        onClick={handleGenerateUniqueSlug}
                        className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline disabled:opacity-60"
                      >
                        {slugChecking ? 'Checking...' : 'Generate unique slug'}
                      </button>
                    </div>
                    <div className="flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] overflow-hidden">
                      <span className="pl-3 pr-1 text-xs font-mono text-slate-400">https://</span>
                      <input
                        type="text"
                        value={slugInput}
                        onChange={(e) => setSlugInput(e.target.value)}
                        className="flex-1 min-w-0 py-2.5 bg-transparent text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
                      />
                      <span className="pr-3 pl-1 text-xs font-mono font-semibold text-orange-600 dark:text-orange-400">
                        .{baseDomain}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Custom Domain (Optional)
                    </label>
                    <input
                      type="text"
                      value={customDomainInput}
                      onChange={(e) => setCustomDomainInput(e.target.value)}
                      placeholder="e.g. shop.yourcompany.com"
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={verifyingDomain || !customDomainInput.trim()}
                        onClick={handleVerifyCustomDomain}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] disabled:opacity-50"
                      >
                        <Shield className="w-3.5 h-3.5 text-[#0B57D0]" />
                        <span>{verifyingDomain ? 'Verifying DNS...' : 'Verify Custom Domain'}</span>
                      </button>
                      {(workspace?.config.customDomain || customDomainInput.trim()) && (
                        <button
                          type="button"
                          onClick={handleRemoveCustomDomain}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-xs font-semibold text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    {domainVerification && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] p-3 text-[11px] font-mono space-y-1 text-slate-700 dark:text-slate-300">
                        <div>TXT Host: {domainVerification.txtRecordHost}</div>
                        <div className="break-all">TXT Value: {domainVerification.txtRecordValue}</div>
                        <div>CNAME Target: {domainVerification.cnameTarget}</div>
                        <div>SSL Status: {domainVerification.sslStatus}</div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Saved in your project configuration; verified DNS routing activates when pointed to your production host.
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Automatic HTTPS / SSL Preference
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Saved for post-launch custom domain routing
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoSslEnabled}
                      onChange={(e) => setAutoSslEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#0B57D0]"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingConfig ? 'Saving...' : 'Save Domain Settings'}</span>
                    </button>
                  </div>
                </form>

                {/* Future VPS Roadmap & Architecture Readiness */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <FolderGit2 className="w-4 h-4 text-orange-500" />
                    <span>Selvix Hosting Capabilities (Pre-Wired Architecture)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Your deployment database schema and build orchestrator already reserve fields and endpoints for your future Linux VPS expansion:
                  </p>

                  <div className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                    {[
                      {
                        label: 'Domain Structure',
                        val: `${baseDomain} · ${cleanSlug}.${baseDomain} · Custom Domains`,
                      },
                      {
                        label: 'Current Environment',
                        val: 'Preview Mode (/app/<slug>) · Zero credentials needed',
                      },
                      {
                        label: 'SSL & Custom Domains',
                        val: 'Saved in PostgreSQL · Ready for future launch',
                      },
                      {
                        label: 'Version History & Rollback',
                        val: 'Multi-version artifacts enabled now',
                      },
                      {
                        label: 'Future Runtimes & Billing',
                        val: 'Node.js runtime, DB provisioning, Hosting plans & Deployment credits',
                      },
                    ].map((row) => (
                      <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {row.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 text-right">
                          {row.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title={deleteConfirm?.mode === 'run' ? 'Delete Deployment Run' : 'Delete Live Deployment'}
        description={deleteConfirm?.label || ''}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
};
