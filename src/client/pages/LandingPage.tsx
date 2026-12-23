import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Code2,
  Cpu,
  Gift,
  Heart,
  Layers,
  Lock,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { DEFAULT_LANDING_MARQUEE } from '../../shared/config/landingMarqueeDefaults.ts';
import { DEFAULT_LANDING_STACK } from '../../shared/config/landingStackDefaults.ts';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import { resolveCatalogTemplates } from '../../shared/templates/templateResolver.ts';
import type {
  CustomerStoryDTO,
  DomainConfigDTO,
  LandingMarqueeConfigDTO,
  LandingStackAccentTheme,
  LandingStackConfigDTO,
  PlanConfigDTO,
  PlatformTemplateSummary,
  ResourceSlug,
  SolutionPageDTO,
  TemplateDefinition,
} from '../../shared/types/models.ts';
import { RESOURCE_MENU_ITEMS } from '../components/PublicPageHeader.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { BrandMarkSvg } from '../components/BrandMarkSvg.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import { useSeasonalTheme } from '../hooks/useSeasonalTheme.tsx';
import { ChristmasSnowCanvas } from '../components/christmas/ChristmasSnowCanvas.tsx';
import {
  ChristmasBrandHat,
  ChristmasCornerRibbon,
  ChristmasFairyLightsBar,
  ChristmasGiftCluster,
  ChristmasGoldenSparkle,
  ChristmasSantaIllustration,
  ChristmasSnowDriftEdge,
  ChristmasSnowflakeAccent,
  ChristmasTopGarland,
  ChristmasTreeIllustration,
} from '../components/christmas/ChristmasDecorations.tsx';

interface LandingPageProps {
  domainConfig: DomainConfigDTO;
  templatesCatalog?: PlatformTemplateSummary[] | null;
  plansCatalog?: PlanConfigDTO[];
  customerStories?: CustomerStoryDTO[];
  solutionsPages?: SolutionPageDTO[];
  landingMarquee?: LandingMarqueeConfigDTO;
  landingStack?: LandingStackConfigDTO;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onStartWithTemplate: (template: TemplateDefinition) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  onOpenSolution: (slug: string) => void;
  onOpenCapabilities: () => void;
  onOpenCommunity: () => void;
  onOpenResource: (slug: ResourceSlug) => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide: () => void;
}

const HERO_TYPING_PROMPTS = [
  'A landing page for my logistics startup...',
  'An online store with M-Pesa and USD checkout...',
  'A clinic management portal with appointments...',
  'A fintech dashboard tracking multi-currency payouts...',
];

const QUICK_STARTER_PROMPTS = [
  'Build an online store with product catalog, cart, and M-Pesa checkout',
  'Create a SaaS analytics dashboard with revenue charts and team roles',
  'Build a modern school portal with student fees and attendance tracking',
  'Design an agency portfolio site with case studies and booking form',
];

const STACK_ACCENT_PALETTE: Record<
  LandingStackAccentTheme,
  { waveFrom: string; waveTo: string; glow: string; borderHover: string }
> = {
  sky: {
    waveFrom: '#38BDF8',
    waveTo: '#818CF8',
    glow: 'rgba(56, 189, 248, 0.22)',
    borderHover: 'hover:border-sky-300/90 dark:hover:border-sky-500/40',
  },
  violet: {
    waveFrom: '#C084FC',
    waveTo: '#818CF8',
    glow: 'rgba(168, 85, 247, 0.20)',
    borderHover: 'hover:border-violet-300/90 dark:hover:border-violet-500/40',
  },
  indigo: {
    waveFrom: '#A855F7',
    waveTo: '#EC4899',
    glow: 'rgba(129, 140, 248, 0.20)',
    borderHover: 'hover:border-indigo-300/90 dark:hover:border-indigo-500/40',
  },
  mint: {
    waveFrom: '#2DD4BF',
    waveTo: '#38BDF8',
    glow: 'rgba(45, 212, 191, 0.22)',
    borderHover: 'hover:border-teal-300/90 dark:hover:border-teal-500/40',
  },
  lavender: {
    waveFrom: '#A5B4FC',
    waveTo: '#C084FC',
    glow: 'rgba(165, 180, 252, 0.24)',
    borderHover: 'hover:border-indigo-300/90 dark:hover:border-indigo-500/40',
  },
  azure: {
    waveFrom: '#38BDF8',
    waveTo: '#60A5FA',
    glow: 'rgba(59, 130, 246, 0.22)',
    borderHover: 'hover:border-blue-300/90 dark:hover:border-blue-500/40',
  },
  rose: {
    waveFrom: '#F472B6',
    waveTo: '#FB7185',
    glow: 'rgba(244, 114, 182, 0.22)',
    borderHover: 'hover:border-pink-300/90 dark:hover:border-pink-500/40',
  },
  cyan: {
    waveFrom: '#38BDF8',
    waveTo: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.22)',
    borderHover: 'hover:border-cyan-300/90 dark:hover:border-cyan-500/40',
  },
  cobalt: {
    waveFrom: '#818CF8',
    waveTo: '#6366F1',
    glow: 'rgba(99, 102, 241, 0.22)',
    borderHover: 'hover:border-blue-300/90 dark:hover:border-blue-500/40',
  },
};

const TRUSTED_SWIPE_COMPANIES: Array<{
  id: string;
  name: string;
  glyph: string;
}> = [
  { id: 'google', name: 'Google', glyph: 'google' },
  { id: 'airbnb', name: 'airbnb', glyph: 'airbnb' },
  { id: 'coinbase', name: 'coinbase', glyph: 'coinbase' },
  { id: 'notion', name: 'Notion', glyph: 'notion' },
  { id: 'paypal', name: 'PayPal', glyph: 'paypal' },
  { id: 'shopify', name: 'shopify', glyph: 'shopify' },
  { id: 'stripe', name: 'stripe', glyph: 'stripe' },
  { id: 'zoom', name: 'zoom', glyph: 'zoom' },
  { id: 'github', name: 'GitHub', glyph: 'github' },
  { id: 'slack', name: 'Slack', glyph: 'slack' },
  { id: 'figma', name: 'Figma', glyph: 'figma' },
  { id: 'supabase', name: 'Supabase', glyph: 'supabase' },
  { id: 'mpesa', name: 'M-Pesa', glyph: 'azampay' },
];

const ORBITAL_ACTIVITY_CARDS = [
  {
    id: 'amina',
    actor: 'Amina Hassan',
    initials: 'AH',
    avatarUrl: 'https://i.ibb.co/99C0YmV8/6bff7ab751622668e3ef078064de7cfe.jpg',
    avatarGradient: 'linear-gradient(135deg, #2589FF 0%, #0B57D0 100%)',
    verb: 'launched',
    target: 'M-Pesa & Stripe Storefront',
    meta: '2 min ago · Dar es Salaam',
  },
  {
    id: 'daniel',
    actor: 'Daniel Otieno',
    initials: 'DO',
    avatarUrl: 'https://i.ibb.co/1YPgnX0k/792bfba0a65742e4c699a670f2effd6b.jpg',
    avatarGradient: 'linear-gradient(135deg, #EC4899 0%, #F97316 100%)',
    verb: 'connected',
    target: 'PostgreSQL RLS & API Routes',
    meta: '5 min ago · Nairobi',
  },
  {
    id: 'grace',
    actor: 'Grace Kimaro',
    initials: 'GK',
    avatarUrl: 'https://i.ibb.co/JwYT9N2N/0c2386509cdda60bf4d048cc2ddd2c5b.jpg',
    avatarGradient: 'linear-gradient(135deg, #0B1F4A 0%, #2589FF 100%)',
    verb: 'deployed',
    target: 'Live Preview on Custom Domain',
    meta: '8 min ago · Auto-Debugger',
  },
  {
    id: 'selvix',
    actor: 'Selvix AI Builder',
    initials: 'SB',
    avatarUrl: 'https://i.ibb.co/mWrQbyB/IMG-20261205-WA0183.jpg',
    avatarGradient: 'linear-gradient(135deg, #F97316 0%, #EC4899 100%)',
    verb: 'verified',
    target: 'Universal Web ZIP Export',
    meta: '12 min ago · Production Ready',
  },
];

