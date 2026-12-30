import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Cpu,
  Download,
  Eye,
  Globe,
  History,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Redo2,
  Save,
  Server,
  Settings,
  Share2,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  detectProjectStack,
  getStackCatalogEntry,
} from '../../shared/runtime/stackCatalog.ts';
import type {
  AIExecutionMode,
  AIExecutionStreamEvent,
  AIImplementationPlan,
  AIUsageRecord,
  AIWorkspaceMode,
  AppRoute,
  AutonomousIntelligenceSnapshot,
  CollaboratorRole,
  ConversationMessage,
  DatabaseTargetId,
  DomainConfigDTO,
  GeneratedFile,
  GeneratedMediaItem,
  LinkAccessPermission,
  Project,
  ProjectCollaborator,
  ProjectStackId,
  ProjectVisibility,
  PromptAttachment,
  SelectedPreviewElement,
  UserProfile,
  WatermarkEntitlementDTO,
} from '../../shared/types/models.ts';
import {
  hasBuiltWebsiteProject,
  isPaidNoWatermarkTier,
} from '../../shared/watermark/selvixBadge.ts';
import { getClientDomainConfig } from '../services/domainRuntime.ts';
import { serializeAttachmentsForHistory } from '../hooks/useAttachments.ts';
import type { ThemeMode } from '../hooks/useTheme.ts';
import type { WorkspaceSettings } from '../services/projectStorage.ts';
import {
  cancelAIBuildRun,
  fetchAIBuildJob,
  fetchRecentAIBuildJobs,
  generateProjectWithAIStream,
  reconnectAIBuildJobStream,
} from '../services/apiClient.ts';
import { fetchWatermarkEntitlements } from '../services/platformApi.ts';
import { exportProjectAsZip, exportUniversalWebBundle } from '../services/zipExporter.ts';
import { AIChatPanel, type ChatComposerMode } from '../features/chat/AIChatPanel.tsx';
import { CodeEditorPanel } from '../features/editor/CodeEditorPanel.tsx';
import { AutonomousInsightsDrawer } from '../features/intelligence/AutonomousInsightsDrawer.tsx';
import { LivePreviewPanel } from '../features/preview/LivePreviewPanel.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { DeployModal } from '../components/DeployModal.tsx';
import { RenameModal } from '../components/RenameModal.tsx';
import { ShareProjectModal } from '../components/ShareProjectModal.tsx';
import { StackLogoBadge } from '../components/StackLogoBadge.tsx';
import { StackSelectorModal } from '../components/StackSelectorModal.tsx';
import { useStackStudioLogos } from '../hooks/useStackStudioLogos.ts';

interface PersistedActiveAiRun {
  runId: string;
  mode: AIWorkspaceMode;
  promptText: string;
  startedAtMs: number;
}

const activeRunStorageKey = (projectId: string) => `selvix_active_ai_run:${projectId}`;
const appliedRunsStorageKey = (projectId: string) => `selvix_applied_ai_runs:${projectId}`;

