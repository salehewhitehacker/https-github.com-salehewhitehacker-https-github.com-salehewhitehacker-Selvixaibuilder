import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Bell,
  Cpu,
  Gift,
  Heart,
  Layers,
  Palette,
  Star,
} from 'lucide-react';
import { getStackCatalogEntry } from '../../shared/runtime/stackCatalog.ts';
import { resolveCatalogTemplates } from '../../shared/templates/templateResolver.ts';
import { resolveProjectPreviewImage } from '../../shared/templates/projectPreviewResolver.ts';
import type {
  AppRoute,
  DatabaseTargetId,
  PlatformTemplateSummary,
  Project,
  ProjectStackId,
  PromptAttachment,
  TemplateDefinition,
} from '../../shared/types/models.ts';
import {
  AttachmentPlusButton,
  AttachmentPreviewStrip,
} from '../components/AttachmentControls.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { StackLogoBadge } from '../components/StackLogoBadge.tsx';
import { StackSelectorModal } from '../components/StackSelectorModal.tsx';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '../components/ImageLightboxModal.tsx';
import { DashboardBackdrop } from '../components/DashboardBackdrop.tsx';
import type { ProjectListFilter } from '../components/Sidebar.tsx';
import { useAttachments } from '../hooks/useAttachments.ts';
import { useStackStudioLogos } from '../hooks/useStackStudioLogos.ts';
import type { DashboardBackgroundId } from '../hooks/useTheme.ts';
import { useSeasonalTheme } from '../hooks/useSeasonalTheme.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import { ChristmasSnowCanvas } from '../components/christmas/ChristmasSnowCanvas.tsx';
import {
  ChristmasBrandHat,
  ChristmasCornerRibbon,
  ChristmasFairyLightsBar,
  ChristmasGiftCluster,
  ChristmasGoldenSparkle,
  ChristmasOrangeUnderline,
  ChristmasSantaIllustration,
  ChristmasSnowDriftEdge,
  ChristmasSnowflakeAccent,
  ChristmasTopGarland,
  ChristmasTreeIllustration,
} from '../components/christmas/ChristmasDecorations.tsx';