const OrbitalAvatar: React.FC<{
  actor: string;
  initials: string;
  avatarUrl: string;
  avatarGradient: string;
}> = ({ actor, initials, avatarUrl, avatarGradient }) => {
  const [imgError, setImgError] = useState(false);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={actor}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200/80 dark:border-white/20 shadow-xs"
      />
    );
  }

  return (
    <div
      data-no-translate="true"
      className="w-10 h-10 rounded-full text-white font-display font-bold text-xs flex items-center justify-center shrink-0 shadow-xs"
      style={{ background: avatarGradient }}
    >
      {initials}
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  domainConfig,
  templatesCatalog,
  plansCatalog,
  customerStories,
  solutionsPages,
  landingMarquee,
  landingStack,
  onOpenAuth,
  onStartWithPrompt,
  onStartWithTemplate,
  onOpenLegal,
  onOpenSolution,
  onOpenCapabilities,
  onOpenCommunity,
  onOpenResource,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
}) => {
  const { t } = useLanguage();
  const { isChristmas } = useSeasonalTheme();
  const [heroPrompt, setHeroPrompt] = useState('');
  const [heroMode, setHeroMode] = useState<'build' | 'plan'>('build');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [starterMenuOpen, setStarterMenuOpen] = useState(false);
  const [bottomPrompt, setBottomPrompt] = useState('');
  const [heroFocused, setHeroFocused] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopSolutionsOpen, setDesktopSolutionsOpen] = useState(false);
  const [desktopResourcesOpen, setDesktopResourcesOpen] = useState(false);
  const [expandedMenuGroup, setExpandedMenuGroup] = useState<'solutions' | 'resources' | null>(null);
  const [miniCardDark, setMiniCardDark] = useState(true);
  const [expandedStoryId, setExpandedStoryId] = useState<string | null>(null);
  const [featuredStoryOpen, setFeaturedStoryOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [activeStackIdx, setActiveStackIdx] = useState(0);
  const [stackPaused, setStackPaused] = useState(false);

  const activeSolutionItems = useMemo(() => {
    const active = (solutionsPages ?? []).filter((p) => p.isActive);
    return active.length > 0 ? active : DEFAULT_SOLUTIONS_PAGES;
  }, [solutionsPages]);

  const marqueeHeading =
    landingMarquee?.heading?.trim() || DEFAULT_LANDING_MARQUEE.heading;

  const marqueeLoopBrands = useMemo(() => {
    const raw = (landingMarquee?.brands ?? []).filter((b) => b.isActive !== false);
    const active =
      raw.length > 0
        ? raw
        : TRUSTED_SWIPE_COMPANIES.map((b, idx) => ({
            ...b,
            logoUrl: '',
            isActive: true,
            sortOrder: idx,
          }));
    const halfTrack: typeof active = [];
    while (halfTrack.length < Math.max(active.length, 10)) {
      halfTrack.push(...active);
    }
    return [...halfTrack, ...halfTrack];
  }, [landingMarquee]);

  // Animated placeholder
  const [typedPlaceholder, setTypedPlaceholder] = useState('');
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const solutionsRef = useRef<HTMLElement>(null);
  const capabilitiesRef = useRef<HTMLElement>(null);
  const pricingRef = useRef<HTMLElement>(null);
  const securityRef = useRef<HTMLElement>(null);
  const storiesRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (stackPaused) return;
    const timer = window.setInterval(() => {
      setActiveStackIdx((prev) => (prev + 1) % ORBITAL_ACTIVITY_CARDS.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [stackPaused]);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (heroPrompt.length > 0 || heroFocused) return;
    const rawPhrase = HERO_TYPING_PROMPTS[phraseIdx] ?? HERO_TYPING_PROMPTS[0];
    const phrase = t(rawPhrase);
    const delay = deleting ? 22 : charIdx === phrase.length ? 1600 : 38;

    const timer = window.setTimeout(() => {
      if (!deleting) {
        if (charIdx < phrase.length) {
          setTypedPlaceholder(phrase.slice(0, charIdx + 1));
          setCharIdx(charIdx + 1);
        } else {
          setDeleting(true);
        }
      } else {
        if (charIdx > 0) {
          setTypedPlaceholder(phrase.slice(0, charIdx - 1));
          setCharIdx(charIdx - 1);
        } else {
          setDeleting(false);
          setPhraseIdx((prev) => (prev + 1) % HERO_TYPING_PROMPTS.length);
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [heroPrompt, heroFocused, phraseIdx, charIdx, deleting, t]);

  const templates = useMemo(() => resolveCatalogTemplates(templatesCatalog), [templatesCatalog]);

  const displayPlans: PlanConfigDTO[] = useMemo(() => {
    if (plansCatalog && plansCatalog.length > 0) {
      return plansCatalog.slice(0, 4);
    }
    return [
      {
        id: 'Free',
        name: 'Free',
        subtitle: 'Explore AI building & preview live sites',
        monthlyPriceUsd: 0,
        defaultMonthlyCredits: 30,
        tiers: [{ credits: 30, monthlyUsd: 0 }],
        highlighted: false,
        features: [
          `Public projects & *.${domainConfig.publishDomain} preview`,
          'Editable starter templates & Monaco editor',
          'Full Vite + React ZIP export',
        ],
      },
      {
        id: 'Pay-As-You-Go',
        name: 'Pay-As-You-Go',
        subtitle: 'Start fast with M-Pesa, Mixx by Yas, or Airtel Money',
        monthlyPriceUsd: 1,
        defaultMonthlyCredits: 25,
        tiers: [{ credits: 25, monthlyUsd: 1 }],
        highlighted: false,
        features: [
          'Instant +25 AI credits from TZS 2,000',
          'M-Pesa, Mixx by Yas, Airtel Money & HaloPesa',
          'Free Auto-Fix & One-Click Undo rollback',
        ],
      },
      {
        id: 'Pro',
        name: 'Pro',
        subtitle: 'For builders shipping production web apps',
        monthlyPriceUsd: 25,
        defaultMonthlyCredits: 100,
        tiers: [{ credits: 100, monthlyUsd: 25 }],
        highlighted: true,
        features: [
          `Custom *.${domainConfig.publishDomain} subdomains`,
          'Removes Selvix badge on published apps',
          'Unused monthly credits roll over',
        ],
      },
      {
        id: 'Business',
        name: 'Business',
        subtitle: 'For teams, agencies, and custom workspaces',
        monthlyPriceUsd: 50,
        defaultMonthlyCredits: 200,
        tiers: [{ credits: 200, monthlyUsd: 50 }],
        highlighted: false,
        features: [
          'Unlimited team seats & granular RBAC',
          'Shared brand templates & audit logs',
          'Enterprise SSO & custom domains ready',
        ],
      },
    ];
  }, [plansCatalog, domainConfig.publishDomain]);

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    setMenuOpen(false);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHeroSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = heroPrompt.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(cleaned, heroMode);
  };

  const handleBottomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bottomPrompt.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(cleaned, 'build');
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#05070D] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-slate-200/70 dark:border-white/10 bg-[#FAF9F6]/85 dark:bg-[#05070D]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={28} className="shrink-0" />
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
              Selvix AI Builder
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-slate-600 dark:text-slate-300">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDesktopResourcesOpen(false);
                  setDesktopSolutionsOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-expanded={desktopSolutionsOpen}
              >
                <span>Solutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    desktopSolutionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {desktopSolutionsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDesktopSolutionsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-2xl p-2 space-y-1">
                    {activeSolutionItems.map((sol) => (
                      <button
                        key={sol.slug}
                        type="button"
                        onClick={() => {
                          setDesktopSolutionsOpen(false);
                          onOpenSolution(sol.slug);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                          <span>{sol.menuLabel}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        {sol.menuDescription && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                            {sol.menuDescription}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenCapabilities}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Capabilities
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDesktopSolutionsOpen(false);
                  setDesktopResourcesOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-expanded={desktopResourcesOpen}
              >
                <span>Resources</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    desktopResourcesOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {desktopResourcesOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDesktopResourcesOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-2xl p-2 space-y-1">
                    {RESOURCE_MENU_ITEMS.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setDesktopResourcesOpen(false);
                          onOpenResource(item.slug);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                          <span>{item.title}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopResourcesOpen(false);
                        onOpenFounderGuide();
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer border-t border-slate-100 dark:border-white/10 mt-1"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                        <span>Founder Security Guide</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        6-chapter production readiness &amp; due diligence manual
                      </p>
                    </button>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenCommunity}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Community
            </button>
            <button
              type="button"
              onClick={onOpenPricing}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={onOpenSecurity}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Security
            </button>
          </nav>

          {/* Zone 3: Primary Action + 3-Line Menu Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="navbar" />

            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log in
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-9 px-4 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get started
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                setExpandedMenuGroup(null);
                setMenuOpen(true);
              }}
              className="w-9 h-9 rounded-full border border-slate-300/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-slate-800 dark:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
              aria-label="Open menu"
              aria-expanded={menuOpen}
            >
              <Menu className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Full-Screen / Drawer Navigation Menu Overlay with Smooth Open & Staggered Items */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="selvix-landing-menu"
            initial={{ opacity: 0, y: -18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 bg-[#FAF9F6] dark:bg-[#05070D] flex flex-col justify-between origin-top"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            {/* Top Bar Inside Menu */}
            <div className="h-16 px-4 sm:px-8 border-b border-slate-200/80 dark:border-white/10 shrink-0">
              <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 shrink-0">
                  <BrandLogo size={28} className="shrink-0" />
                  <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
                    Selvix AI Builder
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAuth('signup');
                    }}
                    className="h-9 px-4 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Get started
                  </button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    initial={{ rotate: -45, opacity: 0 }}
                    animate={{ rotate: 0, opacity: 1 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => setMenuOpen(false)}
                    className="w-9 h-9 rounded-full border border-slate-300/90 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-800 dark:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Menu Items List */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 max-w-3xl w-full mx-auto divide-y divide-slate-200/80 dark:divide-white/10">
              {/* Solutions Expandable */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="py-3.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMenuGroup((prev) => (prev === 'solutions' ? null : 'solutions'))
                  }
                  className="w-full flex items-center justify-between py-1 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>Solutions</span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                      expandedMenuGroup === 'solutions' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {expandedMenuGroup === 'solutions' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 pl-3 space-y-2 border-l border-slate-200 dark:border-white/10">
                        {activeSolutionItems.map((item) => (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenSolution(item.slug);
                            }}
                            className="block w-full text-left py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                          >
                            {item.menuLabel}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              <motion.button
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCapabilities();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>Capabilities</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </motion.button>

              {/* Resources Expandable */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="py-3.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMenuGroup((prev) => (prev === 'resources' ? null : 'resources'))
                  }
                  className="w-full flex items-center justify-between py-1 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>Resources</span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
                      expandedMenuGroup === 'resources' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {expandedMenuGroup === 'resources' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 pl-3 space-y-2 border-l border-slate-200 dark:border-white/10">
                        {templates.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              setTemplatesModalOpen(true);
                            }}
                            className="block w-full text-left py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] transition-colors cursor-pointer"
                          >
                            Starter Templates Gallery
                          </button>
                        )}
                        {RESOURCE_MENU_ITEMS.map((item) => (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenResource(item.slug);
                            }}
                            className="block w-full text-left py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] transition-colors cursor-pointer"
                          >
                            {item.title}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenFounderGuide();
                          }}
                          className="block w-full text-left py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] transition-colors cursor-pointer"
                        >
                          Founder Security Guide
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              <motion.button
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCommunity();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>Community</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </motion.button>

              <motion.button
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenPricing();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>Pricing</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </motion.button>

              <motion.button
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSecurity();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>Security</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </motion.button>
            </div>

            {/* Bottom Dual CTA Footer */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="p-4 sm:px-8 border-t border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#070B14] shrink-0"
            >
              <div className="max-w-3xl mx-auto grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="h-12 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuth('signup');
                  }}
                  className="h-12 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Get started
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. HERO SECTION (Matching Reference Image 1 + Elevated Selvix Gradient + Concentric Orbital Backdrop) */}
      <section
        className={`relative min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-3 sm:px-8 ${
          isChristmas ? 'pt-8 sm:pt-10 pb-14 sm:pb-16' : 'pt-10 pb-20'
        } overflow-hidden`}
        style={
          isChristmas
            ? {
                background:
                  'radial-gradient(64% 68% at 50% 42%, #FFFFFF 0%, #E7F3FF 36%, #99C9FF 68%, #2E80ED 100%)',
              }
            : undefined
        }
      >
        {isChristmas ? (
          <>
            {/* Continuous 60fps falling snow, stars, and ice crystals */}
            <ChristmasSnowCanvas
              intensity="full"
              className="pointer-events-none absolute inset-0 w-full h-full z-[4]"
            />

            {/* Deeper winter blue corner sky accents framing pine garlands */}
            <div
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
              style={{
                background:
                  'radial-gradient(46% 56% at 0% 0%, rgba(20, 85, 217, 0.72) 0%, transparent 72%), radial-gradient(46% 56% at 100% 0%, rgba(20, 85, 217, 0.72) 0%, transparent 72%)',
              }}
            />

            {/* Top Pine Garlands & Hanging Ornaments */}
            <ChristmasTopGarland
              side="left"
              className="pointer-events-none absolute -top-1 -left-3 w-[44vw] max-w-[330px] min-w-[155px] z-[2]"
            />
            <ChristmasTopGarland
              side="right"
              className="pointer-events-none absolute -top-1 -right-3 w-[44vw] max-w-[330px] min-w-[155px] z-[2]"
            />

            {/* Crisp white snowflake accents framing central brand logo */}
            <ChristmasSnowflakeAccent
              size={28}
              className="hidden sm:block pointer-events-none absolute top-16 left-[27%] text-white/95 drop-shadow-[0_1px_4px_rgba(20,85,217,0.35)] z-[2]"
            />
            <ChristmasSnowflakeAccent
              size={26}
              className="hidden sm:block pointer-events-none absolute top-16 right-[27%] text-white/95 drop-shadow-[0_1px_4px_rgba(20,85,217,0.35)] z-[2]"
            />

            {/* Dual Snow-Covered Trees (Left) & Santa Holding Gift (Right) */}
            <ChristmasTreeIllustration className="hidden md:block pointer-events-none absolute bottom-10 left-4 lg:left-10 xl:left-16 w-40 lg:w-48 xl:w-56 drop-shadow-[0_10px_18px_rgba(7,27,73,0.22)] z-[2]" />
            <ChristmasSantaIllustration className="hidden md:block pointer-events-none absolute bottom-8 right-2 lg:right-8 xl:right-14 w-44 lg:w-52 xl:w-60 drop-shadow-[0_12px_22px_rgba(7,27,73,0.26)] z-[2]" />

            {/* Smooth arched snow horizon along hero base */}
            <ChristmasSnowDriftEdge className="pointer-events-none absolute bottom-0 inset-x-0 h-14 sm:h-20 z-[1]" />
          </>
        ) : (
          /* Lush Selvix Horizon & Prism Backdrop + Subtle Concentric Orbital Rings */
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div
              className="absolute inset-x-0 bottom-[-14%] h-[78%] blur-[72px] opacity-90 dark:opacity-55"
              style={{
                background:
                  'radial-gradient(68% 72% at 50% 96%, rgba(249, 115, 22, 0.85) 0%, rgba(236, 72, 153, 0.72) 34%, rgba(37, 137, 255, 0.65) 66%, transparent 90%)',
              }}
            />
            <div
              className="absolute -bottom-24 -left-24 w-[60%] h-[55%] rounded-full blur-[90px] opacity-60 dark:opacity-35"
              style={{
                background:
                  'radial-gradient(circle, rgba(37, 137, 255, 0.72) 0%, rgba(168, 85, 247, 0.45) 55%, transparent 82%)',
              }}
            />

            {/* Concentric Orbital Rings Behind Hero */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-[540px] h-[540px] sm:w-[780px] sm:h-[780px] lg:w-[1040px] lg:h-[1040px] flex items-center justify-center">
                <div className="absolute inset-[18%] rounded-full border border-slate-900/[0.06] dark:border-white/[0.08] selvix-orbit-cw">
                  <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#2589FF]/60" />
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#F97316]/60" />
                </div>
                <div className="absolute inset-[6%] rounded-full border border-slate-900/[0.05] dark:border-white/[0.06] selvix-orbit-ccw">
                  <span className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-2 rounded-full bg-[#EC4899]/55" />
                  <span className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 rounded-full bg-[#0B57D0]/55" />
                </div>
                <div className="absolute -inset-[8%] rounded-full border border-slate-900/[0.035] dark:border-white/[0.045]" />
              </div>
            </div>

            {/* Floating Perimeter Ecosystem Nodes (Framing Hero Prompt Without Overlap) */}
            <div className="hidden lg:block max-w-6xl mx-auto relative h-full">
              <motion.div
                animate={{ y: [-6, 6, -6] }}
                transition={{ duration: 6.2, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[16%] left-[3%] w-12 h-12 rounded-2xl border border-white/80 dark:border-white/15 bg-white/90 dark:bg-[#0D1322]/90 backdrop-blur-md shadow-[0_12px_30px_-10px_rgba(11,31,74,0.18)] flex items-center justify-center"
              >
                <BrandMarkSvg id="slack" name="Slack" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [5, -6, 5] }}
                transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[48%] left-[1%] w-11 h-11 rounded-2xl border border-white/80 dark:border-white/15 bg-white/90 dark:bg-[#0D1322]/90 backdrop-blur-md shadow-[0_12px_30px_-10px_rgba(11,31,74,0.18)] flex items-center justify-center"
              >
                <BrandMarkSvg id="meta" name="Meta" size={20} />
              </motion.div>
              <motion.div
                animate={{ y: [-5, 7, -5] }}
                transition={{ duration: 6.8, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[18%] right-[3%] w-12 h-12 rounded-2xl border border-white/80 dark:border-white/15 bg-white/90 dark:bg-[#0D1322]/90 backdrop-blur-md shadow-[0_12px_30px_-10px_rgba(11,31,74,0.18)] flex items-center justify-center"
              >
                <BrandMarkSvg id="openai" name="OpenAI" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [6, -5, 6] }}
                transition={{ duration: 5.8, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[49%] right-[1%] w-11 h-11 rounded-2xl border border-white/80 dark:border-white/15 bg-white/90 dark:bg-[#0D1322]/90 backdrop-blur-md shadow-[0_12px_30px_-10px_rgba(11,31,74,0.18)] flex items-center justify-center"
              >
                <BrandMarkSvg id="aws" name="AWS" size={20} />
              </motion.div>
            </div>
          </div>
        )}

        <div className="relative z-10 w-full max-w-2xl mx-auto text-center space-y-5">
          {isChristmas ? (
            <div className="flex flex-col items-center">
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

              <div className="font-display text-[15px] sm:text-lg font-extrabold tracking-[0.04em] text-[#071B49] mb-1.5">
                SELVIX AI BUILDER
              </div>

              <div className="flex items-center justify-center gap-2 sm:gap-3 mb-2">
                <ChristmasGoldenSparkle size={22} className="xmas-bulb-a shrink-0" />
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#DC2626] text-white text-[11px] sm:text-xs font-bold tracking-wide shadow-[0_6px_16px_rgba(220,38,38,0.34)]">
                  <Gift className="w-3.5 h-3.5 text-white shrink-0" />
                  <span>Special Christmas Update</span>
                </div>
                <ChristmasGoldenSparkle size={22} className="xmas-bulb-b shrink-0" />
              </div>

              <h1
                className="font-display font-extrabold tracking-tight leading-[1.05]"
                style={{ fontSize: 'clamp(2.25rem, 5.4vw, 3.85rem)', textWrap: 'balance' }}
              >
                <span className="text-[#071B49]">Merry </span>
                <span className="bg-gradient-to-b from-[#FF8C1A] to-[#F26419] bg-clip-text text-transparent">
                  Christmas!
                </span>
              </h1>
              <p className="mt-1.5 inline-flex flex-wrap items-center justify-center gap-1 text-[13px] sm:text-[15px] font-bold italic text-[#0B2152] max-w-lg mx-auto leading-relaxed">
                <span>Build. Create. Innovate this Christmas Season.</span>
                <Heart
                  className="w-3.5 h-3.5 text-[#1455D9] fill-[#258BFF] shrink-0"
                  aria-hidden="true"
                />
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <h1
                className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.8vw, 3.75rem)', textWrap: 'balance' }}
              >
                Build something remarkable
              </h1>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.
              </p>
            </div>
          )}

          {/* Floating Hero Prompt Box */}
          <div className="relative pt-1 pb-2">
            {isChristmas && (
              <>
                <ChristmasCornerRibbon className="absolute -top-4 -right-2 sm:-top-5 sm:-right-4 w-13 sm:w-16 z-20 drop-shadow-[0_4px_10px_rgba(153,27,27,0.3)]" />
                <ChristmasGiftCluster className="absolute -bottom-1.5 -left-1.5 sm:-bottom-3 sm:-left-4 w-[66px] sm:w-[88px] z-20 drop-shadow-[0_5px_12px_rgba(7,27,73,0.22)]" />
              </>
            )}
            <div
              className={
                isChristmas
                  ? 'xmas-gradient-border rounded-[24px] p-[2px] bg-gradient-to-r from-[#258BFF] via-[#60A5FA]/80 to-[#F28C28] shadow-[0_18px_46px_-14px_rgba(20,85,217,0.22)]'
                  : ''
              }
            >
              <form
                onSubmit={handleHeroSubmit}
                className={`relative text-left space-y-3 backdrop-blur-xl ${
                  isChristmas
                    ? 'rounded-[22px] bg-white p-4 sm:p-5'
                    : 'rounded-3xl border border-white/80 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 shadow-[0_24px_64px_-18px_rgba(11,31,74,0.22)] p-4 sm:p-5'
                }`}
              >
            <textarea
              rows={3}
              value={heroPrompt}
              data-no-translate-attrs="true"
              onFocus={() => setHeroFocused(true)}
              onBlur={() => setHeroFocused(false)}
              onChange={(e) => setHeroPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleHeroSubmit();
                }
              }}
              placeholder={
                heroFocused
                  ? t('Describe the website or app you want to build...')
                  : typedPlaceholder || t(HERO_TYPING_PROMPTS[0])
              }
              className={`w-full resize-none bg-transparent text-sm sm:text-base placeholder:text-slate-400 focus:outline-none leading-relaxed ${
                isChristmas ? 'text-[#071B49]' : 'text-slate-900 dark:text-white'
              }`}
            />

            <div
              className={`flex items-center justify-between gap-2 pt-1 ${
                isChristmas ? 'pl-[54px] sm:pl-[70px]' : ''
              }`}
            >
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStarterMenuOpen((v) => !v);
                    setModeMenuOpen(false);
                  }}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                    isChristmas
                      ? 'border-slate-200 bg-slate-50 text-[#071B49] hover:bg-slate-100'
                      : 'border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12]'
                  }`}
                  title="Pick a starter prompt"
                  aria-label="Pick a starter prompt"
                >
                  <Plus className="w-4 h-4" />
                </button>

                {starterMenuOpen && (
                  <div className="absolute left-0 bottom-12 z-30 w-72 sm:w-80 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-2xl p-2 space-y-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      Try an example prompt
                    </div>
                    {QUICK_STARTER_PROMPTS.map((sample) => {
                      const localized = t(sample);
                      return (
                        <button
                          key={sample}
                          type="button"
                          data-no-translate="true"
                          onClick={() => {
                            setHeroPrompt(localized);
                            setStarterMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          {localized}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setModeMenuOpen((v) => !v);
                      setStarterMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      isChristmas
                        ? 'bg-[#EFF6FF] border border-[#BFDBFE] text-[#071B49] hover:border-[#258BFF]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>{heroMode === 'build' ? 'Build' : 'Plan'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {modeMenuOpen && (
                    <div className="absolute right-0 bottom-10 z-30 w-36 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-xl p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setHeroMode('build');
                          setModeMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span>Build</span>
                        {heroMode === 'build' && <Check className="w-3.5 h-3.5 text-[#0B57D0]" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHeroMode('plan');
                          setModeMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span>Plan</span>
                        {heroMode === 'plan' && <Check className="w-3.5 h-3.5 text-[#0B57D0]" />}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className={`w-9 h-9 rounded-full text-white flex items-center justify-center transition-colors cursor-pointer ${
                    isChristmas
                      ? 'bg-[#64748B] hover:bg-[#1455D9]'
                      : 'bg-[#0B1F4A] dark:bg-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200'
                  }`}
                  aria-label="Start building with prompt"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
            </div>
              </form>
            </div>
          </div>

          <button
            type="button"
            onClick={() => scrollToSection(solutionsRef)}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors pt-1 cursor-pointer ${
              isChristmas
                ? 'text-[#071B49] hover:text-[#1455D9]'
                : 'text-slate-800/80 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <span>Explore what Selvix can build</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 1B. TOP AUTO-SWIPING TRUSTED STACK + CONCENTRIC ORBITAL LIVE WORKFLOW SECTION */}
      <section className="relative border-y border-slate-200/70 dark:border-white/10 bg-[#FAF9F6] dark:bg-[#05070D] overflow-hidden">
        {/* Top Auto-Swiping Company & Ecosystem Strip (Above the Orbital Showcase) */}
        <div className="border-b border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-[#070B14]/80 backdrop-blur-md py-6 space-y-4">
          <p className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 px-4">
            {marqueeHeading}
          </p>

          <div
            className="selvix-marquee-group relative overflow-hidden"
            style={{
              maskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
            }}
          >
            <div className="selvix-marquee-track items-center gap-10 sm:gap-14 px-4">
              {marqueeLoopBrands.map((brand, idx) => (
                <div
                  key={`${brand.id}-${idx}`}
                  data-no-translate="true"
                  className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0 select-none"
                >
                  <BrandMarkSvg
                    key={`${brand.id}-${brand.logoUrl || brand.glyph}`}
                    id={brand.glyph || brand.id}
                    name={brand.name}
                    logoUrl={brand.logoUrl}
                    size={20}
                  />
                  <span className="font-display text-sm sm:text-[15px] font-bold tracking-tight whitespace-nowrap">
                    {brand.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Concentric Orbital Ecosystem & Cascading Agent Activity Cards */}
        <div className="relative py-20 sm:py-24 px-4 sm:px-8 overflow-hidden">
          {/* Selvix Atmospheric Prism Glow + Concentric Circular Orbit Rings */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[75%] blur-[90px] opacity-40 dark:opacity-25"
              style={{
                background:
                  'radial-gradient(48% 58% at 50% 50%, rgba(37, 137, 255, 0.34) 0%, rgba(236, 72, 153, 0.24) 48%, rgba(249, 115, 22, 0.22) 78%, transparent 100%)',
              }}
            />

            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-[420px] h-[420px] sm:w-[700px] sm:h-[700px] lg:w-[960px] lg:h-[960px]">
                <div className="absolute inset-[26%] rounded-full border border-slate-900/[0.06] dark:border-white/[0.08] selvix-orbit-cw">
                  <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#2589FF]/65" />
                </div>
                <div className="absolute inset-[14%] rounded-full border border-slate-900/[0.055] dark:border-white/[0.07] selvix-orbit-ccw">
                  <span className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 rounded-full bg-[#EC4899]/65" />
                </div>
                <div className="absolute inset-[2%] rounded-full border border-slate-900/[0.045] dark:border-white/[0.055] selvix-orbit-cw">
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#F97316]/65" />
                </div>
                <div className="absolute -inset-[10%] rounded-full border border-slate-900/[0.03] dark:border-white/[0.04]" />
              </div>
            </div>

            {/* Symmetrical Floating Orbital Ecosystem Tiles (Left & Right Flanks) */}
            <div className="hidden md:block max-w-6xl mx-auto relative h-full">
              {/* Left Orbit Arc */}
              <motion.div
                animate={{ y: [-6, 6, -6] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[6%] left-[12%] lg:left-[18%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="slack" name="Slack" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [5, -6, 5] }}
                transition={{ duration: 6.1, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[30%] left-[4%] lg:left-[9%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="google" name="Google" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [-5, 5, -5] }}
                transition={{ duration: 4.9, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[47%] left-[15%] lg:left-[21%] w-11 h-11 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="meta" name="Meta" size={20} />
              </motion.div>
              <motion.div
                animate={{ y: [6, -5, 6] }}
                transition={{ duration: 6.6, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute bottom-[18%] left-[5%] lg:left-[8%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="gmail" name="Gmail" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [-4, 6, -4] }}
                transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute bottom-[6%] left-[19%] lg:left-[23%] w-11 h-11 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="google_drive" name="Google Drive" size={20} />
              </motion.div>

              {/* Right Orbit Arc */}
              <motion.div
                animate={{ y: [6, -6, 6] }}
                transition={{ duration: 5.8, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[7%] right-[12%] lg:right-[18%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="openai" name="OpenAI" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [-6, 5, -6] }}
                transition={{ duration: 6.4, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[30%] right-[4%] lg:right-[9%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="aws" name="AWS" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [5, -5, 5] }}
                transition={{ duration: 5.1, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-[47%] right-[15%] lg:right-[21%] w-11 h-11 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="supabase" name="Supabase" size={20} />
              </motion.div>
              <motion.div
                animate={{ y: [-5, 6, -5] }}
                transition={{ duration: 6.7, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute bottom-[18%] right-[5%] lg:right-[8%] w-12 h-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="figma" name="Figma" size={22} />
              </motion.div>
              <motion.div
                animate={{ y: [4, -6, 4] }}
                transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute bottom-[6%] right-[19%] lg:right-[23%] w-11 h-11 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0D1322]/95 shadow-[0_12px_28px_-10px_rgba(11,31,74,0.16)] flex items-center justify-center"
              >
                <BrandMarkSvg id="airtable" name="Airtable" size={20} />
              </motion.div>
            </div>
          </div>

          {/* Center Content & Animated Cascading Workflow Stack */}
          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6">
            {/* Unboxed Rating & Builder Proof Line */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>4.9 Developer Experience</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span>Instant Multi-Agent Builder</span>
            </div>

            <div className="space-y-3">
              <h2
                className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(1.9rem, 3.8vw, 3rem)', textWrap: 'balance' }}
              >
                AI-powered tools to ship remarkably fast
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                From simple storefronts to complex SaaS portals, plan, build, and deploy everything inside one cohesive Selvix workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="h-10 px-5 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Get started free
              </button>
              <button
                type="button"
                onClick={onOpenCapabilities}
                className="h-10 px-5 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore capabilities
              </button>
            </div>

            {/* Cascading 3-Card Animated Live Activity Stack */}
            <div
              className="pt-4 max-w-md mx-auto"
              onMouseEnter={() => setStackPaused(true)}
              onMouseLeave={() => setStackPaused(false)}
            >
              <div className="relative flex flex-col items-center">
                {[0, 1, 2].map((offset) => {
                  const card =
                    ORBITAL_ACTIVITY_CARDS[
                      (activeStackIdx + offset) % ORBITAL_ACTIVITY_CARDS.length
                    ];
                  const isFront = offset === 0;
                  const widthClass =
                    offset === 0 ? 'w-full z-30' : offset === 1 ? 'w-[92%] z-20 -mt-3' : 'w-[84%] z-10 -mt-3';
                  const opacityStyle = offset === 0 ? 1 : offset === 1 ? 0.88 : 0.7;

                  return (
                    <motion.button
                      key={`${card.id}-${offset}`}
                      type="button"
                      onClick={() =>
                        setActiveStackIdx((prev) => (prev + 1) % ORBITAL_ACTIVITY_CARDS.length)
                      }
                      initial={{ opacity: 0, y: 14, scale: 0.96 }}
                      animate={{ opacity: opacityStyle, y: 0, scale: 1 }}
                      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                      className={`${widthClass} text-left rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-md px-4 py-3.5 shadow-[0_14px_34px_-14px_rgba(11,31,74,0.2)] flex items-center gap-3.5 transition-colors hover:border-[#0B57D0]/45 cursor-pointer`}
                    >
                      <OrbitalAvatar
                        actor={card.actor}
                        initials={card.initials}
                        avatarUrl={card.avatarUrl}
                        avatarGradient={card.avatarGradient}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 truncate">
                          <span
                            data-no-translate="true"
                            className="font-semibold text-slate-950 dark:text-white"
                          >
                            {card.actor}
                          </span>{' '}
                          <span data-no-translate="true">{t(card.verb)}</span>{' '}
                          <span
                            data-no-translate="true"
                            className="font-semibold text-[#0B57D0] dark:text-[#60A5FA]"
                          >
                            {t(card.target)}
                          </span>
                        </div>
                        <div
                          data-no-translate="true"
                          className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate"
                        >
                          {t(card.meta)}
                        </div>
                      </div>
                      {isFront && (
                        <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ONE PLATFORM, ENDLESS POSSIBILITIES (Reference Image 4 + Interactive Showcase) */}
      <section ref={solutionsRef} className="py-20 px-4 sm:px-8 max-w-7xl mx-auto space-y-12">
        <div className="max-w-2xl mx-auto text-center space-y-5">
          <h2
            className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-tight"
            style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)', textWrap: 'balance' }}
          >
            One platform.
            <br />
            Endless possibilities.
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {templates.length > 0 && (
              <button
                type="button"
                onClick={() => setTemplatesModalOpen(true)}
                className="px-5 py-2.5 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                View templates
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="px-5 py-2.5 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Get started
            </button>
          </div>
        </div>

        {/* Interactive Mini UI Cards Strip */}
        <div className="grid md:grid-cols-3 gap-6 items-stretch">
          {/* Card 1: Revenue Tracker Showcase */}
          <div className="flex flex-col gap-2.5">
            <div className="px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
              Show this month&apos;s M-Pesa &amp; USD revenue.
            </div>
            <button
              type="button"
              onClick={() =>
                onStartWithPrompt(
                  'Create a multi-currency revenue dashboard tracking TZS M-Pesa, KES, NGN, and USD settlements with interactive charts',
                  'build'
                )
              }
              className="flex-1 text-left rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-col justify-between gap-4 hover:border-[#0B57D0]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Monthly Volume</div>
                  <div className="text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                    $48,250
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +22.4%
                </span>
              </div>
              <svg viewBox="0 0 280 80" className="w-full h-20 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="selvixSpark" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2589FF" />
                    <stop offset="60%" stopColor="#EC4899" />
                    <stop offset="100%" stopColor="#F97316" />
                  </linearGradient>
                </defs>
                <path
                  d="M4 66 C 48 64, 72 44, 108 48 C 142 52, 168 24, 206 28 C 234 31, 256 14, 274 10"
                  fill="none"
                  stroke="url(#selvixSpark)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <circle cx="274" cy="10" r="5" fill="#F97316" />
              </svg>
            </button>
          </div>

          {/* Card 2: Product Launch Browser Window Showcase */}
          <div className="flex flex-col gap-2.5">
            <div className="px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
              Make a landing page for our summer launch.
            </div>
            <button
              type="button"
              onClick={() =>
                onStartWithPrompt(
                  'Make a vibrant summer product launch landing page with interactive countdown, pricing tiers, and email waitlist',
                  'build'
                )
              }
              className="flex-1 text-left rounded-2xl overflow-hidden border border-slate-200/90 dark:border-white/10 p-5 flex flex-col justify-between text-white relative group cursor-pointer"
              style={{
                background:
                  'linear-gradient(135deg, #2589FF 0%, #9333EA 48%, #F97316 100%)',
              }}
            >
              <div className="flex items-center justify-between text-[11px] opacity-90">
                <span className="font-semibold">Selvix Launch</span>
                <span>01 / 04</span>
              </div>
              <div className="py-4 space-y-1.5">
                <div className="text-2xl font-display font-bold tracking-tight">Launch Week</div>
                <div className="text-xs text-white/85">
                  Instant storefront generated in 1 prompt
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold group-hover:translate-x-0.5 transition-transform">
                <span>Build similar site</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>

          {/* Card 3: Interactive Light/Dark Toggle Card */}
          <div className="flex flex-col gap-2.5">
            <div className="px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
              Always include a smooth dark mode toggle.
            </div>
            <div
              className={`flex-1 rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                miniCardDark
                  ? 'bg-[#0B1222] border-white/10 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Theme Preview</span>
                {miniCardDark ? (
                  <Moon className="w-4 h-4 text-orange-400" />
                ) : (
                  <Sun className="w-4 h-4 text-[#0B57D0]" />
                )}
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <div className="text-sm font-bold">
                    {miniCardDark ? 'Obsidian Dark' : 'Crisp Light'}
                  </div>
                  <div
                    className={`text-xs ${
                      miniCardDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Tap switch to preview
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMiniCardDark((v) => !v)}
                  className={`w-14 h-8 rounded-full p-1 transition-colors flex items-center cursor-pointer ${
                    miniCardDark
                      ? 'bg-gradient-to-r from-[#2589FF] to-[#F97316] justify-end'
                      : 'bg-slate-200 justify-start'
                  }`}
                  aria-label="Toggle demo card theme"
                >
                  <span className="w-6 h-6 rounded-full bg-white shadow-sm block" />
                </button>
              </div>
              <div
                className={`text-[11px] ${
                  miniCardDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Automatic WCAG contrast pairing built in.
              </div>
            </div>
          </div>
        </div>

        {/* Starter Templates Row (Only shown if Admin enabled templates) */}
        {templates.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
            {templates.slice(0, 4).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onStartWithTemplate(tpl)}
                className="group text-left rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden hover:border-[#0B57D0]/60 transition-colors cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-gradient-to-br from-[#0B57D0]/15 via-slate-100 to-orange-500/15 dark:from-[#0B57D0]/25 dark:via-[#0D1322] dark:to-orange-500/20 overflow-hidden">
                  {tpl.previewImage ? (
                    <img
                      src={tpl.previewImage}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Layers className="w-7 h-7 text-[#0B57D0]" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tpl.category}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {tpl.name}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                      {tpl.tagline}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] pt-1">
                    <span>Use template</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. CAPABILITIES STACK (Reference Image 5 — Payments, Hosting, Security, Multi-Agent) */}
      <section ref={capabilitiesRef} className="py-12 px-4 sm:px-8 max-w-5xl mx-auto space-y-5">
        {/* Card 1: Payments & Global + East Africa Corridors */}
        <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
          <div className="relative h-56 sm:h-64 bg-gradient-to-b from-slate-50 via-blue-50/40 to-white dark:from-[#070C18] dark:via-[#0A1328] dark:to-[#0D1322] overflow-hidden p-4 sm:p-6">
            {/* Clean Stylized Corridor SVG */}
            <svg
              viewBox="0 0 640 220"
              className="w-full h-full opacity-90"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="payArc" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#2589FF" />
                  <stop offset="50%" stopColor="#EC4899" />
                  <stop offset="100%" stopColor="#F97316" />
                </linearGradient>
              </defs>
              {/* Subtle latitude/longitude grid */}
              <g stroke="currentColor" className="text-slate-200 dark:text-white/10" strokeWidth="1">
                <line x1="0" y1="55" x2="640" y2="55" />
                <line x1="0" y1="110" x2="640" y2="110" />
                <line x1="0" y1="165" x2="640" y2="165" />
                <line x1="160" y1="0" x2="160" y2="220" />
                <line x1="320" y1="0" x2="320" y2="220" />
                <line x1="480" y1="0" x2="480" y2="220" />
              </g>
              {/* Payment settlement arcs connecting Dar, Nairobi, Lagos, London, New York */}
              <path
                d="M 110 72 Q 240 20 355 96"
                fill="none"
                stroke="url(#payArc)"
                strokeWidth="2.2"
              />
              <path
                d="M 355 96 Q 430 130 465 152"
                fill="none"
                stroke="url(#payArc)"
                strokeWidth="2.2"
              />
              <path
                d="M 355 96 Q 450 48 530 66"
                fill="none"
                stroke="url(#payArc)"
                strokeWidth="2.2"
              />
              <circle cx="110" cy="72" r="5" fill="#2589FF" />
              <circle cx="355" cy="96" r="5" fill="#EC4899" />
              <circle cx="465" cy="152" r="5" fill="#F97316" />
              <circle cx="530" cy="66" r="5" fill="#0B57D0" />
            </svg>

            {/* Floating Real Settlement Currency Indicators */}
            <div className="absolute top-6 left-6 sm:left-12 rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 px-3 py-1.5 text-xs font-semibold shadow-sm tabular-nums">
              USD $48 <span className="text-emerald-600 dark:text-emerald-400">Paid</span>
            </div>
            <div className="hidden sm:block absolute top-10 right-12 rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 px-3 py-1.5 text-xs font-semibold shadow-sm tabular-nums">
              GBP £56 <span className="text-emerald-600 dark:text-emerald-400">Paid</span>
            </div>
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-56 rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 px-3 py-1.5 text-xs font-semibold shadow-sm tabular-nums">
              TZS 45,000 M-Pesa <span className="text-emerald-600 dark:text-emerald-400">Paid</span>
            </div>
            <div className="hidden md:block absolute bottom-8 right-16 rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0B1222]/95 px-3 py-1.5 text-xs font-semibold shadow-sm tabular-nums">
              KES 6,500 <span className="text-emerald-600 dark:text-emerald-400">Paid</span>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-1.5">
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
              Payments, ready locally and globally
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Accept M-Pesa, Mixx by Yas, Airtel Money, Stripe, and PayPal with multi-currency pricing across East Africa and global markets.
            </p>
          </div>
        </div>

        {/* Cards 2, 3, 4 */}
        <div className="grid md:grid-cols-2 gap-5">
          <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Native hosting &amp; custom domains
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <span>
                Selvix handles preview deployments, domain routing, SSL checks, and full Vite + React ZIP exports. Your code always stays yours.
              </span>{' '}
              <span data-no-translate="true" className="font-mono text-slate-800 dark:text-slate-200">
                (*.{domainConfig.publishDomain})
              </span>
            </p>
          </div>

          <div
            ref={securityRef as React.RefObject<HTMLDivElement>}
            className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-3"
          >
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Safe and secure, as standard
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Built on PostgreSQL Row-Level Security, encrypted server-side secrets, strict domain verification, and immutable audit trails.
            </p>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Multi-Agent Architect, Coder &amp; Auto-Debugger
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Every prompt runs through structured planning, clean TypeScript/React generation, live sandbox verification, and zero-cost error auto-fixing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="px-5 py-2.5 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Try the Builder
          </button>
        </div>
      </section>

      {/* 4. SCALE & SPEED METRICS (Reference Image 6) */}
      <section className="py-16 px-4 sm:px-8 max-w-5xl mx-auto space-y-10">
        <div className="max-w-xl space-y-4">
          <h2
            className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-tight"
            style={{ fontSize: 'clamp(1.5rem, 3vw, 2.25rem)', textWrap: 'balance' }}
          >
            Solo founders, agencies, and growing companies build with Selvix AI Builder.
          </h2>
          <button
            type="button"
            onClick={onOpenCommunity}
            className="px-5 py-2.5 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            Explore community &amp; stories
          </button>
        </div>

        <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-10 relative overflow-hidden">
          <div className="relative z-10 grid sm:grid-cols-3 gap-8">
            <div className="space-y-1">
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#0B57D0] dark:text-[#60A5FA] tabular-nums">
                &lt; 60s
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Prompt to live app preview
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Real React, Tailwind &amp; TypeScript output
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-display text-3xl sm:text-4xl font-bold text-pink-600 dark:text-pink-400 tabular-nums">
                3 Agents
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Architect, Coder &amp; Auto-Fix
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Plus free One-Click Undo on every edit
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-display text-3xl sm:text-4xl font-bold text-orange-500 tabular-nums">
                100% Own
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Full source &amp; ZIP exports
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Zero lock-in with custom domain support
              </div>
            </div>
          </div>

          {/* Upward Curve Graphic */}
          <svg
            viewBox="0 0 800 120"
            className="w-full h-24 mt-6 opacity-85"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="growthStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#2589FF" />
                <stop offset="50%" stopColor="#EC4899" />
                <stop offset="100%" stopColor="#F97316" />
              </linearGradient>
              <linearGradient id="growthBars" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F97316" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#F97316" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path
              d="M 40 112 Q 420 105 780 12 L 780 118 L 40 118 Z"
              fill="url(#growthBars)"
            />
            <path
              d="M 40 112 Q 420 105 780 12"
              fill="none"
              stroke="url(#growthStroke)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </section>

      {/* 5. PROOF IN PRODUCTION & CUSTOMER STORIES (Admin-Editable + Animated Expandable Photo & Narrative) */}
      {(() => {
        const activeStories = (customerStories ?? []).filter((s) => s.isActive);
        if (activeStories.length === 0) return null;
        const featuredStory =
          activeStories.find((s) => s.isFeatured) ?? activeStories[0];
        const secondaryStories = activeStories.filter((s) => s.id !== featuredStory.id);
        const featuredBg = featuredStory.imageUrl || templates[0]?.previewImage || '';

        return (
          <section ref={storiesRef} className="py-12 px-4 sm:px-8 max-w-5xl mx-auto space-y-5">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Proof in production
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                Real workflows shipped on Selvix
              </span>
            </div>
            <>
              {/* Featured Editorial Story Card */}
              <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 dark:border-white/10 bg-[#0B1222] text-white min-h-[340px] flex flex-col justify-between p-6 sm:p-10">
                {featuredBg && (
                  <img
                    src={featuredBg}
                    alt={featuredStory.company}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-50 transition-transform duration-700"
                  />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-[#0B1F4A]/50"
                  aria-hidden="true"
                />

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <span
                    data-no-translate="true"
                    className="font-display font-bold text-base sm:text-lg tracking-tight"
                  >
                    {featuredStory.company}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFeaturedStoryOpen((v) => !v)}
                    className="px-4 py-2 rounded-full bg-white text-slate-950 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {featuredStoryOpen ? 'Hide details' : 'Read the story'}
                  </button>
                </div>

                <div className="relative z-10 max-w-2xl space-y-4 pt-12">
                  <h3 className="font-display text-2xl sm:text-3xl font-bold leading-snug">
                    {featuredStory.headline || featuredStory.summary}
                  </h3>
                  {featuredStory.metrics.length > 0 && (
                    <div className="grid sm:grid-cols-3 gap-3 text-xs text-slate-200 pt-1">
                      {featuredStory.metrics.slice(0, 3).map((m, idx) => (
                        <div key={`${m.label}-${idx}`} className="tabular-nums">
                          <span className="font-bold text-white">{m.value}</span>{' '}
                          <span>{m.label}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {featuredStoryOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="rounded-2xl border border-white/15 bg-black/60 backdrop-blur-md p-4 sm:p-5 text-xs text-slate-200 leading-relaxed space-y-3"
                      >
                        <p>{featuredStory.summary}</p>
                        {(featuredStory.beforeText || featuredStory.outcomeText) && (
                          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/15">
                            {featuredStory.beforeText && (
                              <div>
                                <div className="font-semibold text-slate-400 mb-0.5">Before Selvix</div>
                                <p>{featuredStory.beforeText}</p>
                              </div>
                            )}
                            {featuredStory.outcomeText && (
                              <div>
                                <div className="font-semibold text-blue-300 mb-0.5">
                                  Production Outcome
                                </div>
                                <p className="text-white font-medium">{featuredStory.outcomeText}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Expandable Customer Story Rows (Text + Story Photo + Smooth Motion Animation) */}
              <div className="grid gap-3">
                {secondaryStories.map((story) => {
                  const isOpen = expandedStoryId === story.id;
                  return (
                    <div
                      key={story.id}
                      className={`rounded-2xl border bg-white dark:bg-[#0D1322] p-5 transition-colors ${
                        isOpen
                          ? 'border-[#0B57D0]/45 dark:border-[#60A5FA]/40 shadow-sm'
                          : 'border-slate-200/90 dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div
                            data-no-translate="true"
                            className="font-display text-sm font-bold text-slate-950 dark:text-white"
                          >
                            {story.company}
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {story.summary}
                          </p>
                        </div>
                        <motion.button
                          type="button"
                          onClick={() => setExpandedStoryId(isOpen ? null : story.id)}
                          animate={{ rotate: isOpen ? 45 : 0 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] shrink-0 cursor-pointer"
                          aria-label={isOpen ? `Collapse ${story.company}` : `Expand ${story.company}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </motion.button>
                      </div>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/10 grid md:grid-cols-12 gap-5 items-center">
                              {story.imageUrl && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.96 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                                  className="md:col-span-5 relative aspect-[16/10] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 bg-[#0B1222]"
                                >
                                  <img
                                    src={story.imageUrl}
                                    alt={story.company}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                  <div
                                    className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent"
                                    aria-hidden="true"
                                  />
                                  {story.headline && (
                                    <div className="absolute bottom-2.5 left-3 right-3 text-[11px] font-semibold text-white line-clamp-2">
                                      {story.headline}
                                    </div>
                                  )}
                                </motion.div>
                              )}

                              <div
                                className={`${
                                  story.imageUrl ? 'md:col-span-7' : 'md:col-span-12'
                                } space-y-3 text-xs`}
                              >
                                <div className="grid sm:grid-cols-2 gap-4">
                                  <div>
                                    <div className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                      Before Selvix
                                    </div>
                                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                      {story.beforeText}
                                    </p>
                                  </div>
                                  <div>
                                    <div className="font-semibold text-[#0B57D0] dark:text-[#60A5FA] mb-1">
                                      Production Outcome
                                    </div>
                                    <p className="text-slate-900 dark:text-white font-medium leading-relaxed">
                                      {story.outcomeText}
                                    </p>
                                  </div>
                                </div>

                                {story.metrics.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-2 border-t border-slate-100 dark:border-white/10 text-xs tabular-nums">
                                    {story.metrics.map((m, idx) => (
                                      <div key={`${m.label}-${idx}`}>
                                        <span className="font-bold text-slate-950 dark:text-white">
                                          {m.value}
                                        </span>{' '}
                                        <span className="text-slate-500 dark:text-slate-400">
                                          {m.label}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </>
          </section>
        );
      })()}

      {/* 6. ECOSYSTEM & INTEGRATIONS — "For building and beyond" Interactive Pastel Stack Grid */}
      {(() => {
        const effectiveStack = landingStack?.items?.length ? landingStack : DEFAULT_LANDING_STACK;
        const visibleStackItems = effectiveStack.items
          .filter((item) => item.isActive !== false)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const itemsToRender =
          visibleStackItems.length > 0 ? visibleStackItems : DEFAULT_LANDING_STACK.items;

        const handleStackCardClick = (targetAction?: string) => {
          const action = (targetAction || 'capabilities').trim().toLowerCase();
          if (action === 'hosting') {
            onOpenResource('hosting');
          } else if (action === 'architecture') {
            onOpenResource('architecture');
          } else if (action === 'connectors') {
            onOpenResource('connectors');
          } else if (action === 'payments') {
            onOpenSolution('for-finance');
          } else if (action === 'security') {
            onOpenSecurity();
          } else if (action === 'pricing') {
            onOpenPricing();
          } else if (action === 'signup') {
            onOpenAuth('signup');
          } else {
            onOpenCapabilities();
          }
        };

        return (
          <section className="py-16 px-4 sm:px-8 max-w-6xl mx-auto space-y-10">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="text-center space-y-3 max-w-2xl mx-auto"
            >
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                {t(effectiveStack.heading || 'For building and beyond')}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {t(
                  effectiveStack.subheading ||
                    'Connect databases, payment rails, AI models, and custom domains inside one cohesive workspace.'
                )}
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="relative rounded-[32px] p-4 sm:p-8 lg:p-10 overflow-hidden border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-[#F4F7FF] via-[#EFF4FF] to-[#F5EEFF] dark:from-[#091124] dark:via-[#0D162B] dark:to-[#11142D] shadow-[0_24px_70px_-22px_rgba(37,137,255,0.18)]"
            >
              {/* Soft Pastel Atmospheric Corner Blobs */}
              <div
                className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full blur-[70px] opacity-60 dark:opacity-25"
                style={{ background: 'radial-gradient(circle, #BAE6FD 0%, transparent 72%)' }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-24 -right-12 w-80 h-80 rounded-full blur-[80px] opacity-65 dark:opacity-25"
                style={{ background: 'radial-gradient(circle, #DDD6FE 0%, transparent 72%)' }}
                aria-hidden="true"
              />

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {itemsToRender.map((item, idx) => {
                  const palette =
                    STACK_ACCENT_PALETTE[item.accentTheme] ?? STACK_ACCENT_PALETTE.sky;
                  const gradId = `stackWave-${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${idx}`;
                  const isReady = item.badgeTone !== 'available';

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      onClick={() => handleStackCardClick(item.targetAction)}
                      initial={{ opacity: 0, y: 20, scale: 0.97 }}
                      whileInView={{ opacity: 1, y: 0, scale: 1 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{
                        duration: 0.45,
                        delay: Math.min(idx * 0.05, 0.4),
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      whileHover={{ y: -5, scale: 1.012 }}
                      whileTap={{ scale: 0.985 }}
                      className={`group relative text-left rounded-[24px] border border-slate-200/80 dark:border-white/10 ${palette.borderHover} bg-white/95 dark:bg-[#0D1528]/95 backdrop-blur-xl p-5 sm:p-6 min-h-[168px] flex flex-col justify-between overflow-hidden shadow-[0_10px_28px_-14px_rgba(15,23,42,0.12)] hover:shadow-[0_20px_40px_-16px_rgba(11,87,208,0.22)] transition-shadow duration-300 cursor-pointer`}
                    >
                      {/* Flowing Pastel Corner Wave SVG (Matching Reference Design) */}
                      <svg
                        viewBox="0 0 220 140"
                        className="pointer-events-none absolute -top-2 -right-2 w-44 h-28 opacity-55 dark:opacity-25 group-hover:opacity-80 dark:group-hover:opacity-35 transition-opacity duration-300"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor={palette.waveFrom} stopOpacity="0.45" />
                            <stop offset="100%" stopColor={palette.waveTo} stopOpacity="0.72" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M72,-10 C98,28 128,62 172,74 C198,81 218,74 232,64 L232,-10 Z"
                          fill={`url(#${gradId})`}
                        />
                        <path
                          d="M112,-10 C134,26 164,46 232,42 L232,-10 Z"
                          fill={`url(#${gradId})`}
                          opacity="0.6"
                        />
                      </svg>

                      {/* Logo + Title Block */}
                      <div className="relative z-10 space-y-3.5">
                        <div className="h-10 flex items-center">
                          {item.logoUrl?.trim() ? (
                            <div className="h-10 px-1.5 rounded-xl bg-white/95 dark:bg-white/95 border border-slate-100 shadow-xs inline-flex items-center justify-center">
                              <img
                                src={item.logoUrl}
                                alt={item.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-8 w-auto max-w-[110px] object-contain"
                              />
                            </div>
                          ) : item.iconKey === 'stripe_wordmark' ? (
                            <div className="h-10 inline-flex items-center">
                              <BrandMarkSvg id={item.iconKey} name={item.name} size={28} />
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/[0.08] border border-slate-100 dark:border-white/10 shadow-xs flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                              <BrandMarkSvg
                                id={item.iconKey || item.id}
                                name={item.name}
                                size={26}
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <div className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                            {t(item.name)}
                          </div>
                          <div className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
                            {t(item.subtitle)}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Status Badge + Circular Arrow */}
                      <div className="relative z-10 pt-4 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-tight ${
                            isReady
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25'
                              : 'bg-blue-50 text-blue-700 border border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/25'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isReady ? 'bg-emerald-500' : 'bg-blue-600 dark:bg-blue-400'
                            }`}
                          />
                          <span>{t(item.badgeText || (isReady ? 'Ready to Use' : 'Available'))}</span>
                        </span>

                        <span className="w-8 h-8 rounded-full border border-slate-200/90 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-200 group-hover:bg-[#0B57D0] group-hover:border-[#0B57D0] group-hover:text-white flex items-center justify-center shadow-xs transition-all duration-300">
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-300" />
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Animated Footer Caption */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, delay: 0.15 }}
                className="relative z-10 text-center mt-8 sm:mt-10 space-y-1.5"
              >
                <div className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {t(effectiveStack.footerTitle || 'Your entire app stack, connected')}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                  {t(
                    effectiveStack.footerSubtitle ||
                      'Deploy to preview routes immediately and bind your own domain whenever you launch.'
                  )}
                </p>
              </motion.div>
            </motion.div>
          </section>
        );
      })()}

      {/* 7. TRANSPARENT PRICING PREVIEW */}
      <section ref={pricingRef} className="py-14 px-4 sm:px-8 max-w-6xl mx-auto space-y-8">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Flexible plans from TZS 2,000 to Enterprise
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Start free or top up locally with M-Pesa, Mixx by Yas, Airtel Money, Stripe, and PayPal.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenPricing}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              <span>Compare all plans, credit tiers &amp; FAQs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {displayPlans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${
                plan.highlighted
                  ? 'border-[#0B57D0] bg-white dark:bg-[#0D1322] shadow-lg'
                  : 'border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {plan.name}
                  </h3>
                  {plan.highlighted && (
                    <span className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                      Popular
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{plan.subtitle}</p>
                <div className="flex items-baseline gap-1 tabular-nums pt-1">
                  <span className="text-2xl font-bold text-slate-950 dark:text-white">
                    ${plan.monthlyPriceUsd}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">/ month</span>
                </div>
                <ul className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.slice(0, 3).map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  plan.highlighted
                    ? 'bg-[#0B57D0] hover:bg-blue-600 text-white'
                    : 'border border-slate-200 dark:border-white/15 text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                }`}
              >
                Get started
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 8. BOTTOM CONVERSION BANNER (Reference Image 9) */}
      <section className="relative bg-[#05070D] text-white pt-20 pb-24 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[-10%] h-[82%] blur-[80px] opacity-85"
          style={{
            background:
              'radial-gradient(70% 70% at 50% 95%, rgba(249, 115, 22, 0.88) 0%, rgba(236, 72, 153, 0.72) 38%, rgba(37, 137, 255, 0.65) 70%, transparent 92%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6">
          <h2
            className="font-display font-bold tracking-tight leading-tight"
            style={{ fontSize: 'clamp(1.85rem, 4vw, 3rem)', textWrap: 'balance' }}
          >
            Ready to bring your idea to life?
          </h2>

          <form
            onSubmit={handleBottomSubmit}
            className="rounded-3xl bg-white/95 text-slate-900 p-4 sm:p-5 shadow-2xl text-left space-y-3"
          >
            <textarea
              rows={2}
              value={bottomPrompt}
              onChange={(e) => setBottomPrompt(e.target.value)}
              placeholder="Describe the website or app you want to launch..."
              className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                Free starter credits included on signup
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>Build now</span>
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 9. DARK FOOTER (Reference Images 10 & 11) */}
      <footer
        className={`relative overflow-hidden text-slate-300 border-t px-4 sm:px-8 ${
          isChristmas
            ? 'bg-gradient-to-b from-[#071B49] via-[#061334] to-[#05070D] border-[#258BFF]/30 pt-3 pb-12'
            : 'bg-[#05070D] border-white/10 pt-14 pb-12'
        }`}
      >
        {isChristmas && (
          <>
            <ChristmasSnowCanvas
              intensity="subtle"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-60 z-0"
            />
            <ChristmasFairyLightsBar className="relative z-10 max-w-6xl mx-auto mb-9 opacity-90" />
          </>
        )}
        <div className="relative z-10 max-w-6xl mx-auto space-y-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="relative inline-flex shrink-0">
                <BrandLogo size={32} />
                {isChristmas && (
                  <ChristmasBrandHat
                    size={22}
                    className="absolute -top-2.5 -right-2.5 rotate-[14deg] drop-shadow-xs"
                  />
                )}
              </div>
              <div className="flex flex-col">
                <span className="font-display font-bold text-base text-white leading-tight">
                  {isChristmas ? 'SELVIX AI BUILDER' : 'Selvix AI Builder'}
                </span>
                {isChristmas && (
                  <span className="text-[11px] text-blue-200/80">
                    Innovating Today, Building Tomorrow.
                  </span>
                )}
              </div>
            </div>
            <div data-no-translate="true" className="text-xs text-slate-400 font-mono">
              {domainConfig.studioDomain} · {domainConfig.supportEmail}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <div className="font-bold text-white">Product</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => onOpenAuth('signup')} className="hover:text-white cursor-pointer">
                    AI App Builder
                  </button>
                </li>
                {templates.length > 0 && (
                  <li>
                    <button type="button" onClick={() => setTemplatesModalOpen(true)} className="hover:text-white cursor-pointer">
                      Starter Templates
                    </button>
                  </li>
                )}
                <li>
                  <button type="button" onClick={onOpenCapabilities} className="hover:text-white cursor-pointer">
                    Capabilities
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenPricing} className="hover:text-white cursor-pointer">
                    Plans &amp; Pricing
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenResource('hosting')} className="hover:text-white cursor-pointer">
                    Native Hosting
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-white">Solutions</div>
              <ul className="space-y-2 text-slate-400">
                {activeSolutionItems.map((item) => (
                  <li key={item.slug}>
                    <button
                      type="button"
                      onClick={() => onOpenSolution(item.slug)}
                      className="hover:text-white text-left cursor-pointer"
                    >
                      {item.menuLabel}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-white">Resources</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => onOpenResource('architecture')} className="hover:text-white text-left cursor-pointer">
                    Multi-Agent Architecture
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenResource('payments')} className="hover:text-white text-left cursor-pointer">
                    Local &amp; Global Payments
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenResource('connectors')} className="hover:text-white text-left cursor-pointer">
                    Connectors &amp; APIs
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenCommunity} className="hover:text-white cursor-pointer">
                    Community &amp; Stories
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenSecurity} className="hover:text-white cursor-pointer">
                    Security &amp; RLS
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenFounderGuide} className="hover:text-white text-left cursor-pointer">
                    Founder Security Guide
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-white">Legal &amp; Support</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-white cursor-pointer">
                    Terms of Service
                  </button>
                </li>
                <li data-no-translate="true" className="font-mono text-[11px] text-slate-400 break-all">
                  {domainConfig.supportEmail}
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
            <LanguageSelector variant="footer" />
            <span className="text-slate-500">
              © {new Date().getFullYear()} Selvix AI Builder. All rights reserved.
            </span>
          </div>
        </div>
      </footer>

      {/* Templates Gallery Quick Modal */}
      {templatesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setTemplatesModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Selvix AI Builder Starter Templates
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick any starter template to sign up and customize immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplatesModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                aria-label="Close templates gallery"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplatesModalOpen(false);
                    onStartWithTemplate(tpl);
                  }}
                  className="text-left rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] overflow-hidden hover:border-[#0B57D0] transition-colors cursor-pointer flex flex-col"
                >
                  <div className="aspect-[16/10] bg-gradient-to-br from-[#0B57D0]/15 to-orange-500/15 overflow-hidden">
                    {tpl.previewImage ? (
                      <img
                        src={tpl.previewImage}
                        alt={tpl.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Code2 className="w-6 h-6 text-[#0B57D0]" />
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500">{tpl.category}</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{tpl.name}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {tpl.tagline}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
