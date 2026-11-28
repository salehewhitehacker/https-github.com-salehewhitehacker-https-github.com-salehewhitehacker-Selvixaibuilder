import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Layers,
  Star,
} from 'lucide-react';
import { STARTER_TEMPLATES } from '../../shared/templates/starterTemplates.ts';
import type {
  AppRoute,
  PlatformTemplateSummary,
  Project,
  PromptAttachment,
  TemplateDefinition,
} from '../../shared/types/models.ts';
import {
  AttachmentPlusButton,
  AttachmentPreviewStrip,
} from '../components/AttachmentControls.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '../components/ImageLightboxModal.tsx';
import type { ProjectListFilter } from '../components/Sidebar.tsx';
import { useAttachments } from '../hooks/useAttachments.ts';

interface DashboardPageProps {
  userId: string;
  userName: string;
  projects: Project[];
  templatesCatalog?: PlatformTemplateSummary[];
  onStartFromPrompt: (
    prompt: string,
    mode: 'build' | 'plan',
    attachments?: PromptAttachment[]
  ) => void;
  onOpenProject: (projectId: string) => void;
  onUseTemplate: (template: TemplateDefinition) => void;
  onNavigate: (route: AppRoute, filter?: ProjectListFilter) => void;
}

const PROMPT_EXAMPLES = [
  'Create a fintech SaaS landing page for Africa',
  'Build an e-commerce storefront with cart and checkout',
  'Create a school portal with student attendance & fees',
];

const TYPING_PLACEHOLDERS = [
  'Ask Selvix to create a fintech dashboard with NGN & USD...',
  'Ask Selvix to build an e-commerce store with live cart...',
  'Ask Selvix to create a school management portal...',
  'Ask Selvix to build a modern corporate website...',
];

