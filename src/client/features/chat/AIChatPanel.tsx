import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Cpu,
  Crosshair,
  Download,
  FileCode2,
  FileText,
  History,
  ListChecks,
  Maximize2,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Undo2,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { getStackCatalogEntry } from '../../../shared/runtime/stackCatalog.ts';
import type {
  AIExecutionMode,
  AIExecutionStreamEvent,
  AIImplementationPlan,
  CollaboratorRole,
  ConversationMessage,
  DatabaseTargetId,
  GeneratedMediaItem,
  Project,
  ProjectStackId,
  ProjectVersion,
  PromptAttachment,
  SelectedPreviewElement,
} from '../../../shared/types/models.ts';
import {
  AttachmentPlusButton,
  AttachmentPreviewStrip,
} from '../../components/AttachmentControls.tsx';
import { ImageGeneratorModal } from '../../components/ImageGeneratorModal.tsx';
import { StackLogoBadge } from '../../components/StackLogoBadge.tsx';
import { useStackStudioLogos } from '../../hooks/useStackStudioLogos.ts';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '../../components/ImageLightboxModal.tsx';
import { useAttachments } from '../../hooks/useAttachments.ts';
import { ExecutionProgressCard } from './ExecutionProgressCard.tsx';
import { ImplementationPlanCard } from './ImplementationPlanCard.tsx';
import { ThinkingBlock } from './ThinkingBlock.tsx';

export type ChatComposerMode = 'build' | 'chat' | 'plan';

interface AIChatPanelProps {
  projectId: string;
  projectName?: string;
  userId: string;
  userRole?: CollaboratorRole;
  projects: Project[];
  messages: ConversationMessage[];
  versions?: ProjectVersion[];
  isGenerating: boolean;
  liveEvents?: AIExecutionStreamEvent[];
  liveStartedAtMs?: number | null;
  liveExecutionMode?: AIExecutionMode;
  liveSelectedAgents?: string[];
  liveThoughtText?: string;
  isThinking?: boolean;
  liveThoughtDurationMs?: number;
  projectLastPrompt?: string;
  projectDescription?: string;
  projectFilesCount?: number;
  errorMessage: string | null;
  aiConfigured: boolean | null;
  historyOpen?: boolean;
  historyTab?: 'timeline' | 'projects';
  onHistoryOpenChange?: (open: boolean) => void;
  onHistoryTabChange?: (tab: 'timeline' | 'projects') => void;
  selectedElement?: SelectedPreviewElement | null;
  onClearSelectedElement?: () => void;
  targetStack?: ProjectStackId;
  targetDatabase?: DatabaseTargetId;
  onOpenStackSelector?: () => void;
  onSendPrompt: (
    prompt: string,
    mode: ChatComposerMode,
    attachments?: PromptAttachment[],
    approvedPlanText?: string
  ) => void;
  onUpdatePlanSpec?: (messageId: string, planSpec: AIImplementationPlan) => void;
  onStopGeneration: () => void;
  onSelectFile: (path: string) => void;
  onRestoreVersion?: (versionId: string) => void;
  onPreviewVersion?: (versionId?: string) => void;
  onSetMessageFeedback?: (messageId: string, feedback: 'up' | 'down' | undefined) => void;
  onAppendGeneratedImages?: (promptText: string, images: GeneratedMediaItem[]) => void;
  onSwitchProject: (projectId: string) => void;
  onNewChatProject: () => void;
  onClearError: () => void;
}

const MODE_OPTIONS: Array<{
  id: ChatComposerMode;
  label: string;
  hint: string;
  placeholder: string;
}> = [
  {
    id: 'build',
    label: 'Build',
    hint: 'Edits project files directly',
    placeholder: 'Describe what to build or update...',
  },
  {
    id: 'chat',
    label: 'Chat',
    hint: 'Ask & analyze — no file edits',
    placeholder: 'Ask about your code, errors, or architecture...',
  },
  {
    id: 'plan',
    label: 'Plan',
    hint: 'Review blueprint before building',
    placeholder: 'Describe a feature to plan before coding...',
  },
];

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