interface DashboardPageProps {
  userId: string;
  userName: string;
  projects: Project[];
  templatesCatalog?: PlatformTemplateSummary[] | null;
  templatesAvailable?: boolean;
  dashboardBackground?: DashboardBackgroundId;
  onOpenAppearance?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  onStartFromPrompt: (
    prompt: string,
    mode: 'build' | 'plan',
    attachments?: PromptAttachment[],
    targetStack?: ProjectStackId,
    targetDatabase?: DatabaseTargetId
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
  templatesAvailable = false,
  dashboardBackground = 'prism',
  onOpenAppearance,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  onStartFromPrompt,
  onOpenProject,
  onUseTemplate,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const { isChristmas } = useSeasonalTheme();
  const { getStackLogo } = useStackStudioLogos();
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'build' | 'plan'>('build');
  const [dockTab, setDockTab] = useState<'projects' | 'templates'>('projects');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [isFocused, setIsFocused] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [selectedStack, setSelectedStack] = useState<ProjectStackId>('auto');
  const [selectedDatabase, setSelectedDatabase] = useState<DatabaseTargetId>('auto');
  const [stackModalOpen, setStackModalOpen] = useState(false);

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
    const currentPhrase = t(TYPING_PLACEHOLDERS[phraseIdx] ?? TYPING_PLACEHOLDERS[0]);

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
  }, [prompt, isFocused, phraseIdx, charIdx, deleting, t]);

  const firstName = userName.split(' ')[0] || 'Builder';
  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 3);

  const mergedTemplates = useMemo(
    () => (templatesAvailable ? resolveCatalogTemplates(templatesCatalog) : []),
    [templatesAvailable, templatesCatalog]
  );
  const canShowTemplates = templatesAvailable && mergedTemplates.length > 0;

  useEffect(() => {
    if (!canShowTemplates && dockTab === 'templates') {
      setDockTab('projects');
    }
  }, [canShowTemplates, dockTab]);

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
      attachments.length > 0 ? attachments : undefined,
      selectedStack,
      selectedDatabase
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
    <div
      className={`flex-1 h-full overflow-hidden flex flex-col ${
        isChristmas
          ? 'p-0 lg:p-3 bg-[#EAF4FF] dark:bg-[#05070D]'
          : 'p-2 sm:p-3 bg-slate-100 dark:bg-[#05070D]'
      }`}
    >
      {/* Glowing Outer Frame (edge-to-edge on mobile in Christmas Edition, framed on desktop) */}
      <div
        className={`flex-1 flex flex-col overflow-hidden ${
          isChristmas
            ? 'rounded-none lg:rounded-2xl p-0 lg:p-[1.5px] lg:bg-gradient-to-br lg:from-[#258BFF]/80 lg:via-[#93C5FD]/60 lg:to-[#F28C28]/80 lg:shadow-[0_18px_48px_rgba(20,85,217,0.16)]'
            : 'rounded-2xl p-[1.5px] bg-gradient-to-br from-[#2589FF]/85 via-blue-200/70 dark:via-[#1E3A8A]/40 to-[#F97316]/85 shadow-xl dark:shadow-2xl'
        }`}
      >
        <div
          className={`relative flex-1 overflow-y-auto overflow-x-hidden flex flex-col ${
            isChristmas
              ? 'rounded-none lg:rounded-[15px] bg-gradient-to-b from-[#EAF4FF] via-[#F4F9FF] to-white dark:from-[#071126] dark:via-[#071126] dark:to-[#071B49]'
              : 'rounded-[15px] bg-gradient-to-b from-white via-slate-50/90 to-white dark:from-[#030712] dark:via-[#030712] dark:to-[#030712]'
          }`}
        >
          {/* Selected Dashboard Background (only in default theme) */}
          {!isChristmas && <DashboardBackdrop variant={dashboardBackground} />}

          {/* Full-frame 60fps falling snow, twinkling stars & ice crystals (Christmas 2026 only) */}
          {isChristmas && (
            <ChristmasSnowCanvas
              intensity="full"
              className="pointer-events-none absolute inset-0 w-full h-full z-[4]"
            />
          )}

          {isChristmas ? (
            /* CHRISTMAS SPECIAL EDITION 2026 — BRIGHT LUMINOUS WINTER SKY HERO (STRICT REFERENCE MATCH) */
            <div
              className="relative z-[1] w-full overflow-hidden"
              style={{
                background:
                  'radial-gradient(62% 72% at 50% 48%, #FFFFFF 0%, #E7F3FF 36%, #99C9FF 68%, #2E80ED 100%)',
              }}
            >
              {/* Subtle top-corner deeper winter sky accents behind garlands */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(45% 58% at 0% 0%, rgba(20, 85, 217, 0.72) 0%, transparent 72%), radial-gradient(45% 58% at 100% 0%, rgba(20, 85, 217, 0.72) 0%, transparent 72%)',
                }}
              />

              {/* Desktop-only utility controls (mobile uses clean white navbar in App.tsx) */}
              <div className="hidden lg:flex relative z-20 px-6 pt-3 items-center justify-end gap-2">
                {onOpenNotifications && (
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/60 bg-white/75 backdrop-blur-md text-[#071B49] hover:bg-white transition-colors shadow-xs cursor-pointer"
                    title="Notifications"
                    aria-label="Open notifications"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotificationsCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm ring-2 ring-white">
                        {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                )}
                {onOpenAppearance && (
                  <button
                    type="button"
                    onClick={onOpenAppearance}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/60 bg-white/75 backdrop-blur-md text-[#071B49] hover:bg-white transition-colors text-xs font-semibold whitespace-nowrap shadow-xs cursor-pointer"
                    title="Customize theme & dashboard background"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Appearance</span>
                  </button>
                )}
              </div>

              {/* Upper-Left & Upper-Right Pine Garlands with Warm Golden Lights & Blue/Gold Baubles */}
              <ChristmasTopGarland
                side="left"
                className="absolute -top-1 -left-3 w-[44vw] max-w-[300px] min-w-[155px] z-[2]"
              />
              <ChristmasTopGarland
                side="right"
                className="absolute -top-1 -right-3 w-[44vw] max-w-[300px] min-w-[155px] z-[2]"
              />

              {/* Crisp decorative snowflakes flanking the center logo & left tree */}
              <ChristmasSnowflakeAccent
                size={26}
                className="hidden sm:block absolute top-14 left-[28%] text-white/90 drop-shadow-[0_1px_4px_rgba(20,85,217,0.35)] z-[2]"
              />
              <ChristmasSnowflakeAccent
                size={22}
                className="absolute top-12 left-[31%] sm:left-[34%] text-white/90 drop-shadow-[0_1px_4px_rgba(20,85,217,0.35)] z-[2]"
              />
              <ChristmasSnowflakeAccent
                size={28}
                className="absolute top-14 right-[23%] sm:right-[31%] text-white/95 drop-shadow-[0_1px_4px_rgba(20,85,217,0.35)] z-[2]"
              />
              <ChristmasSnowflakeAccent
                size={22}
                className="absolute top-[52%] left-[13%] sm:left-[18%] text-white/90 drop-shadow-[0_1px_4px_rgba(20,85,217,0.3)] z-[2]"
              />

              {/* Left Dual Snow-Covered Decorated Trees (anchored on the snow horizon) */}
              <ChristmasTreeIllustration className="absolute bottom-2 sm:bottom-5 -left-2 sm:left-3 lg:left-10 xl:left-16 w-[112px] sm:w-[155px] lg:w-[185px] drop-shadow-[0_8px_16px_rgba(7,27,73,0.22)] z-[2]" />

              {/* Right Cheerful Santa Claus Giving Thumbs-Up & Holding Blue Gift */}
              <ChristmasSantaIllustration className="absolute bottom-0 sm:bottom-4 -right-4 sm:right-2 lg:right-8 xl:right-14 w-[132px] sm:w-[172px] lg:w-[205px] drop-shadow-[0_10px_20px_rgba(7,27,73,0.26)] z-[2]" />

              {/* Center Hero Stack (matching exact vertical rhythm of reference screenshot) */}
              <div className="relative z-10 max-w-2xl mx-auto px-4 sm:px-8 pt-6 lg:pt-0 pb-10 sm:pb-12 flex flex-col items-center text-center">
                {/* Large Central Selvix Emblem with Plush Santa Hat */}
                <div className="relative inline-flex items-center justify-center mb-1.5">
                  <BrandLogo
                    size={86}
                    className="sm:hidden drop-shadow-[0_10px_22px_rgba(20,85,217,0.28)]"
                  />
                  <BrandLogo
                    size={96}
                    className="hidden sm:block drop-shadow-[0_12px_26px_rgba(20,85,217,0.28)]"
                  />
                  <ChristmasBrandHat
                    size={54}
                    className="absolute -top-4 -right-5 rotate-[14deg] drop-shadow-[0_4px_8px_rgba(7,27,73,0.22)]"
                  />
                </div>

                {/* SELVIX AI BUILDER Heading */}
                <div className="font-display text-[15px] sm:text-lg font-extrabold tracking-[0.04em] text-[#071B49] mb-1.5">
                  SELVIX AI BUILDER
                </div>

                {/* Red Pill Badge Flanked by Golden Sparkles */}
                <div className="flex items-center justify-center gap-2 sm:gap-3 mb-2">
                  <ChristmasGoldenSparkle size={22} className="xmas-bulb-a shrink-0" />
                  <button
                    type="button"
                    onClick={() => onNavigate(canShowTemplates ? 'templates' : 'projects', 'all')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#DC2626] text-white text-[11px] sm:text-xs font-bold tracking-wide shadow-[0_6px_16px_rgba(220,38,38,0.34)] hover:brightness-110 transition-all cursor-pointer"
                  >
                    <Gift className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Special Christmas Update</span>
                  </button>
                  <ChristmasGoldenSparkle size={22} className="xmas-bulb-b shrink-0" />
                </div>

                {/* Merry Christmas! Main Headline */}
                <h1
                  className="font-display font-extrabold tracking-tight leading-[1.05]"
                  style={{ fontSize: 'clamp(2.15rem, 6.2vw, 3.65rem)', textWrap: 'balance' }}
                >
                  <span className="text-[#071B49]">Merry </span>
                  <span className="bg-gradient-to-b from-[#FF8C1A] to-[#F26419] bg-clip-text text-transparent">
                    Christmas!
                  </span>
                </h1>

                {/* Subtitle with small blue heart */}
                <p className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 text-[12px] sm:text-[15px] font-bold italic text-[#0B2152] max-w-md">
                  <span>Build. Create. Innovate this Christmas Season.</span>
                  <Heart
                    className="w-3.5 h-3.5 text-[#1455D9] fill-[#258BFF] shrink-0"
                    aria-hidden="true"
                  />
                </p>
              </div>

              {/* Smooth Arched Snow-Covered Horizon */}
              <ChristmasSnowDriftEdge className="relative z-[3] h-9 sm:h-12 -mb-px" />
            </div>
          ) : (
            /* DEFAULT Top bar inside frame */
            <div className="relative z-10 px-5 sm:px-6 pt-4 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <BrandLogo size={20} className="shrink-0" />
                <span className="font-semibold tracking-wide text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  SELVIX AI BUILDER
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <span className="hidden sm:inline">Describe It. Build It. Launch It.</span>
                {onOpenNotifications && (
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="hidden lg:inline-flex relative items-center justify-center w-8 h-8 rounded-lg border border-slate-200/90 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/30 transition-colors cursor-pointer"
                    title="Notifications"
                    aria-label="Open notifications"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotificationsCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm ring-2 ring-white dark:ring-[#030712]">
                        {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                )}
                {onOpenAppearance && (
                  <button
                    type="button"
                    onClick={onOpenAppearance}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/30 transition-colors font-medium whitespace-nowrap cursor-pointer"
                    title="Customize theme & dashboard background"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Appearance</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Center AI Builder Prompt Section */}
          <div
            className={`relative z-10 flex flex-col items-center justify-start ${
              isChristmas ? 'px-3 sm:px-8 pt-1 pb-3 sm:pb-4' : 'px-4 sm:px-8 py-5'
            }`}
          >
            {/* Subtle corner snowflake accents on frosted snow bank */}
            {isChristmas && (
              <>
                <ChristmasSnowflakeAccent
                  size={22}
                  className="pointer-events-none absolute top-3 left-2 sm:left-8 text-[#93C5FD]/80 dark:text-blue-400/40"
                />
                <ChristmasSnowflakeAccent
                  size={18}
                  className="pointer-events-none absolute top-14 left-5 sm:left-16 text-[#BFDBFE]/80 dark:text-blue-400/30"
                />
                <ChristmasSnowflakeAccent
                  size={20}
                  className="pointer-events-none absolute top-6 right-4 sm:right-12 text-[#BFDBFE]/75 dark:text-blue-400/30"
                />
              </>
            )}

            <div className={`w-full ${isChristmas ? 'max-w-[700px]' : 'max-w-[680px]'} flex flex-col items-center text-center ${isChristmas ? 'space-y-3' : 'space-y-4'}`}>
              {!isChristmas && (
                <>
                  {/* Centered Large Selvix Emblem */}
                  <BrandLogo size={88} className="drop-shadow-[0_10px_28px_rgba(37,99,235,0.22)]" />

                  {/* Announcement Capsule */}
                  <button
                    type="button"
                    onClick={() => onNavigate(canShowTemplates ? 'templates' : 'projects', 'all')}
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
                </>
              )}

              {/* Main Prompt Headline */}
              <h2
                className={`font-display font-extrabold tracking-tight leading-[1.1] ${
                  isChristmas
                    ? 'text-[#071B49] dark:text-white'
                    : 'font-bold text-[#0A1628] dark:text-white'
                }`}
                style={{ fontSize: 'clamp(1.65rem, 5.2vw, 2.55rem)', textWrap: 'balance' }}
              >
                <span>What should we build,</span>{' '}
                {isChristmas ? (
                  <span
                    data-no-translate="true"
                    className="relative inline-block text-[#258BFF] dark:text-[#60A5FA] pb-1.5"
                  >
                    {firstName}?
                    <ChristmasOrangeUnderline className="absolute -bottom-0.5 inset-x-0 h-3" />
                  </span>
                ) : (
                  <span data-no-translate="true" className="text-[#0B57D0] dark:text-[#2589FF]">
                    {firstName}?
                  </span>
                )}
              </h2>

              {/* Signature Glowing Prompt Composer with Live Typing Placeholder & Multimodal Attachments */}
              <form
                onSubmit={handleSubmit}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative w-full ${isChristmas ? 'pt-1 pb-3' : 'pt-1'}`}
              >
                {isChristmas && (
                  <>
                    <ChristmasCornerRibbon className="absolute -top-4 -right-2 sm:-top-5 sm:-right-4 w-13 sm:w-16 z-20 drop-shadow-[0_4px_10px_rgba(153,27,27,0.3)]" />
                    <ChristmasGiftCluster className="absolute -bottom-1.5 -left-1.5 sm:-bottom-3 sm:-left-4 w-[64px] sm:w-[88px] z-20 drop-shadow-[0_5px_12px_rgba(7,27,73,0.22)]" />
                  </>
                )}
                <div
                  className={`transition-all ${
                    isChristmas
                      ? 'rounded-[22px] p-[2px] xmas-gradient-border bg-gradient-to-r from-[#258BFF] via-[#60A5FA]/80 to-[#F28C28] shadow-[0_14px_34px_rgba(20,85,217,0.14)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.48)]'
                      : 'rounded-2xl p-[1.5px] bg-gradient-to-r from-[#2589FF]/85 via-slate-300/60 dark:via-slate-500/30 to-[#F97316]/85 shadow-[0_16px_44px_rgba(15,23,42,0.09)] dark:shadow-[0_18px_50px_rgba(0,0,0,0.45)]'
                  } ${isDraggingOver ? 'ring-2 ring-orange-500 scale-[1.01]' : ''}`}
                >
                  <div
                    className={`backdrop-blur-xl text-left space-y-3 ${
                      isChristmas
                        ? 'rounded-[20px] bg-white dark:bg-[#0B1736]/95 px-2.5 sm:px-4 pt-3.5 sm:pt-4 pb-2.5 sm:pb-3'
                        : 'rounded-[15px] bg-white/95 dark:bg-[#111521]/92 px-4 pt-4 pb-3'
                    }`}
                  >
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

                    <div className={isChristmas ? 'relative px-1.5 sm:px-0' : 'relative'}>
                      <textarea
                        value={prompt}
                        data-no-translate-attrs="true"
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={handleKeyDown}
                        rows={2}
                        placeholder={
                          isDraggingOver
                            ? t('Drop images, screenshots, PDF/DOCX/TXT, or code files here...')
                            : isFocused
                            ? t('Describe your app or write instructions for your attached designs & files...')
                            : ''
                        }
                        className="w-full resize-none bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed relative z-10"
                      />
                      {prompt.length === 0 && !isFocused && !isDraggingOver && (
                        <div
                          aria-hidden="true"
                          data-no-translate="true"
                          className="pointer-events-none absolute inset-0 text-sm sm:text-[15px] text-slate-400 dark:text-slate-400 leading-relaxed"
                        >
                          <span>{typedPlaceholder}</span>
                          <span className="inline-block w-[2px] h-4 bg-orange-500 align-middle ml-0.5 animate-pulse" />
                        </div>
                      )}
                    </div>

                    <div
                      className={`flex items-center justify-between gap-1.5 sm:gap-3 pt-1 ${
                        isChristmas ? 'pl-[52px] sm:pl-[68px]' : ''
                      }`}
                    >
                      {/* Left: + Attachment Menu & Target Stack Selector */}
                      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                        <AttachmentPlusButton
                          disabled={uploading}
                          onSelectFiles={(files, category) => processFiles(files, category)}
                          onOpenTemplates={canShowTemplates ? () => onNavigate('templates') : undefined}
                        />
                        <button
                          type="button"
                          onClick={() => setStackModalOpen(true)}
                          className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full font-medium border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] transition-colors whitespace-nowrap cursor-pointer ${
                            isChristmas ? 'px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs' : 'px-2.5 py-1 text-xs'
                          }`}
                          title="Open full-screen Stack & Database Studio"
                        >
                          {getStackLogo(selectedStack) ? (
                            <StackLogoBadge
                              stackId={selectedStack}
                              label={
                                selectedStack === 'auto'
                                  ? 'Auto-Detect'
                                  : getStackCatalogEntry(selectedStack).shortLabel
                              }
                              customLogoUrl={getStackLogo(selectedStack)}
                              size="xs"
                            />
                          ) : (
                            <Cpu className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                          )}
                          <span>
                            {selectedStack === 'auto'
                              ? 'Stack: Auto'
                              : getStackCatalogEntry(selectedStack).shortLabel}
                            {selectedDatabase !== 'auto' ? ` · ${selectedDatabase}` : ''}
                          </span>
                        </button>
                      </div>

                      {/* Right: Plan Toggle, Build Mode, Submit */}
                      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMode((m) => (m === 'plan' ? 'build' : 'plan'))}
                          className={`rounded-full font-semibold border transition-colors cursor-pointer ${
                            isChristmas ? 'px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs' : 'px-3.5 py-1.5 text-xs'
                          } ${
                            mode === 'plan'
                              ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                              : isChristmas
                              ? 'bg-[#EFF6FF] dark:bg-white/[0.08] text-[#071B49] dark:text-slate-200 border-[#BFDBFE] dark:border-white/10 hover:border-[#258BFF]'
                              : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                          }`}
                          title="Toggle architecture planning mode"
                        >
                          Plan
                        </button>

                        <button
                          type="button"
                          onClick={() => setMode('build')}
                          className={`rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                            isChristmas ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8'
                          } ${
                            mode === 'build'
                              ? 'bg-orange-500/15 border-orange-500/55 text-[#F26419] dark:text-orange-400'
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
                          className={`rounded-full text-white disabled:opacity-45 flex items-center justify-center transition-colors shrink-0 shadow-md cursor-pointer ${
                            isChristmas
                              ? 'w-7 h-7 sm:w-8 sm:h-8 bg-[#64748B] hover:bg-[#1455D9]'
                              : 'w-8 h-8 bg-[#0B1F4A] dark:bg-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white'
                          }`}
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

              {/* Quick Prompt Suggestions (compact, clean, non-crowding) */}
              <div className={`flex flex-wrap items-center justify-center gap-2 ${isChristmas ? 'pt-0.5' : 'pt-1'}`}>
                {PROMPT_EXAMPLES.map((example) => {
                  const localized = t(example);
                  return (
                    <button
                      key={example}
                      type="button"
                      data-no-translate="true"
                      onClick={() => setPrompt(localized)}
                      className={`text-[11px] px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                        isChristmas
                          ? 'border-[#BFDBFE] dark:border-[#258BFF]/35 bg-white/95 dark:bg-[#071B49]/75 hover:border-[#F28C28] text-[#071B49] dark:text-blue-50 shadow-2xs'
                          : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/[0.04] hover:border-orange-500/60 text-slate-600 dark:text-slate-300 shadow-2xs'
                      }`}
                    >
                      {localized}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Floating Dock with Template Thumbnails & Resumeable Projects */}
          <div className="relative z-10 px-4 sm:px-6 pt-0 pb-4">
            <div
              className={`rounded-2xl backdrop-blur-xl px-4 py-3 space-y-3 shadow-sm ${
                isChristmas
                  ? 'border border-[#258BFF]/25 dark:border-[#258BFF]/35 bg-white/95 dark:bg-[#071B49]/80'
                  : 'border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#060913]/90'
              }`}
            >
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
                  {canShowTemplates && (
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
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(dockTab === 'templates' && canShowTemplates ? 'templates' : 'projects', 'all')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 transition-colors whitespace-nowrap"
                >
                  <span>Browse all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {dockExpanded && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2.5 border-t border-slate-200 dark:border-white/10">
                  {dockTab === 'projects' || !canShowTemplates
                    ? recentProjects.length === 0
                      ? (
                        <div className="col-span-full py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          No projects created yet. Describe your app idea above and Selvix AI will build it into your project history.
                        </div>
                      )
                      : recentProjects.map((proj) => {
                        const lastUserMsg = [...proj.messages].reverse().find((m) => m.role === 'user');
                        const lastMsg = proj.messages[proj.messages.length - 1];
                        const previewCopy =
                          proj.lastPrompt || lastUserMsg?.content || lastMsg?.content || proj.description;
                        const previewImg = resolveProjectPreviewImage(proj, templatesCatalog);
                        return (
                          <button
                            key={proj.id}
                            onClick={() => onOpenProject(proj.id)}
                            className="group text-left rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:border-orange-500/60 overflow-hidden transition-colors flex flex-col"
                          >
                            {previewImg && (
                              <div className="aspect-video w-full bg-slate-200 dark:bg-slate-900 overflow-hidden border-b border-slate-200 dark:border-white/10">
                                <img
                                  src={previewImg}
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
                                  {previewCopy}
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
                    : mergedTemplates.length === 0 ? (
                        <div className="col-span-full py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          No templates published right now. Ask Selvix AI above to build any custom app from scratch.
                        </div>
                      ) : (
                        mergedTemplates.map((tpl) => (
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
                        ))
                      )}
                </div>
              )}
            </div>
          </div>

          {/* Subtle Christmas Footer Strip inside Dashboard */}
          {isChristmas && (
            <div className="relative z-10 mt-auto border-t border-[#258BFF]/20 dark:border-[#258BFF]/25 bg-gradient-to-r from-[#071B49] via-[#1455D9] to-[#071B49] text-white px-4 sm:px-6 pt-1 pb-3">
              <ChristmasFairyLightsBar className="mb-1.5 opacity-90" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold tracking-wide text-white">SELVIX AI BUILDER</span>
                <span className="text-blue-100/90">
                  Innovating Today, Building Tomorrow.
                </span>
              </div>
            </div>
          )}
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
      <StackSelectorModal
        open={stackModalOpen}
        selectedStack={selectedStack}
        selectedDatabase={selectedDatabase}
        onSelectStack={setSelectedStack}
        onSelectDatabase={setSelectedDatabase}
        onClose={() => setStackModalOpen(false)}
      />
    </div>
  );
};