export const DashboardPage: React.FC<DashboardPageProps> = ({
  userId,
  userName,
  projects,
  templatesCatalog,
  onStartFromPrompt,
  onOpenProject,
  onUseTemplate,
  onNavigate,
}) => {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'build' | 'plan'>('build');
  const [dockTab, setDockTab] = useState<'projects' | 'templates'>('templates');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [isFocused, setIsFocused] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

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
  } = useAttachments(userId, 'owner');

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const visualLightboxItems: LightboxImageItem[] = useMemo(
    () =>
      attachments
        .filter((a) => (a.category === 'image' || a.category === 'screenshot') && (a.assetUrl || a.previewUrl))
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

  // Animated typewriter placeholder when textarea is empty
  const [typedPlaceholder, setTypedPlaceholder] = useState('');
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (prompt.length > 0 || isFocused) return;
    const currentPhrase = TYPING_PLACEHOLDERS[phraseIdx] ?? TYPING_PLACEHOLDERS[0];

    const delay = deleting ? 22 : charIdx === currentPhrase.length ? 1600 : 38;
    const timer = setTimeout(() => {
      if (!deleting) {
        if (charIdx < currentPhrase.length) {
          setTypedPlaceholder(currentPhrase.slice(0, charIdx + 1));
          setCharIdx(charIdx + 1);
        } else {
          setDeleting(true);
        }
      } else {
        if (charIdx > 0) {
          setTypedPlaceholder(currentPhrase.slice(0, charIdx - 1));
          setCharIdx(charIdx - 1);
        } else {
          setDeleting(false);
          setPhraseIdx((prev) => (prev + 1) % TYPING_PLACEHOLDERS.length);
        }
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [prompt, isFocused, phraseIdx, charIdx, deleting]);

  const firstName = userName.split(' ')[0] || 'Builder';
  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 3);

  const mergedTemplates = useMemo(() => {
    const byId = new Map((templatesCatalog ?? []).map((item) => [item.id, item]));
    return STARTER_TEMPLATES.map((tpl) => {
      const override = byId.get(tpl.id);
      if (!override) return { ...tpl, isActive: true };
      return {
        ...tpl,
        name: override.name || tpl.name,
        category: override.category || tpl.category,
        tagline: override.tagline || tpl.tagline,
        description: override.description || tpl.description,
        targetUseCase: override.targetUseCase || tpl.targetUseCase,
        previewImage: override.previewImage || tpl.previewImage,
        isActive: override.isActive,
      };
    }).filter((tpl) => tpl.isActive !== false);
  }, [templatesCatalog]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (uploading) return;
    const cleaned = prompt.trim();
    if (!cleaned && attachments.length === 0) return;
    const finalPrompt =
      cleaned ||
      'Analyze the attached reference images, documents, or code and build a complete application based on them.';
    onStartFromPrompt(
      finalPrompt,
      mode,
      attachments.length > 0 ? attachments : undefined
    );
    setPrompt('');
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

  return (
    <div className="flex-1 h-full p-2 sm:p-3 bg-slate-100 dark:bg-[#05070D] overflow-hidden flex flex-col">
      {/* Glowing Outer Frame (Electric Blue top-left -> Orange bottom-right) */}
      <div className="flex-1 rounded-2xl p-[1.5px] bg-gradient-to-br from-[#2589FF]/85 via-blue-200/70 dark:via-[#1E3A8A]/40 to-[#F97316]/85 shadow-xl dark:shadow-2xl overflow-hidden flex flex-col">
        <div className="relative flex-1 rounded-[15px] bg-gradient-to-b from-white via-slate-50/90 to-white dark:from-[#030712] dark:via-[#030712] dark:to-[#030712] overflow-y-auto flex flex-col justify-between">
          {/* Sweeping Electric-Blue & Warm-Orange Wave Backdrop */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {/* Top-left electric blue glow */}
            <div
              className="absolute -top-28 -left-24 w-[620px] h-[520px] rounded-full blur-[120px] opacity-25 dark:opacity-55"
              style={{
                background:
                  'radial-gradient(circle, rgba(37,137,255,0.65) 0%, rgba(29,78,216,0.18) 55%, transparent 75%)',
              }}
            />
            {/* Bottom-right radiant orange glow */}
            <div
              className="absolute -bottom-24 -right-20 w-[680px] h-[480px] rounded-full blur-[120px] opacity-25 dark:opacity-65"
              style={{
                background:
                  'radial-gradient(circle, rgba(249,115,22,0.72) 0%, rgba(234,88,12,0.22) 55%, transparent 78%)',
              }}
            />

            {/* Architectural Sweeping Wave Curves */}
            <svg
              className="absolute inset-0 w-full h-full opacity-55 dark:opacity-90"
              viewBox="0 0 1440 900"
              preserveAspectRatio="none"
              fill="none"
            >
              <defs>
                <linearGradient id="wave-blue-orange-1" x1="0%" y1="60%" x2="100%" y2="40%">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.75" />
                  <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.45" />
                  <stop offset="68%" stopColor="#F97316" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#FB923C" stopOpacity="0.9" />
                </linearGradient>
                <linearGradient id="wave-blue-sweep" x1="0%" y1="0%" x2="80%" y2="100%">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.55" />
                  <stop offset="50%" stopColor="#2563EB" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wave-fill-bottom" x1="0%" y1="50%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.09" />
                  <stop offset="55%" stopColor="#0B1F4A" stopOpacity="0.07" />
                  <stop offset="100%" stopColor="#F97316" stopOpacity="0.14" />
                </linearGradient>
              </defs>

              <path
                d="M-60 460 C 180 280, 420 260, 740 120 C 980 20, 1240 -20, 1500 40"
                stroke="url(#wave-blue-sweep)"
                strokeWidth="2.5"
              />

              <path
                d="M-40 760 C 260 610, 560 790, 920 650 C 1180 550, 1340 460, 1500 490 L 1500 940 L -40 940 Z"
                fill="url(#wave-fill-bottom)"
              />
              <path
                d="M-40 760 C 260 610, 560 790, 920 650 C 1180 550, 1340 460, 1500 490"
                stroke="url(#wave-blue-orange-1)"
                strokeWidth="2.6"
              />
              <path
                d="M-40 830 C 310 690, 620 840, 1000 710 C 1220 635, 1360 560, 1500 585"
                stroke="url(#wave-blue-orange-1)"
                strokeWidth="1.5"
                opacity="0.6"
              />
            </svg>
          </div>

          {/* Top bar inside frame */}
          <div className="relative z-10 px-5 sm:px-6 pt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold tracking-wide text-slate-700 dark:text-slate-300">
              SELVIX AI BUILDER
            </span>
            <span className="hidden sm:inline">Describe It. Build It. Launch It.</span>
          </div>

          {/* Center Hero Focal Zone */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-5">
            <div className="w-full max-w-[680px] flex flex-col items-center text-center space-y-4">
              {/* Centered Large Selvix Emblem */}
              <BrandLogo size={88} className="drop-shadow-[0_10px_28px_rgba(37,99,235,0.22)]" />

              {/* Announcement Capsule */}
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="inline-flex items-center gap-2.5 px-2.5 py-1 rounded-full border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] backdrop-blur-md hover:border-[#2589FF]/60 transition-colors shadow-xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-[#0B57D0] text-white text-[11px] font-semibold">
                  New
                </span>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Introducing Selvix AI Builder
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              </button>

              {/* Main Hero Headline */}
              <h1
                className="font-display font-bold tracking-tight text-[#0A1628] dark:text-white leading-[1.12]"
                style={{ fontSize: 'clamp(1.75rem, 3.6vw, 2.6rem)', textWrap: 'balance' }}
              >
                What should we build,{' '}
                <span className="text-[#0B57D0] dark:text-[#2589FF]">{firstName}?</span>
              </h1>

              {/* Signature Glowing Prompt Composer with Live Typing Placeholder & Multimodal Attachments */}
              <form
                onSubmit={handleSubmit}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className="w-full pt-1"
              >
                <div
                  className={`rounded-2xl p-[1.5px] bg-gradient-to-r from-[#2589FF]/85 via-slate-300/60 dark:via-slate-500/30 to-[#F97316]/85 shadow-[0_16px_44px_rgba(15,23,42,0.09)] dark:shadow-[0_18px_50px_rgba(0,0,0,0.45)] transition-all ${
                    isDraggingOver ? 'ring-2 ring-orange-500 scale-[1.01]' : ''
                  }`}
                >
                  <div className="rounded-[15px] bg-white/95 dark:bg-[#111521]/92 backdrop-blur-xl px-4 pt-4 pb-3 text-left space-y-2.5">
                    <AttachmentPreviewStrip
                      attachments={attachments}
                      uploading={uploading}
                      uploadProgress={uploadProgress}
                      uploadError={uploadError}
                      onRemove={removeAttachment}
                      onClearError={clearUploadError}
                      onPreviewImage={(attId) => {
                        const idx = visualLightboxItems.findIndex((item) => item.id === attId);
                        if (idx >= 0) setLightboxIndex(idx);
                      }}
                    />

                    <div className="relative">
                      <textarea
                        value={prompt}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={handleKeyDown}
                        rows={2}
                        placeholder={
                          isDraggingOver
                            ? 'Drop images, screenshots, PDF/DOCX/TXT, or code files here...'
                            : isFocused
                            ? 'Describe your app or write instructions for your attached designs & files...'
                            : ''
                        }
                        className="w-full resize-none bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed relative z-10"
                      />
                      {prompt.length === 0 && !isFocused && !isDraggingOver && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 text-sm sm:text-[15px] text-slate-400 dark:text-slate-400 leading-relaxed"
                        >
                          <span>{typedPlaceholder}</span>
                          <span className="inline-block w-[2px] h-4 bg-orange-500 align-middle ml-0.5 animate-pulse" />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      {/* Left: Upgraded + Attachment Menu (Images, Docs, Code, Screenshots) */}
                      <AttachmentPlusButton
                        disabled={uploading}
                        onSelectFiles={(files, category) => processFiles(files, category)}
                        onOpenTemplates={() => onNavigate('templates')}
                      />

                      {/* Right: Plan Toggle, Build Mode, Submit */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMode((m) => (m === 'plan' ? 'build' : 'plan'))}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                            mode === 'plan'
                              ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                              : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                          }`}
                          title="Toggle architecture planning mode"
                        >
                          Plan
                        </button>

                        <button
                          type="button"
                          onClick={() => setMode('build')}
                          className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                            mode === 'build'
                              ? 'bg-orange-500/15 border-orange-500/50 text-orange-600 dark:text-orange-400'
                              : 'bg-slate-100 dark:bg-white/[0.08] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300'
                          }`}
                          title="Build mode active"
                          aria-label="Build mode"
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="submit"
                          disabled={(!prompt.trim() && attachments.length === 0) || uploading}
                          className="w-8 h-8 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white disabled:opacity-40 flex items-center justify-center transition-colors shrink-0 shadow-md"
                          title="Build with Selvix AI"
                          aria-label="Build with Selvix AI"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </form>

              {/* Quick Prompt Chips */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {PROMPT_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setPrompt(example)}
                    className="text-[11px] px-3 py-1 rounded-full border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/[0.04] hover:border-orange-500/60 text-slate-600 dark:text-slate-300 transition-colors shadow-2xs"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Floating Dock with Template Thumbnails & Resumeable Projects */}
          <div className="relative z-10 px-4 sm:px-6 pb-4">
            <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#060913]/90 backdrop-blur-xl px-4 py-3 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (dockTab === 'projects') {
                        setDockExpanded((v) => !v);
                      } else {
                        setDockTab('projects');
                        setDockExpanded(true);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      dockTab === 'projects'
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    My projects ({projects.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (dockTab === 'templates') {
                        setDockExpanded((v) => !v);
                      } else {
                        setDockTab('templates');
                        setDockExpanded(true);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      dockTab === 'templates'
                        ? 'bg-[#0B57D0] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Templates
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(dockTab === 'projects' ? 'projects' : 'templates', 'all')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 transition-colors whitespace-nowrap"
                >
                  <span>Browse all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {dockExpanded && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2.5 border-t border-slate-200 dark:border-white/10">
                  {dockTab === 'projects'
                    ? recentProjects.map((proj) => {
                        const lastMsg = proj.messages[proj.messages.length - 1];
                        return (
                          <button
                            key={proj.id}
                            onClick={() => onOpenProject(proj.id)}
                            className="group text-left rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:border-orange-500/60 overflow-hidden transition-colors flex flex-col"
                          >
                            {proj.previewImage && (
                              <div className="aspect-video w-full bg-slate-200 dark:bg-slate-900 overflow-hidden border-b border-slate-200 dark:border-white/10">
                                <img
                                  src={proj.previewImage}
                                  alt={proj.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                                />
                              </div>
                            )}
                            <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {proj.name}
                                  </span>
                                  {proj.starred && (
                                    <Star className="w-3 h-3 text-orange-500 fill-orange-500 shrink-0" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                  {lastMsg ? lastMsg.content : proj.description}
                                </p>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums pt-1">
                                <span>
                                  {proj.messages.length} chats · {Object.keys(proj.files).length} files
                                </span>
                                <span className="font-semibold text-[#0B57D0] dark:text-[#2589FF]">
                                  Continue →
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    : mergedTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          onClick={() => onUseTemplate(tpl)}
                          className="group text-left rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:border-orange-500/60 overflow-hidden transition-colors flex flex-col"
                        >
                          <div className="aspect-video w-full bg-gradient-to-br from-slate-200 to-slate-100 dark:from-[#0D1322] dark:to-[#13295E] overflow-hidden border-b border-slate-200 dark:border-white/10">
                            {tpl.previewImage ? (
                              <img
                                src={tpl.previewImage}
                                alt={`${tpl.name} template preview`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-slate-500">
                                {tpl.name}
                              </div>
                            )}
                          </div>
                          <div className="p-3 space-y-1">
                            <div className="text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                              {tpl.category}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {tpl.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {tpl.tagline}
                            </div>
                          </div>
                        </button>
                      ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <ImageLightboxModal
        open={lightboxIndex !== null}
        images={visualLightboxItems}
        initialIndex={lightboxIndex ?? 0}
        onClose={() => setLightboxIndex(null)}
        onSaveAnnotatedImage={(dataUrl, filename) => attachDataUrl(dataUrl, filename, 'screenshot')}
        onRemovePending={removeAttachment}
      />
    </div>
  );
};