function formatVersionTimestamp(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const TypewriterMessage: React.FC<{
  text: string;
  animate: boolean;
  onTick?: () => void;
}> = ({ text, animate, onTick }) => {
  const [visibleLen, setVisibleLen] = useState(animate ? 0 : text.length);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!animate) {
      setVisibleLen(text.length);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVisibleLen(text.length);
      return;
    }

    setVisibleLen(0);
    let idx = 0;
    const stepSize = Math.max(2, Math.ceil(text.length / 95));
    const timer = setInterval(() => {
      idx = Math.min(text.length, idx + stepSize);
      setVisibleLen(idx);
      onTickRef.current?.();
      if (idx >= text.length) {
        clearInterval(timer);
      }
    }, 18);

    return () => clearInterval(timer);
  }, [text, animate]);

  const isTyping = animate && visibleLen < text.length;

  return (
    <p
      onClick={() => isTyping && setVisibleLen(text.length)}
      className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap select-text"
      title={isTyping ? 'Click to show full text immediately' : undefined}
    >
      {text.slice(0, visibleLen)}
      {isTyping && (
        <span className="inline-block w-[2px] h-3.5 bg-orange-500 align-middle ml-0.5 animate-pulse" />
      )}
    </p>
  );
};

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  projectId,
  projectName = 'Current Project',
  userId,
  userRole = 'owner',
  projects,
  messages,
  versions = [],
  isGenerating,
  liveEvents = [],
  liveStartedAtMs = null,
  liveExecutionMode,
  liveSelectedAgents = [],
  liveThoughtText = '',
  isThinking = false,
  liveThoughtDurationMs = 0,
  projectLastPrompt,
  projectDescription,
  projectFilesCount = 0,
  errorMessage,
  aiConfigured,
  historyOpen: controlledHistoryOpen,
  historyTab: controlledHistoryTab,
  onHistoryOpenChange,
  onHistoryTabChange,
  selectedElement = null,
  onClearSelectedElement,
  targetStack = 'auto',
  targetDatabase = 'auto',
  onOpenStackSelector,
  onSendPrompt,
  onUpdatePlanSpec,
  onStopGeneration,
  onSelectFile,
  onRestoreVersion,
  onPreviewVersion,
  onSetMessageFeedback,
  onAppendGeneratedImages,
  onSwitchProject,
  onNewChatProject,
  onClearError,
}) => {
  const { getStackLogo } = useStackStudioLogos();
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ChatComposerMode>('build');
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [openRevertCardIds, setOpenRevertCardIds] = useState<Record<string, boolean>>({});
  const [dismissedRevertIds, setDismissedRevertIds] = useState<Record<string, boolean>>({});
  const [revertedMsgId, setRevertedMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [openMoreMenuId, setOpenMoreMenuId] = useState<string | null>(null);
  const [internalHistoryOpen, setInternalHistoryOpen] = useState(false);
  const [internalHistoryTab, setInternalHistoryTab] = useState<'timeline' | 'projects'>('timeline');
  const [historySearch, setHistorySearch] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [imageGenOpen, setImageGenOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const historyOpen = controlledHistoryOpen ?? internalHistoryOpen;
  const setHistoryOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(historyOpen) : next;
    setInternalHistoryOpen(resolved);
    onHistoryOpenChange?.(resolved);
  };

  const historyTab = controlledHistoryTab ?? internalHistoryTab;
  const setHistoryTab = (next: 'timeline' | 'projects') => {
    setInternalHistoryTab(next);
    onHistoryTabChange?.(next);
  };

  // Unified Lightbox state (supports pending attachments, chat history images, and AI generated images)
  const [lightboxState, setLightboxState] = useState<{
    images: LightboxImageItem[];
    index: number;
  } | null>(null);

  const {
    attachments,
    uploading,
    uploadProgress,
    uploadError,
    clearUploadError,
    processFiles,
    attachDataUrl,
    removeAttachment,
    clearAttachments,
  } = useAttachments(userId, userRole);

  // Track which message IDs already existed when opening/switching to a project,
  // so historical messages render immediately while newly arrived AI replies type out live.
  const seededProjectRef = useRef<{ projectId: string; ids: Set<string> }>({
    projectId: '',
    ids: new Set(),
  });
  if (seededProjectRef.current.projectId !== projectId) {
    seededProjectRef.current = {
      projectId,
      ids: new Set(messages.map((m) => m.id)),
    };
  }

  const sortedProjects = useMemo(
    () =>
      [...projects].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    [projects]
  );

  const filteredHistoryProjects = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sortedProjects;
    return sortedProjects.filter((p) => {
      if (p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) {
        return true;
      }
      if (p.lastPrompt && p.lastPrompt.toLowerCase().includes(q)) return true;
      return p.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [historySearch, sortedProjects]);

  const promptTimelineEntries = useMemo(() => {
    const entries: Array<{
      index: number;
      userMsg: ConversationMessage;
      replyMsg?: ConversationMessage;
      version?: ProjectVersion;
    }> = [];
    let promptNum = 0;
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.role !== 'user') continue;
      promptNum += 1;
      const nextMsg = messages[i + 1]?.role === 'assistant' ? messages[i + 1] : undefined;
      const matchedVer = nextMsg
        ? versions.find((v) => v.id === nextMsg.versionId) ??
          versions.find(
            (v) => Math.abs(new Date(v.createdAt).getTime() - new Date(nextMsg.createdAt).getTime()) < 30_000
          )
        : undefined;
      entries.push({
        index: promptNum,
        userMsg: m,
        replyMsg: nextMsg,
        version: matchedVer,
      });
    }
    return entries.reverse();
  }, [messages, versions]);

  const otherProjectsWithChats = useMemo(
    () =>
      sortedProjects.filter((p) => p.id !== projectId && p.messages.length > 0).slice(0, 3),
    [sortedProjects, projectId]
  );

  const pendingVisualLightboxItems = useMemo<LightboxImageItem[]>(
    () =>
      attachments
        .filter(
          (a) =>
            (a.category === 'image' || a.category === 'screenshot') &&
            (a.assetUrl || a.previewUrl)
        )
        .map((a) => ({
          id: a.id,
          url: a.assetUrl || a.previewUrl || '',
          name: a.name,
          subtitle: a.category === 'screenshot' ? 'UI Screenshot' : 'Image',
          sizeBytes: a.sizeBytes,
          mimeType: a.mimeType,
          isPendingAttachment: true,
        })),
    [attachments]
  );

  const latestAssistantMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i];
    }
    return null;
  }, [messages]);

  const latestVersionedAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        m.role === 'assistant' &&
        (m.versionId || (m.modifiedFiles && m.modifiedFiles.length > 0))
      ) {
        return m.id;
      }
    }
    return null;
  }, [messages]);

  const feedRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
  };

  const jumpToMessage = (messageId: string) => {
    setHistoryOpen(false);
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      const node = messageRefs.current[messageId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 2000);
  };

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages.length, isGenerating, liveEvents.length, liveThoughtText.length, projectId]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 140);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGenerating || uploading) return;
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;
    const finalPrompt =
      trimmed ||
      'Analyze the attached references (UI screenshots, images, documents, or code) and update the application accordingly.';
    onSendPrompt(
      finalPrompt,
      mode,
      attachments.length > 0 ? attachments : undefined
    );
    setInput('');
    clearAttachments();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  const resolveVersionForMessage = (msg: ConversationMessage): ProjectVersion | undefined => {
    if (msg.versionId) {
      const exact = versions.find((v) => v.id === msg.versionId);
      if (exact) return exact;
    }
    if (versions.length === 0) return undefined;
    const msgTime = new Date(msg.createdAt).getTime();
    let best: ProjectVersion | undefined;
    let bestDiff = Infinity;
    for (const v of versions) {
      const diff = Math.abs(new Date(v.createdAt).getTime() - msgTime);
      if (diff < 30_000 && diff < bestDiff) {
        best = v;
        bestDiff = diff;
      }
    }
    return best;
  };

  const attachRemoteOrDataUrlToComposer = async (item: LightboxImageItem, askPrompt?: string) => {
    await attachDataUrl(item.url, item.name || 'reference.png', 'screenshot');
    if (askPrompt && !input.trim()) {
      setInput(askPrompt);
    }
    setTimeout(() => composerInputRef.current?.focus(), 60);
  };

  const getPrecedingUserPrompt = (msgIndex: number): string => {
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].content;
    }
    return '';
  };

  return (
    <div className="relative flex flex-col h-full bg-white dark:bg-[#070B14] border-r border-slate-200 dark:border-white/10">
      {/* Clean White Header with AI Chat / History tabs & New Conversation */}
      <div className="h-11 px-2.5 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-0.5 bg-slate-100/90 dark:bg-white/[0.06] p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              !historyOpen
                ? 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            <span>AI Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              historyOpen
                ? 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="View prompt history, snapshots, and all saved projects"
          >
            <History className="w-3 h-3" />
            <span>History</span>
            <span className="tabular-nums text-[10px] opacity-65">
              {projects.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] pr-1">
            <Sparkles className="w-3 h-3" />
            <span>SELVIX AI</span>
          </span>
          {aiConfigured === false && (
            <span className="text-[10px] font-medium text-orange-600 dark:text-orange-400">
              Offline
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              onNewChatProject();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title="Start a new conversation (previous chat stays saved in History)"
            aria-label="Start new conversation"
          >
            <Plus className="w-3 h-3" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Project & Chat History Drawer */}
      {historyOpen && (
        <div className="absolute inset-x-0 top-11 bottom-0 z-20 bg-white dark:bg-[#070B14] flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/90 dark:bg-[#0B1221]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                AI Chat &amp; Version History
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Review every prompt asked &amp; restore snapshots
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10"
              aria-label="Close history"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Switcher: Current Chat Prompts/Versions vs All Projects */}
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#090F1E]">
            <button
              type="button"
              onClick={() => setHistoryTab('timeline')}
              className={`py-2 px-2 text-[11px] font-semibold border-b-2 transition-colors truncate ${
                historyTab === 'timeline'
                  ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#60A5FA] bg-white dark:bg-[#070B14]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              This Chat ({promptTimelineEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('projects')}
              className={`py-2 px-2 text-[11px] font-semibold border-b-2 transition-colors truncate ${
                historyTab === 'projects'
                  ? 'border-[#0B57D0] text-[#0B57D0] dark:text-[#60A5FA] bg-white dark:bg-[#070B14]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Projects ({projects.length})
            </button>
          </div>

          {historyTab === 'timeline' ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {/* Prompts asked in this project */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Prompts Asked in {projectName}</span>
                  <span className="tabular-nums">{promptTimelineEntries.length} total</span>
                </div>

                {promptTimelineEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 p-4 text-center space-y-1.5">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      No AI prompts yet in this project
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Every prompt you ask and every AI reply appears here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {promptTimelineEntries.map((entry) => (
                      <div
                        key={entry.userMsg.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0D1322] p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold text-[#0B57D0] dark:text-[#60A5FA] uppercase">
                            #{entry.index} · {entry.userMsg.mode || 'build'}
                          </span>
                          <span className="tabular-nums">
                            {formatVersionTimestamp(entry.userMsg.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {entry.userMsg.content}
                        </p>

                        {entry.replyMsg && (
                          <p
                            className={`text-[11px] line-clamp-2 leading-snug ${
                              entry.replyMsg.errorDetail
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            AI: {entry.replyMsg.content}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                          <button
                            type="button"
                            onClick={() => jumpToMessage(entry.userMsg.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>View in chat</span>
                          </button>

                          {entry.version && onRestoreVersion && (
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreVersion(entry.version!.id);
                                setHistoryOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore version</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved Version Snapshots */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Saved Version Snapshots</span>
                  <span className="tabular-nums">{versions.length}</span>
                </div>

                {versions.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    No snapshots saved yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                            {ver.label}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {ver.source.toUpperCase()} · {Object.keys(ver.files).length} files ·{' '}
                            {formatVersionTimestamp(ver.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onPreviewVersion && (
                            <button
                              type="button"
                              onClick={() => {
                                onPreviewVersion(ver.id);
                                setHistoryOpen(false);
                              }}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-white/15 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                            >
                              Preview
                            </button>
                          )}
                          {onRestoreVersion && (
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreVersion(ver.id);
                                setHistoryOpen(false);
                              }}
                              className="px-2 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-semibold"
                            >
                              Restore
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="p-2.5 border-b border-slate-200 dark:border-white/10 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search projects or AI prompts..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryOpen(false);
                    onNewChatProject();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Project Chat</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {filteredHistoryProjects.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                    No matching projects or chat history found.
                  </p>
                ) : (
                  filteredHistoryProjects.map((proj) => {
                    const isCurrent = proj.id === projectId;
                    const lastUserMsg = [...proj.messages]
                      .reverse()
                      .find((m) => m.role === 'user');
                    const lastMsg = proj.messages[proj.messages.length - 1];
                    const userPromptsCount = proj.messages.filter((m) => m.role === 'user').length;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          onSwitchProject(proj.id);
                          setHistoryOpen(false);
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                          isCurrent
                            ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-orange-500/60'
                        }`}
                      >
                        {proj.previewImage ? (
                          <img
                            src={proj.previewImage}
                            alt={proj.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-9 rounded-md object-cover border border-slate-200 dark:border-white/10 shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-11 h-9 rounded-md bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                            <MessageSquare className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA]" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {proj.name}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#0B57D0] text-white shrink-0">
                                Active
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug">
                            {lastUserMsg
                              ? `Prompt: "${lastUserMsg.content}"`
                              : proj.lastPrompt
                              ? `Prompt: "${proj.lastPrompt}"`
                              : lastMsg
                              ? lastMsg.content
                              : proj.description}
                          </p>

                          <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums pt-0.5">
                            <span>
                              {userPromptsCount} prompts · {proj.messages.length} msgs ·{' '}
                              {Object.keys(proj.files).length} files
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {formatRelativeTime(proj.updatedAt)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className="flex-1 overflow-y-auto p-4 space-y-5 relative"
      >
        {messages.length === 0 && !isGenerating && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#0D1322] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {projectName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {projectLastPrompt || projectFilesCount > 0
                    ? `Project saved${projectFilesCount > 0 ? ` · ${projectFilesCount} files` : ''}`
                    : 'No AI prompts asked in this workspace yet'}
                </div>
              </div>
            </div>

            {projectLastPrompt ? (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] px-3 py-2 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Last saved prompt
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {projectLastPrompt}
                </p>
              </div>
            ) : projectDescription && projectDescription !== 'Multi-language software workspace' ? (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] px-3 py-2 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Project summary
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {projectDescription}
                </p>
              </div>
            ) : null}

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Describe what you want to build below. All prompts you ask, AI thinking, replies, and code versions stay saved here automatically.
            </p>

            {otherProjectsWithChats.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Your saved AI chats in other projects
                </div>
                {otherProjectsWithChats.map((p) => {
                  const lastPromptText =
                    p.lastPrompt ||
                    [...p.messages].reverse().find((m) => m.role === 'user')?.content ||
                    p.messages[p.messages.length - 1]?.content ||
                    '';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSwitchProject(p.id)}
                      className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] hover:border-[#0B57D0] transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {lastPromptText}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#0B57D0] dark:text-[#60A5FA] shrink-0">
                        {p.messages.length} msgs
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const toolsOpen = expandedTools[msg.id] ?? false;
            const isLatestAssistant =
              !isUser &&
              idx === messages.length - 1 &&
              !seededProjectRef.current.ids.has(msg.id);

            if (isUser) {
              const userVisualAttachments = (msg.attachments ?? []).filter(
                (att) => Boolean(att.assetUrl || att.previewUrl)
              );
              const userLightboxItems: LightboxImageItem[] = userVisualAttachments.map((att) => ({
                id: att.id,
                url: att.assetUrl || att.previewUrl || '',
                name: att.name,
                subtitle: att.category === 'screenshot' ? 'UI Screenshot' : 'Image',
                sizeBytes: att.sizeBytes,
                mimeType: att.mimeType,
              }));

              return (
                <div
                  key={msg.id}
                  ref={(el) => {
                    messageRefs.current[msg.id] = el;
                  }}
                  className={`ml-6 rounded-2xl rounded-tr-md bg-[#F4F6F8] dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 space-y-2 transition-all ${
                    highlightedMsgId === msg.id ? 'ring-2 ring-orange-400/70 ring-offset-2 dark:ring-offset-[#070B14]' : ''
                  }`}
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.attachments.map((att) => {
                        const imgSrc = att.assetUrl || att.previewUrl;
                        if (imgSrc) {
                          return (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => {
                                const vIdx = userLightboxItems.findIndex((i) => i.id === att.id);
                                setLightboxState({
                                  images: userLightboxItems,
                                  index: Math.max(0, vIdx),
                                });
                              }}
                              className="group relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-white/15 hover:border-[#0B57D0] transition-all focus:outline-none"
                              title="Click to preview, zoom, or annotate image"
                            >
                              <img
                                src={imgSrc}
                                alt={att.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Maximize2 className="w-4 h-4 text-white" />
                              </span>
                            </button>
                          );
                        }
                        return (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-medium text-slate-700 dark:text-slate-200 max-w-full"
                          >
                            {att.category === 'code' ? (
                              <FileCode2 className="w-3 h-3 shrink-0 text-[#0B57D0]" />
                            ) : (
                              <FileText className="w-3 h-3 shrink-0 text-slate-500" />
                            )}
                            <span className="truncate max-w-[140px]">{att.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap select-text">
                    {msg.content}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span
                      className={`uppercase tracking-wider font-mono font-semibold ${
                        msg.mode === 'plan'
                          ? 'text-orange-600 dark:text-orange-400'
                          : msg.mode === 'chat'
                          ? 'text-[#0B57D0] dark:text-[#60A5FA]'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {msg.mode || 'build'}
                    </span>
                    <span className="tabular-nums">
                      {formatVersionTimestamp(msg.createdAt)}
                    </span>
                  </div>
                </div>
              );
            }

            const matchedVersion = resolveVersionForMessage(msg);
            const hasVersionSnapshot = Boolean(
              matchedVersion || msg.versionId || (msg.modifiedFiles && msg.modifiedFiles.length > 0)
            );
            const showRevertCard =
              hasVersionSnapshot &&
              !dismissedRevertIds[msg.id] &&
              (openRevertCardIds[msg.id] ?? msg.id === latestVersionedAssistantId);

            const generatedLightboxItems: LightboxImageItem[] = (msg.generatedImages ?? []).map(
              (img) => ({
                id: img.id,
                url: img.url,
                name: img.name,
                subtitle: 'AI Generated Image',
                prompt: img.prompt,
                mimeType: img.mimeType,
              })
            );

            const precedingUserPrompt = getPrecedingUserPrompt(idx);

            return (
              <div
                key={msg.id}
                ref={(el) => {
                  messageRefs.current[msg.id] = el;
                }}
                className={`space-y-2.5 text-slate-800 dark:text-slate-200 rounded-xl transition-all ${
                  highlightedMsgId === msg.id
                    ? 'ring-2 ring-orange-400/70 p-2 bg-orange-50/40 dark:bg-orange-500/5'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    SELVIX AI
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {msg.mode
                        ? ` · ${
                            msg.mode === 'fix'
                              ? 'Auto-Fix'
                              : msg.mode === 'plan'
                              ? 'Plan'
                              : msg.mode === 'chat'
                              ? 'Chat (read-only)'
                              : 'Build'
                          }`
                        : ''}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatVersionTimestamp(msg.createdAt)}</span>
                </div>

                {/* Persisted Lovable-style collapsible AI thinking block */}
                {msg.thoughtText && msg.thoughtText.trim() && (
                  <ThinkingBlock
                    thoughtText={msg.thoughtText}
                    isThinking={false}
                    durationMs={msg.thoughtDurationMs}
                    defaultExpanded={false}
                  />
                )}

                {/* Compact collapsible execution summary from the real run */}
                {msg.executionEvents && msg.executionEvents.length > 0 && (
                  <ExecutionProgressCard
                    isRunning={false}
                    events={msg.executionEvents}
                    metrics={msg.executionMetrics}
                    executionMode={msg.executionMode ?? msg.agentPipeline?.executionMode}
                    selectedAgents={msg.selectedAgents ?? msg.agentPipeline?.selectedAgents}
                    defaultExpanded={false}
                  />
                )}

                <TypewriterMessage
                  text={msg.content}
                  animate={isLatestAssistant}
                  onTick={() => scrollToBottom('auto')}
                />

                {/* Structured Actionable Implementation Plan Card */}
                {(msg.planSpec || (msg.plan && msg.plan.length > 0)) && (
                  <ImplementationPlanCard
                    planSpec={msg.planSpec}
                    fallbackSteps={msg.plan}
                    disabled={isGenerating}
                    onUpdatePlan={
                      onUpdatePlanSpec
                        ? (nextPlan) => onUpdatePlanSpec(msg.id, nextPlan)
                        : undefined
                    }
                    onStartBuilding={(approvedPlan, formattedText) => {
                      setMode('build');
                      onSendPrompt(
                        `Execute the approved implementation plan for "${projectName}":\n\n${approvedPlan.implementationSteps
                          .map((s, i) => `${i + 1}. ${s.title}`)
                          .join('\n')}`,
                        'build',
                        undefined,
                        formattedText
                      );
                    }}
                  />
                )}

                {/* Security Agent review warnings (if any) */}
                {msg.reviewWarnings && msg.reviewWarnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>Security Agent Review ({msg.reviewWarnings.length})</span>
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300/90 list-disc list-inside">
                      {msg.reviewWarnings.map((w, wi) => (
                        <li key={wi}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {msg.errorDetail && precedingUserPrompt && !isGenerating && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSendPrompt(precedingUserPrompt, 'build')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/10 text-[11px] font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-500/20"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry prompt</span>
                    </button>
                  </div>
                )}

                {/* AI Generated Image Grid inside Chat (Screenshot 2) */}
                {msg.generatedImages && msg.generatedImages.length > 0 && (
                  <div
                    className={`grid gap-1.5 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0D1322] p-1 ${
                      msg.generatedImages.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {msg.generatedImages.map((img, imgIdx) => (
                      <div
                        key={img.id}
                        className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-[#080D1A]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              images: generatedLightboxItems,
                              index: imgIdx,
                            })
                          }
                          className="w-full h-full block focus:outline-none"
                          title="Click to preview, zoom, download, or use image"
                        >
                          <img
                            src={img.url}
                            alt={img.prompt || img.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                        </button>

                        {/* Hover Quick Actions */}
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                images: generatedLightboxItems,
                                index: imgIdx,
                              })
                            }
                            className="w-7 h-7 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center backdrop-blur-xs"
                            title="Preview full image"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              attachRemoteOrDataUrlToComposer(
                                generatedLightboxItems[imgIdx],
                                'Use this generated image inside my app layout'
                              )
                            }
                            className="w-7 h-7 rounded-lg bg-[#0B57D0]/90 hover:bg-[#0B57D0] text-white flex items-center justify-center backdrop-blur-xs"
                            title="Attach to prompt / Use in app"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={img.url}
                            download={img.name}
                            className="w-7 h-7 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center backdrop-blur-xs"
                            title="Download image"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {msg.modifiedFiles && msg.modifiedFiles.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {msg.modifiedFiles.map((file) => (
                      <button
                        key={`${file.path}-${file.action}`}
                        onClick={() => file.action !== 'delete' && onSelectFile(file.path)}
                        disabled={file.action === 'delete'}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] hover:border-orange-500/60 text-xs font-mono text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FileCode2 className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span className="truncate">{file.path}</span>
                        </span>
                        <span className="text-[11px] text-slate-400 capitalize shrink-0">
                          {file.action}d
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Collapsible "Used X tools >" Summary (Screenshot 2) */}
                {msg.toolSteps && msg.toolSteps.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTools((prev) => ({ ...prev, [msg.id]: !toolsOpen }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>Used {msg.toolSteps.length} tools</span>
                      {toolsOpen ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                    </button>
                    {toolsOpen && (
                      <div className="mt-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] p-2.5 space-y-1.5">
                        {msg.toolSteps.map((step, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex items-start justify-between gap-2 text-[11px]"
                          >
                            <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                              {step.tool}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 text-right">
                              {step.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {(typeof msg.tokensUsed === 'number' || msg.mode === 'fix' || msg.agentPipeline) && (
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {(msg.mode === 'fix' || msg.creditsCharged === 0) && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">
                        Free Auto-Fix · 0 credits charged
                      </span>
                    )}
                    {typeof msg.tokensUsed === 'number' && msg.tokensUsed > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        <span>{msg.tokensUsed.toLocaleString()} tokens</span>
                      </span>
                    )}
                    {msg.agentPipeline && (
                      <span className="text-[10px] text-slate-400 truncate max-w-full">
                        SELVIX AI{msg.agentPipeline.autoFixed ? ' · Auto-Fixed' : ' · Verified'}
                      </span>
                    )}
                  </div>
                )}

                {/* Screenshot 1 Action Bar directly under AI reply: Revert, Thumbs Up, Thumbs Down, Copy, More (...) */}
                <div className="relative flex items-center gap-1 pt-0.5 text-slate-500 dark:text-slate-400">
                  {hasVersionSnapshot && (
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedRevertIds((prev) => ({ ...prev, [msg.id]: false }));
                        setOpenRevertCardIds((prev) => ({
                          ...prev,
                          [msg.id]: !showRevertCard,
                        }));
                      }}
                      className={`p-1.5 rounded-lg transition-colors ${
                        showRevertCard
                          ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                          : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title="Revert or preview this version"
                      aria-label="Revert to this version"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onSetMessageFeedback?.(
                        msg.id,
                        msg.feedback === 'up' ? undefined : 'up'
                      )
                    }
                    className={`p-1.5 rounded-lg transition-colors ${
                      msg.feedback === 'up'
                        ? 'text-[#0B57D0] dark:text-[#60A5FA] bg-blue-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Helpful response"
                    aria-label="Thumbs up"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSetMessageFeedback?.(
                        msg.id,
                        msg.feedback === 'down' ? undefined : 'down'
                      )
                    }
                    className={`p-1.5 rounded-lg transition-colors ${
                      msg.feedback === 'down'
                        ? 'text-orange-600 dark:text-orange-400 bg-orange-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Response needs improvement"
                    aria-label="Thumbs down"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafe(msg.content);
                      if (ok) {
                        setCopiedMsgId(msg.id);
                        setTimeout(() => setCopiedMsgId(null), 1800);
                      }
                    }}
                    className="inline-flex items-center gap-1 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Copy response text"
                    aria-label="Copy response text"
                  >
                    {copiedMsgId === msg.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Copied
                        </span>
                      </>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMoreMenuId((prev) => (prev === msg.id ? null : msg.id))
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors"
                      title="More message actions"
                      aria-label="More actions"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {openMoreMenuId === msg.id && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setOpenMoreMenuId(null)}
                        />
                        <div className="absolute left-0 bottom-8 w-48 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-xl p-1 z-30 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              const md = [
                                msg.content,
                                msg.plan?.length
                                  ? `\n### Plan\n${msg.plan.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
                                  : '',
                                msg.modifiedFiles?.length
                                  ? `\n### Modified Files\n${msg.modifiedFiles.map((f) => `- \`${f.path}\` (${f.action})`).join('\n')}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join('\n');
                              await copyTextSafe(md);
                              setCopiedMsgId(msg.id);
                              setTimeout(() => setCopiedMsgId(null), 1800);
                              setOpenMoreMenuId(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-2 text-slate-700 dark:text-slate-200"
                          >
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            <span>Copy as Markdown</span>
                          </button>

                          {precedingUserPrompt && (
                            <button
                              type="button"
                              onClick={() => {
                                setInput(precedingUserPrompt);
                                setOpenMoreMenuId(null);
                                composerInputRef.current?.focus();
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-2 text-slate-700 dark:text-slate-200"
                            >
                              <Wand2 className="w-3.5 h-3.5 text-slate-400" />
                              <span>Reuse prompt</span>
                            </button>
                          )}

                          {precedingUserPrompt && !isGenerating && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMoreMenuId(null);
                                onSendPrompt(precedingUserPrompt, 'build');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-2 text-slate-700 dark:text-slate-200"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                              <span>Regenerate response</span>
                            </button>
                          )}

                          {msg.modifiedFiles?.[0] && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectFile(msg.modifiedFiles![0].path);
                                setOpenMoreMenuId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-2 text-slate-700 dark:text-slate-200"
                            >
                              <FileCode2 className="w-3.5 h-3.5 text-slate-400" />
                              <span>Inspect code changes</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {msg.feedback === 'down' && precedingUserPrompt && !isGenerating && (
                    <button
                      type="button"
                      onClick={() =>
                        onSendPrompt(
                          `Improve and fix the previous result for: ${precedingUserPrompt}`,
                          'build'
                        )
                      }
                      className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/10 text-[10px] font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Improve
                    </button>
                  )}
                </div>

                {/* Screenshot 1 Inline Version Card ("Revert to this version" / "Preview version ↗") */}
                {showRevertCard && (
                  <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50/90 dark:bg-[#0D1322] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Revert to this version
                      </span>
                      <button
                        type="button"
                        onClick={() => onPreviewVersion?.(matchedVersion?.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0B57D0] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap"
                      >
                        <span>Preview version</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      This will revert your project to how it looked on{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {formatVersionTimestamp(matchedVersion?.createdAt || msg.createdAt)}
                      </span>
                      . Recent changes after this point stay in the chat and can be reapplied anytime.
                    </p>

                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedRevertIds((prev) => ({ ...prev, [msg.id]: true }));
                          setOpenRevertCardIds((prev) => ({ ...prev, [msg.id]: false }));
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11192E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!matchedVersion && !onRestoreVersion}
                        onClick={() => {
                          const targetId = matchedVersion?.id || msg.versionId || versions[1]?.id;
                          if (targetId && onRestoreVersion) {
                            onRestoreVersion(targetId);
                            setRevertedMsgId(msg.id);
                            setTimeout(() => setRevertedMsgId(null), 2200);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs font-semibold transition-colors disabled:opacity-40"
                      >
                        {revertedMsgId === msg.id ? 'Reverted!' : 'Revert'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

        {isGenerating && (
          <div className="space-y-2.5">
            {(isThinking || liveThoughtText.trim().length > 0) && (
              <ThinkingBlock
                thoughtText={liveThoughtText}
                isThinking={isThinking}
                durationMs={liveThoughtDurationMs || undefined}
                startedAtMs={liveStartedAtMs}
                defaultExpanded={true}
              />
            )}
            <ExecutionProgressCard
              isRunning={true}
              events={liveEvents}
              executionMode={liveExecutionMode}
              selectedAgents={liveSelectedAgents}
              startedAtMs={liveStartedAtMs}
              onStop={onStopGeneration}
              defaultExpanded={true}
            />
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 space-y-2">
            <div className="flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
            <button
              onClick={onClearError}
              className="text-[11px] font-semibold text-red-700 dark:text-red-300 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Floating Scroll-to-Bottom Button (Screenshots 1 & 2) */}
      {showScrollBottom && (
        <div className="pointer-events-none absolute bottom-[128px] inset-x-0 flex justify-center z-10">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="pointer-events-auto w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11192E] text-slate-700 dark:text-slate-200 shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
            title="Scroll to latest message"
            aria-label="Scroll to latest message"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Contextual Follow-Up Suggestion Chips (Screenshot 2) */}
      {latestAssistantMsg?.suggestedFollowUps &&
        latestAssistantMsg.suggestedFollowUps.length > 0 &&
        !isGenerating && (
          <div className="px-3 pt-2 pb-0.5 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 dark:border-white/5 bg-slate-50/70 dark:bg-[#05070D]">
            {latestAssistantMsg.suggestedFollowUps.map((chip, cIdx) => (
              <button
                key={cIdx}
                type="button"
                onClick={() => {
                  setInput(chip);
                  composerInputRef.current?.focus();
                }}
                className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111521] hover:border-[#0B57D0] text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

      {/* Clean Elevated Bottom Composer with 3-Mode Selector & Real Model Picker */}
      <form
        onSubmit={handleSubmit}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="p-3 border-t border-slate-200 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#05070D] shrink-0 space-y-2"
      >
        {/* 3-Mode Segmented Control + Real Mode Helper */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    active
                      ? opt.id === 'plan'
                        ? 'bg-white dark:bg-[#131C31] text-orange-600 dark:text-orange-400 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                        : opt.id === 'chat'
                        ? 'bg-white dark:bg-[#131C31] text-[#0B57D0] dark:text-[#60A5FA] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                        : 'bg-white dark:bg-[#131C31] text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.id === 'build' ? (
                    <Code2 className="w-3 h-3" />
                  ) : opt.id === 'chat' ? (
                    <MessageSquare className="w-3 h-3" />
                  ) : (
                    <ListChecks className="w-3 h-3" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
            {activeModeMeta.hint}
          </span>
        </div>

        <div
          className={`rounded-2xl border border-slate-200 dark:border-white/10 focus-within:border-[#0B57D0]/50 dark:focus-within:border-[#60A5FA]/50 bg-white dark:bg-[#111521] shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-2.5 transition-all ${
            isDraggingOver ? 'ring-2 ring-orange-500 border-orange-400' : ''
          }`}
        >
          {selectedElement && (
            <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/25 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                <Crosshair className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span className="font-mono font-semibold text-orange-700 dark:text-orange-300 shrink-0">
                  &lt;{selectedElement.tagName}&gt;
                </span>
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  &ldquo;{selectedElement.textSnippet}&rdquo;
                </span>
              </div>
              {onClearSelectedElement && (
                <button
                  type="button"
                  onClick={onClearSelectedElement}
                  className="p-0.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
                  title="Clear targeted element"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          <AttachmentPreviewStrip
            attachments={attachments}
            uploading={uploading}
            uploadProgress={uploadProgress}
            uploadError={uploadError}
            onRemove={removeAttachment}
            onClearError={clearUploadError}
            onPreviewImage={(attId) => {
              const vIdx = pendingVisualLightboxItems.findIndex((i) => i.id === attId);
              if (vIdx >= 0) {
                setLightboxState({
                  images: pendingVisualLightboxItems,
                  index: vIdx,
                });
              }
            }}
          />

          <textarea
            ref={composerInputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={isGenerating}
            placeholder={
              isDraggingOver
                ? 'Drop images, screenshots, documents, or code files here...'
                : activeModeMeta.placeholder
            }
            className="w-full resize-none bg-transparent text-xs sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/5 mt-1">
            <div className="flex items-center gap-1 min-w-0">
              <AttachmentPlusButton
                disabled={isGenerating || uploading}
                onSelectFiles={(files, category) => processFiles(files, category)}
                onOpenImageGenerator={() => setImageGenOpen(true)}
              />

              {/* Unified SELVIX AI Assistant Identity (provider routing stays server-side) */}
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.05] text-[11px] font-semibold text-slate-700 dark:text-slate-200 select-none shrink-0">
                <Sparkles className="w-3 h-3 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
                <span>SELVIX AI</span>
              </span>

              {onOpenStackSelector && (
                <button
                  type="button"
                  onClick={onOpenStackSelector}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition-colors truncate max-w-[115px] cursor-pointer"
                  title={`Open Stack Studio · ${targetStack === 'auto' ? 'Auto-Detect' : getStackCatalogEntry(targetStack).label} · DB: ${targetDatabase}`}
                >
                  {getStackLogo(targetStack) ? (
                    <StackLogoBadge
                      stackId={targetStack}
                      label={
                        targetStack === 'auto'
                          ? 'Auto-Detect'
                          : getStackCatalogEntry(targetStack).shortLabel
                      }
                      customLogoUrl={getStackLogo(targetStack)}
                      size="xs"
                    />
                  ) : (
                    <Cpu className="w-3 h-3 text-slate-400 shrink-0" />
                  )}
                  <span className="truncate">
                    {targetStack === 'auto'
                      ? 'Auto'
                      : getStackCatalogEntry(targetStack).shortLabel}
                  </span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={(!input.trim() && attachments.length === 0) || isGenerating || uploading}
              className={`h-8 px-3 rounded-full text-white disabled:opacity-35 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                mode === 'plan'
                  ? 'bg-orange-600 hover:bg-orange-700'
                  : 'bg-[#0B57D0] hover:bg-blue-700'
              }`}
              title={
                mode === 'plan'
                  ? 'Generate implementation plan'
                  : mode === 'chat'
                  ? 'Ask SELVIX AI (read-only)'
                  : 'Build with SELVIX AI'
              }
              aria-label={mode === 'plan' ? 'Plan' : mode === 'chat' ? 'Ask' : 'Build'}
            >
              <span>{mode === 'plan' ? 'Plan' : mode === 'chat' ? 'Ask' : 'Build'}</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>

      {/* AI Image Studio Modal */}
      <ImageGeneratorModal
        open={imageGenOpen}
        onClose={() => setImageGenOpen(false)}
        onGenerated={(genPrompt, images) => {
          if (onAppendGeneratedImages) {
            onAppendGeneratedImages(genPrompt, images);
          }
        }}
      />

      {/* Unified Interactive Image Preview Lightbox (Screenshot 3 + Extras) */}
      <ImageLightboxModal
        open={lightboxState !== null}
        images={lightboxState?.images ?? []}
        initialIndex={lightboxState?.index ?? 0}
        onClose={() => setLightboxState(null)}
        onAttachToChat={(item) => attachRemoteOrDataUrlToComposer(item)}
        onAskAIAboutImage={(item) =>
          attachRemoteOrDataUrlToComposer(
            item,
            'Analyze this image and use it accurately inside my app UI:'
          )
        }
        onSaveAnnotatedImage={(dataUrl, filename) =>
          attachDataUrl(dataUrl, filename, 'screenshot')
        }
        onRemovePending={removeAttachment}
      />
    </div>
  );
};
