import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  FileCode2,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Plus,
  Square,
  X,
} from 'lucide-react';
import type {
  CollaboratorRole,
  ConversationMessage,
  Project,
  PromptAttachment,
  SelectedPreviewElement,
} from '../../../shared/types/models.ts';
import {
  AttachmentPlusButton,
  AttachmentPreviewStrip,
} from '../../components/AttachmentControls.tsx';
import { useAttachments } from '../../hooks/useAttachments.ts';

interface AIChatPanelProps {
  projectId: string;
  userId: string;
  userRole?: CollaboratorRole;
  projects: Project[];
  messages: ConversationMessage[];
  isGenerating: boolean;
  errorMessage: string | null;
  aiConfigured: boolean | null;
  selectedElement?: SelectedPreviewElement | null;
  onClearSelectedElement?: () => void;
  onSendPrompt: (
    prompt: string,
    mode: 'build' | 'plan',
    attachments?: PromptAttachment[]
  ) => void;
  onStopGeneration: () => void;
  onSelectFile: (path: string) => void;
  onSwitchProject: (projectId: string) => void;
  onNewChatProject: () => void;
  onClearError: () => void;
}

const THINKING_PHASES = [
  'Architect is analyzing your prompt & UI structure...',
  'Coder is generating clean TypeScript & Tailwind components...',
  'Auto-Debugger is verifying imports & preview compilation...',
  'Finalizing live workspace update...',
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
      className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap"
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
  userId,
  userRole = 'owner',
  projects,
  messages,
  isGenerating,
  errorMessage,
  aiConfigured,
  selectedElement = null,
  onClearSelectedElement,
  onSendPrompt,
  onStopGeneration,
  onSelectFile,
  onSwitchProject,
  onNewChatProject,
  onClearError,
}) => {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'build' | 'plan'>('build');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [thinkingStep, setThinkingStep] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const {
    attachments,
    uploading,
    uploadProgress,
    uploadError,
    clearUploadError,
    processFiles,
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

  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, isGenerating, projectId]);

  useEffect(() => {
    if (!isGenerating) {
      setThinkingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setThinkingStep((prev) => (prev + 1) % THINKING_PHASES.length);
    }, 1600);
    return () => clearInterval(timer);
  }, [isGenerating]);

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

  const togglePlan = (id: string) => {
    setExpandedPlans((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  return (
    <div className="relative flex flex-col h-full bg-white dark:bg-[#070B14] border-r border-slate-200 dark:border-white/10">
      {/* Header */}
      <div className="h-11 px-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-white truncate">
            Selvix Chat
          </span>
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.07] text-slate-500 dark:text-slate-400">
            {aiConfigured === false ? 'Key needed' : 'Multi-Agent'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              historyOpen
                ? 'bg-[#0B57D0] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
            }`}
            title="Switch between saved project chats"
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            <span
              className={`tabular-nums text-[10px] px-1 rounded ${
                historyOpen
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {projects.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              onNewChatProject();
            }}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
            title="Start new project chat"
            aria-label="Start new project chat"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Lovable-Style Project & Chat History Drawer */}
      {historyOpen && (
        <div className="absolute inset-x-0 top-11 bottom-0 z-20 bg-white dark:bg-[#070B14] flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/90 dark:bg-[#0B1221]">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Project &amp; Chat History
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Continue any saved project right where you stopped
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

          <div className="p-2.5 border-b border-slate-200 dark:border-white/10">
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
            {sortedProjects.map((proj) => {
              const isCurrent = proj.id === projectId;
              const lastMsg = proj.messages[proj.messages.length - 1];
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
                      {lastMsg ? lastMsg.content : proj.description}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums pt-0.5">
                      <span>
                        {proj.messages.length} msgs · {Object.keys(proj.files).length} files
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {formatRelativeTime(proj.updatedAt)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Ask Selvix to build or refine your app
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Describe layouts, components, or features. Selvix updates targeted files while preserving your existing project.
            </p>
            <div className="space-y-1.5 pt-1">
              {[
                'Add a dark mode toggle and export CSV button',
                'Create an invoice generator with NGN and USD totals',
                'Add a contact form with validation and confirmation state',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="block w-full text-left text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080D1A] hover:border-orange-500/60 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const planOpen = expandedPlans[msg.id] ?? true;
            const isLatestAssistant =
              !isUser &&
              idx === messages.length - 1 &&
              !seededProjectRef.current.ids.has(msg.id);

            if (isUser) {
              return (
                <div
                  key={msg.id}
                  className="ml-8 rounded-2xl rounded-tr-sm bg-[#0B57D0] text-white px-3.5 py-2.5 space-y-2 shadow-sm"
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.attachments.map((att) =>
                        att.previewUrl ? (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-lg object-cover border border-white/25"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/15 border border-white/20 text-[11px] font-medium max-w-full"
                          >
                            {att.category === 'code' ? (
                              <FileCode2 className="w-3 h-3 shrink-0" />
                            ) : (
                              <FileText className="w-3 h-3 shrink-0" />
                            )}
                            <span className="truncate max-w-[140px]">{att.name}</span>
                          </div>
                        )
                      )}
                    </div>
                  )}
                  <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </p>
                </div>
              );
            }

            return (
              <div key={msg.id} className="space-y-2.5 text-slate-800 dark:text-slate-200">
                {msg.plan && msg.plan.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => togglePlan(msg.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.04]"
                    >
                      <span>Implementation Plan ({msg.plan.length} steps)</span>
                      {planOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {planOpen && (
                      <ol className="px-3 pb-2.5 space-y-1 border-t border-slate-200/70 dark:border-white/10 pt-2">
                        {msg.plan.map((step, i) => (
                          <li
                            key={i}
                            className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                          >
                            <span className="font-mono text-[11px] text-orange-500 shrink-0 tabular-nums">
                              0{i + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                <TypewriterMessage
                  text={msg.content}
                  animate={isLatestAssistant}
                  onTick={scrollToBottom}
                />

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
                        {msg.agentPipeline.architectModel} → {msg.agentPipeline.coderModel}
                        {msg.agentPipeline.autoFixed ? ' · Auto-Fixed' : ' · Verified'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {isGenerating && (
          <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                <Loader2 className="w-4 h-4 text-[#0B57D0] dark:text-[#2589FF] animate-spin shrink-0" />
                <span>{THINKING_PHASES[thinkingStep]}</span>
              </div>
              <button
                onClick={onStopGeneration}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            </div>
            <div className="flex items-center gap-1.5 pl-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B57D0] animate-bounce [animation-delay:-0.25s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#2589FF] animate-bounce [animation-delay:-0.12s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-bounce" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                Selvix is writing code...
              </span>
            </div>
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

      {/* Lovable-Style Glowing Bottom Composer with + Attachments & Drag-and-Drop */}
      <form
        onSubmit={handleSubmit}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#05070D] shrink-0"
      >
        <div
          className={`rounded-2xl p-[1px] bg-gradient-to-r from-[#2589FF]/60 via-slate-300/60 dark:via-slate-400/20 to-[#F97316]/65 transition-all ${
            isDraggingOver ? 'ring-2 ring-orange-500' : ''
          }`}
        >
          <div className="rounded-[15px] bg-white dark:bg-[#111521] p-2.5">
            {selectedElement && (
              <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/25 flex items-center justify-between gap-2">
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
            />

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              disabled={isGenerating}
              placeholder={
                isDraggingOver
                  ? 'Drop images, screenshots, documents, or code files here...'
                  : 'Ask Selvix to change layout, analyze screenshots, or add features...'
              }
              className="w-full resize-none bg-transparent text-xs sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-1.5">
                <AttachmentPlusButton
                  disabled={isGenerating || uploading}
                  onSelectFiles={(files, category) => processFiles(files, category)}
                />

                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'plan' ? 'build' : 'plan'))}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    mode === 'plan'
                      ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                >
                  {mode === 'plan' ? 'Plan Mode' : 'Build Mode'}
                </button>
              </div>

              <button
                type="submit"
                disabled={(!input.trim() && attachments.length === 0) || isGenerating || uploading}
                className="w-8 h-8 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
                title="Send prompt"
                aria-label="Send prompt"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