function readPersistedActiveRun(projectId: string): PersistedActiveAiRun | null {
  try {
    const raw = window.localStorage.getItem(activeRunStorageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedActiveAiRun;
    if (!parsed || typeof parsed.runId !== 'string' || !parsed.runId) return null;
    // Ignore stale entries older than 2 hours
    if (Date.now() - (parsed.startedAtMs || 0) > 2 * 60 * 60 * 1000) {
      window.localStorage.removeItem(activeRunStorageKey(projectId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writePersistedActiveRun(projectId: string, entry: PersistedActiveAiRun | null): void {
  try {
    if (!entry) {
      window.localStorage.removeItem(activeRunStorageKey(projectId));
    } else {
      window.localStorage.setItem(activeRunStorageKey(projectId), JSON.stringify(entry));
    }
  } catch {
    // ignore storage quota errors
  }
}

function readAppliedRunIds(projectId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(appliedRunsStorageKey(projectId));
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function markRunIdApplied(projectId: string, runId: string): void {
  try {
    const current = Array.from(readAppliedRunIds(projectId));
    if (!current.includes(runId)) current.push(runId);
    window.localStorage.setItem(appliedRunsStorageKey(projectId), JSON.stringify(current.slice(-30)));
  } catch {
    // ignore storage errors
  }
}

interface BuilderWorkspacePageProps {
  project: Project | null;
  projects: Project[];
  userProfile: UserProfile;
  domainConfig?: DomainConfigDTO;
  pendingPrompt: {
    prompt: string;
    mode: 'build' | 'plan';
    attachments?: PromptAttachment[];
    targetStack?: ProjectStackId;
    targetDatabase?: DatabaseTargetId;
  } | null;
  onConsumePendingPrompt: () => void;
  aiConfigured: boolean | null;
  theme: ThemeMode;
  settings: WorkspaceSettings;
  onOpenMobileMenu: () => void;
  onSwitchProject: (projectId: string) => void;
  onNewProject: () => void;
  onRenameProject: (projectId: string, name: string) => void;
  onToggleStar: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdateSharing: (
    projectId: string,
    updates: {
      visibility?: ProjectVisibility;
      linkAccess?: LinkAccessPermission;
      collaborators?: ProjectCollaborator[];
    }
  ) => void;
  onUpdateSubdomain: (projectId: string, slug: string) => void;
  onUpdateProjectStack?: (
    projectId: string,
    targetStack?: ProjectStackId,
    targetDatabase?: DatabaseTargetId
  ) => void;
  onUpdateFiles: (
    projectId: string,
    mutations: Array<{ path: string; action: 'create' | 'update' | 'delete'; content: string }>,
    snapshotLabel?: string,
    source?: 'ai' | 'manual',
    customVersionId?: string
  ) => string | undefined;
  onSaveSingleFile: (projectId: string, path: string, content: string, createSnapshot?: boolean) => void;
  onDeleteSingleFile: (projectId: string, path: string) => void;
  onAppendMessages: (projectId: string, msgs: ConversationMessage[]) => void;
  onSetMessageFeedback: (
    projectId: string,
    messageId: string,
    feedback: 'up' | 'down' | undefined
  ) => void;
  onUpdateMessagePlanSpec?: (
    projectId: string,
    messageId: string,
    planSpec: AIImplementationPlan
  ) => void;
  onRestoreVersion: (projectId: string, versionId: string) => void;
  onLogAIUsage: (record: Omit<AIUsageRecord, 'id' | 'userId' | 'createdAt'>) => void;
  onNavigate?: (route: AppRoute) => void;
}

export const BuilderWorkspacePage: React.FC<BuilderWorkspacePageProps> = ({
  project,
  projects,
  userProfile,
  domainConfig,
  pendingPrompt,
  onConsumePendingPrompt,
  aiConfigured,
  theme,
  settings,
  onOpenMobileMenu,
  onSwitchProject,
  onNewProject,
  onRenameProject,
  onToggleStar,
  onDeleteProject,
  onUpdateSharing,
  onUpdateSubdomain,
  onUpdateProjectStack,
  onUpdateFiles,
  onSaveSingleFile,
  onDeleteSingleFile,
  onAppendMessages,
  onSetMessageFeedback,
  onUpdateMessagePlanSpec,
  onRestoreVersion,
  onLogAIUsage,
  onNavigate,
}) => {
  const { getStackLogo } = useStackStudioLogos();
  const [serverEntitlements, setServerEntitlements] =
    useState<WatermarkEntitlementDTO | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'code' | 'split'>('preview');
  const [mobileTab, setMobileTab] = useState<'chat' | 'preview' | 'code'>('preview');
  const [activeFilePath, setActiveFilePath] = useState('');
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [historyDrawerTab, setHistoryDrawerTab] = useState<'timeline' | 'projects'>('timeline');
  const [previewFullscreen, setPreviewFullscreen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [liveEvents, setLiveEvents] = useState<AIExecutionStreamEvent[]>([]);
  const [liveStartedAtMs, setLiveStartedAtMs] = useState<number | null>(null);
  const [liveExecutionMode, setLiveExecutionMode] = useState<AIExecutionMode | undefined>(undefined);
  const [liveSelectedAgents, setLiveSelectedAgents] = useState<string[]>([]);
  const [liveThoughtText, setLiveThoughtText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [liveThoughtDurationMs, setLiveThoughtDurationMs] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [undoToast, setUndoToast] = useState(false);
  const [redoToast, setRedoToast] = useState(false);
  const [redoStacks, setRedoStacks] = useState<Record<string, Array<{ label: string; files: Record<string, GeneratedFile> }>>>({});

  const [clickToEditActive, setClickToEditActive] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedPreviewElement | null>(null);
  const [zipMenuOpen, setZipMenuOpen] = useState(false);

  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deployOpen, setDeployOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [stackModalOpen, setStackModalOpen] = useState(false);
  const [intelligenceOpen, setIntelligenceOpen] = useState(false);
  const [latestIntelligence, setLatestIntelligence] =
    useState<AutonomousIntelligenceSnapshot | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const userStoppedRef = useRef(false);
  const appliedRunIdsRef = useRef<Set<string>>(new Set());
  const recoveringRef = useRef(false);
  const zipMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!zipMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (zipMenuRef.current && !zipMenuRef.current.contains(e.target as Node)) {
        setZipMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [zipMenuOpen]);

  useEffect(() => {
    if (!project) return;
    const keys = Object.keys(project.files);
    if (keys.length === 0) {
      if (activeFilePath !== '') setActiveFilePath('');
      return;
    }
    if (!activeFilePath || !project.files[activeFilePath]) {
      const preferred = project.files['src/App.tsx'] ? 'src/App.tsx' : keys[0];
      setActiveFilePath(preferred);
    }
  }, [project, activeFilePath]);

  const handleStreamEvent = useCallback((evt: AIExecutionStreamEvent, targetProjectId: string, mode: AIWorkspaceMode, promptText: string) => {
    if (evt.runId && !activeRunIdRef.current) {
      activeRunIdRef.current = evt.runId;
      writePersistedActiveRun(targetProjectId, {
        runId: evt.runId,
        mode,
        promptText,
        startedAtMs: Date.now(),
      });
    }
    if (evt.executionMode) {
      setLiveExecutionMode(evt.executionMode);
    }
    if (evt.agent) {
      setLiveSelectedAgents((prev) =>
        prev.includes(evt.agent!) ? prev : [...prev, evt.agent!]
      );
    }
    if (evt.stage === 'thinking') {
      if (evt.thoughtDelta) {
        setIsThinking(true);
        setLiveThoughtText((prev) =>
          prev.length < 16_000 ? prev + evt.thoughtDelta : prev
        );
        return;
      }
      if (evt.status === 'done') {
        setIsThinking(false);
        if (typeof evt.thoughtDurationMs === 'number' && evt.thoughtDurationMs > 0) {
          setLiveThoughtDurationMs(evt.thoughtDurationMs);
        }
      }
    } else if (evt.stage === 'writing_code' || evt.stage === 'completed') {
      setIsThinking(false);
    }
    setLiveEvents((prev) => {
      const last = prev[prev.length - 1];
      if (
        last &&
        last.stage === evt.stage &&
        last.status === 'active' &&
        evt.status === 'active' &&
        last.detail?.startsWith('stream:') &&
        evt.detail?.startsWith('stream:')
      ) {
        const next = prev.slice();
        next[next.length - 1] = evt;
        return next;
      }
      return [...prev, evt];
    });
  }, []);

  const applyCompletedBuildResult = useCallback(
    (params: {
      targetProjectId: string;
      targetProjectName: string;
      targetProjectStack: ProjectStackId | undefined;
      targetDatabase: DatabaseTargetId | undefined;
      mode: AIWorkspaceMode;
      promptText: string;
      result: import('../../shared/types/models.ts').AIBuildResponse;
    }) => {
      const { targetProjectId, targetProjectName, targetProjectStack, targetDatabase, mode, promptText, result } = params;
      const runId = result.runId || activeRunIdRef.current || '';
      if (runId) {
        if (appliedRunIdsRef.current.has(runId) || readAppliedRunIds(targetProjectId).has(runId)) {
          writePersistedActiveRun(targetProjectId, null);
          return;
        }
        appliedRunIdsRef.current.add(runId);
        markRunIdApplied(targetProjectId, runId);
      }
      writePersistedActiveRun(targetProjectId, null);

      if (result.intelligence) {
        setLatestIntelligence(result.intelligence);
      }

      if (mode !== 'chat') {
        setSelectedElement(null);
        setClickToEditActive(false);
      }

      if (
        mode === 'build' &&
        result.detectedStack &&
        (!targetProjectStack || targetProjectStack === 'auto') &&
        onUpdateProjectStack
      ) {
        onUpdateProjectStack(targetProjectId, result.detectedStack, targetDatabase);
      }

      if (mode !== 'chat' && result.projectTitle && targetProjectName.startsWith('Untitled')) {
        onRenameProject(targetProjectId, result.projectTitle);
      }

      // Strict safety guard: Chat & Plan mode NEVER mutate workspace files
      const safeFiles = mode === 'chat' || mode === 'plan' ? [] : result.files;

      let createdVersionId: string | undefined;
      const snapshotLabel = `AI ${mode}: ${promptText.slice(0, 36)}`;
      if (safeFiles.length > 0) {
        setRedoStacks((prev) => ({ ...prev, [targetProjectId]: [] }));
        createdVersionId = onUpdateFiles(targetProjectId, safeFiles, snapshotLabel, 'ai');
        const firstUpdated = safeFiles.find((f) => f.action !== 'delete');
        if (firstUpdated) {
          setActiveFilePath(firstUpdated.path);
        }
      }

      const effectiveCreditsUsed =
        mode === 'fix'
          ? 0
          : result.creditsCharged ?? Math.max(1, Math.ceil(result.usage.totalTokens / 1000));

      const assistantMsg: ConversationMessage = {
        id: `msg-a-${runId || Date.now()}`,
        role: 'assistant',
        content: result.assistantMessage,
        mode,
        plan: result.plan,
        planSpec: result.planSpec,
        modifiedFiles: safeFiles.map((f) => ({ path: f.path, action: f.action })),
        generatedImages: result.generatedImages,
        suggestedFollowUps: result.suggestedFollowUps,
        toolSteps: result.toolSteps,
        versionId: createdVersionId,
        versionLabel: createdVersionId ? snapshotLabel : undefined,
        tokensUsed: result.usage.totalTokens,
        creditsCharged: effectiveCreditsUsed,
        executionMode: result.executionMode,
        selectedAgents: result.selectedAgents,
        executionEvents: result.executionEvents,
        executionMetrics: result.executionMetrics,
        thoughtText: result.thoughtText,
        thoughtDurationMs: result.thoughtDurationMs,
        reviewWarnings: result.reviewWarnings,
        agentPipeline: result.agentPipeline,
        createdAt: new Date().toISOString(),
      };
      onAppendMessages(targetProjectId, [assistantMsg]);

      onLogAIUsage({
        projectId: targetProjectId,
        projectName: targetProjectName,
        model: 'SELVIX AI',
        mode,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        creditsUsed: effectiveCreditsUsed,
        status: 'success',
      });

      if (safeFiles.length > 0) {
        setMobileTab('preview');
      }
    },
    [onAppendMessages, onLogAIUsage, onRenameProject, onUpdateFiles, onUpdateProjectStack]
  );

  const attachOrRecoverJob = useCallback(
    async (
      targetProject: Project,
      preferred?: PersistedActiveAiRun | null
    ) => {
      if (recoveringRef.current || isGenerating) return;
      recoveringRef.current = true;
      try {
        let entry: PersistedActiveAiRun | null = preferred ?? readPersistedActiveRun(targetProject.id);

        if (!entry) {
          const recentJobs = await fetchRecentAIBuildJobs(targetProject.id);
          const applied = readAppliedRunIds(targetProject.id);
          const candidate = recentJobs.find(
            (j) =>
              j.status === 'running' ||
              (j.status === 'completed' &&
                j.hasResult &&
                !applied.has(j.runId) &&
                !appliedRunIdsRef.current.has(j.runId))
          );
          if (!candidate) return;
          entry = {
            runId: candidate.runId,
            mode: candidate.mode,
            promptText: candidate.prompt || 'AI request',
            startedAtMs: Date.parse(candidate.createdAt) || Date.now(),
          };
        }

        const job = await fetchAIBuildJob(entry.runId);
        if (!job) {
          writePersistedActiveRun(targetProject.id, null);
          return;
        }

        if (job.status === 'completed' && job.result) {
          applyCompletedBuildResult({
            targetProjectId: targetProject.id,
            targetProjectName: targetProject.name,
            targetProjectStack: targetProject.targetStack,
            targetDatabase: targetProject.targetDatabase,
            mode: job.mode,
            promptText: job.prompt || entry.promptText,
            result: job.result,
          });
          setAiError(null);
          return;
        }

        if (job.status === 'failed' || job.status === 'cancelled') {
          writePersistedActiveRun(targetProject.id, null);
          if (job.status === 'failed' && job.error) {
            setAiError(job.error);
          }
          return;
        }

        // Still running on the server — reattach live SSE stream seamlessly!
        writePersistedActiveRun(targetProject.id, entry);
        activeRunIdRef.current = job.runId;
        userStoppedRef.current = false;
        setAiError(null);
        setIsGenerating(true);
        setLiveStartedAtMs(entry.startedAtMs || Date.now());
        setLiveEvents(job.events || []);
        setLiveThoughtText(job.thoughtText || '');
        setIsThinking(false);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const result = await reconnectAIBuildJobStream(
            job.runId,
            (evt) => handleStreamEvent(evt, targetProject.id, job.mode, entry!.promptText),
            controller.signal
          );
          applyCompletedBuildResult({
            targetProjectId: targetProject.id,
            targetProjectName: targetProject.name,
            targetProjectStack: targetProject.targetStack,
            targetDatabase: targetProject.targetDatabase,
            mode: job.mode,
            promptText: job.prompt || entry.promptText,
            result,
          });
        } catch (err) {
          const errName = (err as { name?: string })?.name;
          if (userStoppedRef.current) {
            writePersistedActiveRun(targetProject.id, null);
            const cancelMsg = 'Generation stopped by user before completion.';
            setAiError('Generation cancelled.');
            onAppendMessages(targetProject.id, [
              {
                id: `msg-a-cancel-${Date.now()}`,
                role: 'assistant',
                content: cancelMsg,
                mode: job.mode,
                errorDetail: cancelMsg,
                createdAt: new Date().toISOString(),
              },
            ]);
          } else if (errName === 'AbortError' || errName === 'StreamDisconnectedError') {
            // Keep persisted runId so next foreground/visibility check finishes applying it!
          } else {
            writePersistedActiveRun(targetProject.id, null);
            const msg = err instanceof Error ? err.message : 'AI generation failed.';
            setAiError(msg);
          }
        } finally {
          setIsGenerating(false);
          setIsThinking(false);
          setLiveStartedAtMs(null);
          abortRef.current = null;
          activeRunIdRef.current = null;
        }
      } finally {
        recoveringRef.current = false;
      }
    },
    [applyCompletedBuildResult, handleStreamEvent, isGenerating, onAppendMessages]
  );

  // Automatically resume running builds or apply finished background builds when returning to the project/tab
  useEffect(() => {
    if (!project) return;
    void attachOrRecoverJob(project);

    const onVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void attachOrRecoverJob(project);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrOnline);
    window.addEventListener('online', onVisibilityOrOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityOrOnline);
      window.removeEventListener('online', onVisibilityOrOnline);
    };
  }, [project?.id, attachOrRecoverJob]);

  const executePrompt = useCallback(
    async (
      promptText: string,
      mode: AIWorkspaceMode,
      errorContext?: string,
      attachments?: PromptAttachment[],
      overrideStack?: ProjectStackId,
      overrideDatabase?: DatabaseTargetId,
      approvedPlanText?: string
    ) => {
      if (!project || isGenerating) return;
      if (project.isShared && project.sharedRole === 'viewer' && mode !== 'chat') {
        setAiError('This shared project is view-only. Switch to Chat Mode to ask questions.');
        return;
      }

      const targetProjectId = project.id;
      const targetProjectName = project.name;
      const targetProjectStack = overrideStack ?? project.targetStack;
      const targetDatabase = overrideDatabase ?? project.targetDatabase;
      const startedAtMs = Date.now();

      const userMsg: ConversationMessage = {
        id: `msg-u-${startedAtMs}`,
        role: 'user',
        content: promptText,
        mode,
        attachments:
          attachments && attachments.length > 0
            ? serializeAttachmentsForHistory(attachments)
            : undefined,
        createdAt: new Date().toISOString(),
      };
      onAppendMessages(targetProjectId, [userMsg]);
      setAiError(null);
      setIsGenerating(true);
      setLiveEvents([]);
      setLiveStartedAtMs(startedAtMs);
      setLiveExecutionMode(undefined);
      setLiveSelectedAgents([]);
      setLiveThoughtText('');
      setIsThinking(true);
      setLiveThoughtDurationMs(0);
      activeRunIdRef.current = null;
      userStoppedRef.current = false;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const existingFiles = Object.values(project.files).map((f) => ({
          path: f.path,
          content: f.content,
        }));

        const conversationHistory = project.messages
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-10)
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
          }));

        const result = await generateProjectWithAIStream(
          {
            userId: userProfile.id,
            userPlanTier: userProfile.planTier,
            projectId: targetProjectId,
            prompt: promptText,
            mode,
            projectName: targetProjectName,
            targetStack: targetProjectStack,
            targetDatabase,
            approvedPlan: approvedPlanText,
            existingFiles,
            conversationHistory,
            selectedElement:
              mode === 'fix' || mode === 'chat' ? undefined : selectedElement ?? undefined,
            errorContext,
            attachments:
              attachments && attachments.length > 0
                ? attachments.map((att) => ({
                    id: att.id,
                    name: att.name,
                    category: att.category,
                    mimeType: att.mimeType,
                    base64Data: att.base64Data,
                    extractedText: att.extractedText,
                    assetUrl: att.assetUrl,
                  }))
                : undefined,
          },
          (evt) => handleStreamEvent(evt, targetProjectId, mode, promptText),
          controller.signal,
          (runId) => {
            activeRunIdRef.current = runId;
            writePersistedActiveRun(targetProjectId, {
              runId,
              mode,
              promptText,
              startedAtMs,
            });
          }
        );

        applyCompletedBuildResult({
          targetProjectId,
          targetProjectName,
          targetProjectStack,
          targetDatabase,
          mode,
          promptText,
          result,
        });
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name;
        const activeRunId = activeRunIdRef.current;

        if (userStoppedRef.current) {
          writePersistedActiveRun(targetProjectId, null);
          const cancelMsg = 'Generation stopped by user before completion.';
          setAiError('Generation cancelled.');
          onAppendMessages(targetProjectId, [
            {
              id: `msg-a-cancel-${Date.now()}`,
              role: 'assistant',
              content: cancelMsg,
              mode,
              errorDetail: cancelMsg,
              createdAt: new Date().toISOString(),
            },
          ]);
        } else if (
          activeRunId &&
          (errName === 'StreamDisconnectedError' || errName === 'TypeError' || errName === 'AbortError')
        ) {
          // Network hiccup or tab backgrounded — the server job is STILL running!
          // Keep activeRunId saved and attempt one immediate seamless reconnect.
          try {
            const recovered = await reconnectAIBuildJobStream(
              activeRunId,
              (evt) => handleStreamEvent(evt, targetProjectId, mode, promptText),
              controller.signal
            );
            applyCompletedBuildResult({
              targetProjectId,
              targetProjectName,
              targetProjectStack,
              targetDatabase,
              mode,
              promptText,
              result: recovered,
            });
          } catch {
            // Leave persisted activeRunId intact so visibilitychange/online auto-applies it when back!
          }
        } else {
          writePersistedActiveRun(targetProjectId, null);
          const message = err instanceof Error ? err.message : 'AI generation failed.';
          setAiError(message);
          onAppendMessages(targetProjectId, [
            {
              id: `msg-a-err-${Date.now()}`,
              role: 'assistant',
              content: `Unable to complete this request: ${message}`,
              mode,
              errorDetail: message,
              createdAt: new Date().toISOString(),
            },
          ]);
          onLogAIUsage({
            projectId: targetProjectId,
            projectName: targetProjectName,
            model: 'SELVIX AI',
            mode,
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            creditsUsed: 0,
            status: 'error',
          });
        }
      } finally {
        setIsGenerating(false);
        setIsThinking(false);
        setLiveStartedAtMs(null);
        abortRef.current = null;
        activeRunIdRef.current = null;
      }
    },
    [
      project,
      userProfile.id,
      userProfile.planTier,
      selectedElement,
      isGenerating,
      onAppendMessages,
      onLogAIUsage,
      handleStreamEvent,
      applyCompletedBuildResult,
    ]
  );

  const handleStopGeneration = useCallback(() => {
    userStoppedRef.current = true;
    const runId = activeRunIdRef.current;
    if (project?.id) {
      writePersistedActiveRun(project.id, null);
    }
    if (runId) {
      cancelAIBuildRun(runId).catch(() => {});
    }
    abortRef.current?.abort();
  }, [project?.id]);

  // Server-authoritative watermark resolution (PostgreSQL plan >= $25 Pro OR Admin overrides)
  useEffect(() => {
    if (!userProfile.id) return;
    let cancelled = false;
    const loadEntitlements = () => {
      fetchWatermarkEntitlements(userProfile.id, project?.id)
        .then((ent) => {
          if (!cancelled) setServerEntitlements(ent);
        })
        .catch(() => {});
    };
    loadEntitlements();
    window.addEventListener('focus', loadEntitlements);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', loadEntitlements);
    };
  }, [userProfile.id, userProfile.planTier, project?.id]);

  // Trigger initial prompt & attachments passed from Dashboard hero composer
  useEffect(() => {
    if (project && pendingPrompt) {
      const { prompt, mode, attachments, targetStack, targetDatabase } = pendingPrompt;
      onConsumePendingPrompt();
      setMobileTab('chat');
      executePrompt(prompt, mode, undefined, attachments, targetStack, targetDatabase);
    }
  }, [project, pendingPrompt, onConsumePendingPrompt, executePrompt]);

  if (!project) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-slate-50 dark:bg-[#05070D]">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">No Active Project</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
          Create a blank React workspace or open one of your saved projects to begin building with Selvix AI.
        </p>
        <button
          onClick={onNewProject}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>
    );
  }

  const currentUserRole: CollaboratorRole =
    project.userId === userProfile.id && !project.isShared
      ? 'owner'
      : project.sharedRole ??
        project.collaborators?.find(
          (c) => c.email.toLowerCase() === userProfile.email.toLowerCase()
        )?.role ??
        'viewer';
  const isViewer = Boolean(project.isShared && currentUserRole === 'viewer');

  const showWatermark = serverEntitlements
    ? serverEntitlements.showWatermark
    : !isPaidNoWatermarkTier(userProfile.planTier);
  const hasBuiltWebsite = hasBuiltWebsiteProject(project);
  const showBuiltPreviewWatermark = showWatermark && hasBuiltWebsite && !isGenerating;
  const activeStackId = detectProjectStack(
    Object.values(project.files),
    project.targetStack
  );
  const activeStackMeta = getStackCatalogEntry(activeStackId);

  const projectRedoStack = redoStacks[project.id] ?? [];
  const canUndo = project.versions.length > 1;
  const canRedo = projectRedoStack.length > 0;

  const computeFileMutations = (
    currentFiles: Record<string, GeneratedFile>,
    targetFiles: Record<string, GeneratedFile>
  ): Array<{ path: string; action: 'create' | 'update' | 'delete'; content: string }> => {
    const mutations: Array<{ path: string; action: 'create' | 'update' | 'delete'; content: string }> = [];
    for (const path of Object.keys(currentFiles)) {
      if (!targetFiles[path]) {
        mutations.push({ path, action: 'delete', content: '' });
      }
    }
    for (const [path, file] of Object.entries(targetFiles)) {
      if (!currentFiles[path]) {
        mutations.push({ path, action: 'create', content: file.content });
      } else if (currentFiles[path].content !== file.content) {
        mutations.push({ path, action: 'update', content: file.content });
      }
    }
    return mutations;
  };

  const handleOneClickUndo = () => {
    if (!canUndo) return;
    const prevVersion = project.versions[1];
    const currentSnapshot = { label: project.versions[0]?.label || 'Latest changes', files: structuredClone(project.files) };
    setRedoStacks((prev) => ({
      ...prev,
      [project.id]: [currentSnapshot, ...(prev[project.id] ?? [])].slice(0, 15),
    }));
    onRestoreVersion(project.id, prevVersion.id);
    setUndoToast(true);
    setTimeout(() => setUndoToast(false), 1800);
  };

  const handleOneClickRedo = () => {
    if (!canRedo) return;
    const [nextSnap, ...rest] = projectRedoStack;
    setRedoStacks((prev) => ({ ...prev, [project.id]: rest }));
    const mutations = computeFileMutations(project.files, nextSnap.files);
    onUpdateFiles(project.id, mutations, `Redo: ${nextSnap.label}`, 'manual');
    setRedoToast(true);
    setTimeout(() => setRedoToast(false), 1800);
  };

  const handleSaveSnapshot = () => {
    onUpdateFiles(project.id, [], `Manual checkpoint`, 'manual');
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="flex-1 flex flex-col h-[100dvh] lg:h-full min-h-0 bg-[#F8FAFC] dark:bg-[#05070D] overflow-x-hidden">
      {/* Top Workspace Control Bar (Clean White / Light Theme) */}
      <header className="h-14 px-3 sm:px-4 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('dashboard')}
            className="hidden sm:inline-flex items-center justify-center p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
            title="Selvix AI Builder Home"
            aria-label="Go to Selvix AI Builder Home"
          >
            <BrandLogo size={22} />
          </button>

          <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[140px] sm:max-w-[240px]">
            {project.name}
          </h1>

          {project.isShared && (
            <span className="hidden sm:inline-flex items-center text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] whitespace-nowrap">
              <span aria-hidden="true">· </span>Shared ({currentUserRole})
            </span>
          )}

          {!project.isShared && (
            <button
              onClick={() => setRenameOpen(true)}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Rename project"
              aria-label="Rename project"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => onToggleStar(project.id)}
            className="p-1.5 rounded-md text-slate-400 hover:text-orange-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={project.starred ? 'Remove star' : 'Star project'}
            aria-label="Star project"
          >
            <Star
              className={`w-3.5 h-3.5 ${
                project.starred ? 'text-orange-500 fill-orange-500' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setChatCollapsed((v) => !v)}
            className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            title={chatCollapsed ? 'Show AI Chat panel' : 'Expand workspace full width'}
          >
            {chatCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
            <span className="hidden xl:inline">{chatCollapsed ? 'Show Chat' : 'Hide Chat'}</span>
          </button>

          <button
            type="button"
            onClick={() => setStackModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.04] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]/50 transition-colors whitespace-nowrap cursor-pointer"
            title={`Active stack: ${activeStackMeta.label}. Click to change target language/framework or database.`}
          >
            {getStackLogo(activeStackId) ? (
              <StackLogoBadge
                stackId={activeStackId}
                label={activeStackMeta.label}
                customLogoUrl={getStackLogo(activeStackId)}
                size="xs"
              />
            ) : (
              <Cpu className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
            )}
            <span>{activeStackMeta.shortLabel}</span>
          </button>
        </div>

        {/* Center Desktop View Switcher */}
        <div className="hidden md:flex items-center gap-0.5 bg-slate-100 dark:bg-white/[0.06] p-1 rounded-lg border border-slate-200/80 dark:border-white/10 shrink-0">
          <button
            onClick={() => setViewMode('preview')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <button
            onClick={() => setViewMode('split')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'split'
                ? 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            onClick={() => setViewMode('code')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'code'
                ? 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Code</span>
          </button>
        </div>

        {/* Right Project Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (chatCollapsed) setChatCollapsed(false);
              setHistoryDrawerTab('timeline');
              setHistoryDrawerOpen((open) => (mobileTab === 'chat' ? !open : true));
              setMobileTab('chat');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              historyDrawerOpen
                ? 'border-[#0B57D0] bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA]'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="View AI chat prompt history & saved version snapshots"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">History</span>
            <span className="text-[10px] font-mono tabular-nums opacity-75">
              ({Math.max(project.versions.length, project.messages.filter((m) => m.role === 'user').length)})
            </span>
          </button>

          <button
            type="button"
            disabled={!canUndo || isViewer}
            onClick={handleOneClickUndo}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            title="Undo last change"
            aria-label="Undo"
          >
            {undoToast ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Undo2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden xl:inline">{undoToast ? 'Restored' : 'Undo'}</span>
          </button>

          <button
            type="button"
            disabled={!canRedo || isViewer}
            onClick={handleOneClickRedo}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            title="Redo last undone change"
            aria-label="Redo"
          >
            {redoToast ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Redo2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden xl:inline">{redoToast ? 'Redone' : 'Redo'}</span>
          </button>

          <button
            disabled={isViewer}
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            title="Save project snapshot"
          >
            {savedToast ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline">{savedToast ? 'Saved' : 'Save'}</span>
          </button>

          {/* Desktop-only Clean ZIP Export Dropdown */}
          <div ref={zipMenuRef} className="relative hidden md:block">
            <button
              type="button"
              disabled={Object.keys(project.files).length === 0}
              onClick={() => setZipMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              title={
                Object.keys(project.files).length === 0
                  ? 'Build an app first to export ZIP'
                  : 'Clean ZIP Export (Universal Web Bundle or Vite + React)'
              }
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Export ZIP</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {zipMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-xl p-1.5 z-30 space-y-1">
                <button
                  type="button"
                  onClick={async () => {
                    setZipMenuOpen(false);
                    try {
                      await exportUniversalWebBundle(project, showWatermark);
                    } catch (err) {
                      setAiError(err instanceof Error ? err.message : 'Universal ZIP export failed.');
                    }
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors flex items-start gap-2.5"
                >
                  <Server className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Universal Web Bundle (.zip)
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Ready for any host — Netlify, Vercel, VPS, Apache, Nginx &amp; PHP
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setZipMenuOpen(false);
                    exportProjectAsZip(project, showWatermark);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors flex items-start gap-2.5"
                >
                  <Code2 className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Full Source Code ZIP
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Complete project source, manifests, schemas &amp; tests
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIntelligenceOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            title="Autonomous Intelligence: Memory, Scope, Quality, Security & Checkpoints"
          >
            <Brain
              className={`w-3.5 h-3.5 ${
                latestIntelligence?.securityAudit.blocksDeploy
                  ? 'text-rose-600'
                  : 'text-[#1455D9] dark:text-[#60A5FA]'
              }`}
            />
            <span className="hidden md:inline">Intelligence</span>
          </button>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            title="Share project & assign Owner, Admin, Can edit roles"
          >
            <Share2 className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
            <span className="hidden sm:inline">Share</span>
            {(project.collaborators?.length ?? 0) > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-[#0B57D0] dark:text-[#60A5FA]">
                ({project.collaborators!.length + 1})
              </span>
            )}
          </button>

          <button
            onClick={() => setDeployOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            title={`Deploy Website & configure *.${domainConfig?.publishDomain || getClientDomainConfig().publishDomain} or local preview`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Publish</span>
          </button>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hidden sm:inline-flex p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Workspace Settings"
              aria-label="Workspace Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}

          {!project.isShared && (
            <button
              onClick={() => setDeleteOpen(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
              title="Delete project"
              aria-label="Delete project"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Pane Switcher (Chat, Preview, Code) */}
      <div className="md:hidden grid grid-cols-3 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] shrink-0">
        <button
          type="button"
          onClick={() => {
            setHistoryDrawerOpen(false);
            setMobileTab('chat');
          }}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            mobileTab === 'chat'
              ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#60A5FA]'
              : 'border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Chat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setHistoryDrawerOpen(false);
            setMobileTab('preview');
          }}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            mobileTab === 'preview'
              ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#60A5FA]'
              : 'border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Preview</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setHistoryDrawerOpen(false);
            setMobileTab('code');
          }}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            mobileTab === 'code'
              ? 'border-orange-500 text-orange-600 dark:text-orange-400'
              : 'border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Code</span>
        </button>
      </div>

      {/* Main Workspace Panes */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* AI Chat Pane */}
        <div
          className={`${
            mobileTab === 'chat' ? 'flex' : 'hidden'
          } ${
            chatCollapsed ? 'md:hidden' : 'md:flex'
          } w-full md:w-[350px] lg:w-[390px] shrink-0 flex-col min-h-0`}
        >
          <AIChatPanel
            projectId={project.id}
            projectName={project.name}
            userId={userProfile.id}
            userRole={currentUserRole}
            projects={projects}
            messages={project.messages}
            versions={project.versions}
            isGenerating={isGenerating}
            liveEvents={liveEvents}
            liveStartedAtMs={liveStartedAtMs}
            liveExecutionMode={liveExecutionMode}
            liveSelectedAgents={liveSelectedAgents}
            liveThoughtText={liveThoughtText}
            isThinking={isThinking}
            liveThoughtDurationMs={liveThoughtDurationMs}
            projectLastPrompt={project.lastPrompt}
            projectDescription={project.description}
            projectFilesCount={Object.keys(project.files).length}
            errorMessage={aiError}
            aiConfigured={aiConfigured}
            historyOpen={historyDrawerOpen}
            historyTab={historyDrawerTab}
            onHistoryOpenChange={setHistoryDrawerOpen}
            onHistoryTabChange={setHistoryDrawerTab}
            selectedElement={selectedElement}
            onClearSelectedElement={() => setSelectedElement(null)}
            targetStack={
              project.targetStack ??
              (Object.keys(project.files).length > 0
                ? detectProjectStack(
                    Object.values(project.files).map((f) => ({ path: f.path, content: f.content }))
                  )
                : 'auto')
            }
            targetDatabase={project.targetDatabase ?? 'auto'}
            onOpenStackSelector={() => setStackModalOpen(true)}
            onSendPrompt={(p: string, m: ChatComposerMode, att, approvedPlanText) =>
              executePrompt(p, m, undefined, att, undefined, undefined, approvedPlanText)
            }
            onUpdatePlanSpec={
              onUpdateMessagePlanSpec
                ? (messageId, nextPlan) =>
                    onUpdateMessagePlanSpec(project.id, messageId, nextPlan)
                : undefined
            }
            onStopGeneration={handleStopGeneration}
            onSelectFile={(path) => {
              setActiveFilePath(path);
              if (viewMode === 'preview') setViewMode('split');
              setMobileTab('code');
            }}
            onRestoreVersion={(verId) => onRestoreVersion(project.id, verId)}
            onPreviewVersion={(verId) => {
              if (verId) onRestoreVersion(project.id, verId);
              setViewMode('preview');
              setMobileTab('preview');
            }}
            onSetMessageFeedback={(msgId, fb) => onSetMessageFeedback(project.id, msgId, fb)}
            onAppendGeneratedImages={(promptText: string, images: GeneratedMediaItem[]) => {
              const now = new Date().toISOString();
              onAppendMessages(project.id, [
                {
                  id: `msg-u-img-${Date.now()}`,
                  role: 'user',
                  content: promptText,
                  mode: 'build',
                  createdAt: now,
                },
                {
                  id: `msg-a-img-${Date.now() + 1}`,
                  role: 'assistant',
                  content: `Generated ${images.length} visual asset(s). Click any image to preview, zoom, or attach it to your app.`,
                  mode: 'build',
                  generatedImages: images,
                  toolSteps: [
                    {
                      tool: 'Image Studio',
                      detail: `Generated ${images.length} visual asset(s)`,
                      status: 'done',
                    },
                  ],
                  suggestedFollowUps: [
                    'Place these images into my Hero and Gallery sections',
                    'Generate matching variation images',
                  ],
                  createdAt: now,
                },
              ]);
            }}
            onSwitchProject={onSwitchProject}
            onNewChatProject={onNewProject}
            onClearError={() => setAiError(null)}
          />
        </div>

        {/* Code & Preview Area */}
        <div
          className={`${
            mobileTab !== 'chat' ? 'flex' : 'hidden'
          } md:flex flex-1 min-w-0 min-h-0`}
        >
          {/* Code Editor */}
          <div
            className={`${
              mobileTab === 'code' ? 'flex w-full md:w-auto' : 'hidden'
            } ${
              viewMode === 'code'
                ? 'md:flex md:w-full'
                : viewMode === 'split'
                ? 'md:flex md:w-1/2 md:border-r border-slate-200 dark:border-slate-800/80'
                : 'md:hidden'
            } flex-col min-w-0 min-h-0`}
          >
            <CodeEditorPanel
              files={project.files}
              activeFilePath={activeFilePath}
              onSelectFile={setActiveFilePath}
              onSaveFile={(path, content, snap) =>
                onSaveSingleFile(project.id, path, content, snap)
              }
              onCreateFile={(path) => {
                const lower = path.toLowerCase();
                const starter = lower.endsWith('.py')
                  ? 'def main() -> None:\n    print("Hello from Python")\n\n\nif __name__ == "__main__":\n    main()\n'
                  : lower.endsWith('.sql')
                  ? '-- Database schema\nCREATE TABLE IF NOT EXISTS items (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT NOT NULL\n);\n'
                  : lower.endsWith('.c')
                  ? '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, Selvix!\\n");\n    return 0;\n}\n'
                  : lower.endsWith('.cpp')
                  ? '#include <iostream>\n\nint main() {\n    std::cout << "Hello, Selvix!" << std::endl;\n    return 0;\n}\n'
                  : lower.endsWith('.html')
                  ? '<!doctype html>\n<html lang="en">\n<head><meta charset="UTF-8" /><title>App</title></head>\n<body><h1>Hello</h1></body>\n</html>\n'
                  : lower.endsWith('.tsx') || lower.endsWith('.jsx')
                  ? `import React from 'react';\n\nexport default function Component() {\n  return <div className="p-4">New component</div>;\n}\n`
                  : '';
                onSaveSingleFile(project.id, path, starter, true);
              }}
              onDeleteFile={(path) => onDeleteSingleFile(project.id, path)}
              versions={project.versions}
              onRestoreVersion={(verId) => onRestoreVersion(project.id, verId)}
              theme={theme}
              editorFontSize={settings.editorFontSize}
              editorWordWrap={settings.editorWordWrap}
              readOnly={isViewer}
            />
          </div>

          {/* Sandboxed Live Preview */}
          <div
            className={`${
              mobileTab === 'preview' ? 'flex w-full md:w-auto' : 'hidden'
            } ${
              viewMode === 'preview'
                ? 'md:flex md:w-full'
                : viewMode === 'split'
                ? 'md:flex md:w-1/2'
                : 'md:hidden'
            } flex-col min-w-0 min-h-0`}
          >
            <LivePreviewPanel
              projectName={project.name}
              studioUrl={domainConfig?.studioUrl || getClientDomainConfig().studioUrl}
              files={project.files}
              targetStack={project.targetStack}
              autoRefresh={settings.autoRefreshPreview}
              isFullscreen={previewFullscreen}
              isGenerating={isGenerating}
              showWatermark={showBuiltPreviewWatermark}
              clickToEditActive={clickToEditActive}
              onToggleClickToEdit={() => setClickToEditActive((v) => !v)}
              onSelectElement={(el) => {
                setSelectedElement(el);
                setClickToEditActive(false);
                setMobileTab('chat');
              }}
              onToggleFullscreen={() => setPreviewFullscreen((v) => !v)}
              onRequestUpgrade={onNavigate ? () => onNavigate('plans') : undefined}
              onRequestAIFix={(errSummary) => {
                setPreviewFullscreen(false);
                setMobileTab('chat');
                executePrompt(
                  'Diagnose and fix the compiler/build/runtime error in this project while preserving existing features.',
                  'fix',
                  errSummary
                );
              }}
            />
          </div>
        </div>
      </div>

      <RenameModal
        open={renameOpen}
        initialName={project.name}
        onSave={(nextName) => onRenameProject(project.id, nextName)}
        onClose={() => setRenameOpen(false)}
      />

      <ShareProjectModal
        open={shareOpen}
        project={project}
        ownerProfile={userProfile}
        onUpdateSharing={onUpdateSharing}
        onOpenPublishModal={() => setDeployOpen(true)}
        onClose={() => setShareOpen(false)}
      />

      <DeployModal
        open={deployOpen}
        projectId={project.id}
        ownerUid={userProfile.id}
        projectName={project.name}
        files={project.files}
        currentSlug={project.subdomainSlug}
        publishedAt={project.publishedAt}
        showWatermark={showWatermark}
        onSaveSubdomain={onUpdateSubdomain}
        onOpenFullscreenPreview={() => {
          setViewMode('preview');
          setMobileTab('preview');
          setPreviewFullscreen(true);
        }}
        onOpenDeploymentDashboard={
          onNavigate
            ? () => {
                setDeployOpen(false);
                onNavigate('deployments');
              }
            : undefined
        }
        onExportZip={() => exportProjectAsZip(project, showWatermark)}
        onExportCPanelZip={async () => {
          try {
            await exportUniversalWebBundle(project, showWatermark);
          } catch (err) {
            setAiError(err instanceof Error ? err.message : 'Universal ZIP export failed.');
          }
        }}
        onClose={() => setDeployOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Project"
        description={`Are you sure you want to delete "${project.name}"? All local files, chat history, and snapshots for this project will be permanently removed.`}
        confirmLabel="Delete Project"
        onConfirm={() => {
          setDeleteOpen(false);
          onDeleteProject(project.id);
        }}
        onCancel={() => setDeleteOpen(false)}
      />

      <StackSelectorModal
        open={stackModalOpen}
        selectedStack={project.targetStack ?? 'auto'}
        selectedDatabase={project.targetDatabase ?? 'auto'}
        onSelectStack={(nextStack) => onUpdateProjectStack?.(project.id, nextStack, undefined)}
        onSelectDatabase={(nextDb) => onUpdateProjectStack?.(project.id, undefined, nextDb)}
        onClose={() => setStackModalOpen(false)}
      />

      <AutonomousInsightsDrawer
        open={intelligenceOpen}
        projectId={project.id}
        projectName={project.name}
        files={project.files}
        latestSnapshot={latestIntelligence}
        onClose={() => setIntelligenceOpen(false)}
        onRestoreFiles={(restoredFiles, label) => {
          const mutations = [
            ...Object.values(restoredFiles).map((f) => ({
              path: f.path,
              action: (project.files[f.path] ? 'update' : 'create') as 'update' | 'create',
              content: f.content,
            })),
            ...Object.keys(project.files)
              .filter((p) => !restoredFiles[p])
              .map((p) => ({ path: p, action: 'delete' as const, content: '' })),
          ];
          onUpdateFiles(project.id, mutations, label, 'manual');
        }}
      />
    </div>
  );
};
