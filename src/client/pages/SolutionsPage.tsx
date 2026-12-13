import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Database,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Menu,
  Mic,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type {
  DomainConfigDTO,
  SolutionMockupVariant,
  SolutionPageDTO,
  SolutionShowcaseCardDTO,
} from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { BrandMarkSvg } from '../components/BrandMarkSvg.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { submitPublicDemoRequest } from '../services/adminApi.ts';

interface SolutionsPageProps {
  slug: string;
  solutionsPages: SolutionPageDTO[];
  domainConfig: DomainConfigDTO;
  isAuthenticated: boolean;
  onSelectSolution: (slug: string) => void;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  onOpenIntegrations?: () => void;
  onOpenPricing?: () => void;
  onOpenSecurity?: () => void;
}

const HUB_CONNECTOR_RINGS: Array<Array<{ id: string; name: string }>> = [
  [
    { id: 'google', name: 'Google' },
    { id: 'slack', name: 'Slack' },
    { id: 'notion', name: 'Notion' },
    { id: 'google_calendar', name: 'Google Calendar' },
    { id: 'shopify', name: 'Shopify' },
  ],
  [
    { id: 'figma', name: 'Figma' },
    { id: 'github', name: 'GitHub' },
    { id: 'CENTER_LOGO', name: 'Selvix AI Builder' },
    { id: 'supabase', name: 'Supabase' },
    { id: 'stripe', name: 'Stripe' },
  ],
  [
    { id: 'openai', name: 'OpenAI' },
    { id: 'gmail', name: 'Gmail' },
    { id: 'google_drive', name: 'Google Drive' },
    { id: 'google_sheets', name: 'Google Sheets' },
    { id: 'azampay', name: 'AzamPay' },
  ],
];

const ShowcaseMockupPreview: React.FC<{
  variant?: SolutionMockupVariant;
  title: string;
}> = ({ variant = 'renewal-radar', title }) => {
  if (variant === 'feedback-hub') {
    return (
      <div className="bg-white dark:bg-[#0B1222] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200/90 dark:border-white/10 overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px] bg-slate-50/80 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <BrandLogo size={16} />
            <span>Preview · Feedback hub</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/15 text-[10px] font-medium">
              Share
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#0B57D0] text-white text-[10px] font-semibold">
              Publish
            </span>
          </div>
        </div>
        <div className="p-4 sm:p-5 grid md:grid-cols-12 gap-4">
          <div className="md:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">Requests · 64 open</span>
              <span className="text-[11px] text-slate-500">Ranked by revenue</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/10 text-[11px]">
              {[
                { name: 'Proof of delivery photos', rev: '$1.2M', status: 'Planned', bar: 'w-20' },
                { name: 'Route re-planning mid-shift', rev: '$860,000', status: 'Under review', bar: 'w-14' },
                { name: 'Offline field capture mode', rev: '$640,000', status: 'Under review', bar: 'w-11' },
                { name: 'Customer SMS alerts', rev: '$410,000', status: 'Shipped', bar: 'w-8' },
              ].map((row) => (
                <div key={row.name} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{row.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`h-1.5 rounded-full bg-[#0B57D0]/80 hidden sm:block ${row.bar}`} />
                    <span className="font-semibold tabular-nums">{row.rev}</span>
                    <span className="text-[10px] text-slate-500">{row.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="md:col-span-5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 space-y-2">
            <div className="text-[10px] font-semibold text-[#0B57D0]">Most asked</div>
            <div className="text-xs font-bold">Proof of delivery photos</div>
            <div className="text-lg font-bold tabular-nums">$1.2M <span className="text-[11px] font-normal text-slate-500">from 14 accounts</span></div>
            <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
              <div className="flex justify-between"><span>Redwing Parcels</span><span className="tabular-nums font-medium">$410,000</span></div>
              <div className="flex justify-between"><span>Brightwater Foods</span><span className="tabular-nums font-medium">$280,000</span></div>
              <div className="flex justify-between"><span>Polarfield</span><span className="tabular-nums font-medium">$190,000</span></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'design-system') {
    return (
      <div className="bg-white dark:bg-[#0B1222] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200/90 dark:border-white/10 overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px] bg-slate-50/80 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2 font-semibold">
            <BrandLogo size={16} />
            <span>Preview · Design system</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-md bg-[#0B57D0] text-white text-[10px] font-semibold">
            Copy code
          </span>
        </div>
        <div className="p-4 sm:p-5 grid sm:grid-cols-12 gap-4">
          <div className="sm:col-span-4 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b sm:border-b-0 sm:border-r border-slate-100 dark:border-white/10 pb-3 sm:pb-0 sm:pr-3">
            <div className="font-bold text-slate-900 dark:text-white mb-1.5">Components · 6</div>
            <div className="px-2 py-1 rounded-md">Button</div>
            <div className="px-2 py-1 rounded-md bg-slate-100 dark:bg-white/10 font-semibold text-slate-900 dark:text-white">
              Status Card
            </div>
            <div className="px-2 py-1 rounded-md">Session Timer</div>
            <div className="px-2 py-1 rounded-md">Price Tag</div>
          </div>
          <div className="sm:col-span-8 grid grid-cols-3 gap-2.5 items-center">
            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
              <div className="text-[10px] text-emerald-600 font-semibold">Available</div>
              <div className="text-sm font-bold">Ready</div>
              <div className="text-[10px] text-slate-500 tabular-nums">22 kW</div>
            </div>
            <div className="rounded-xl border-2 border-[#0B57D0]/40 bg-[#0B57D0]/[0.03] p-3 space-y-2 shadow-xs">
              <div className="text-[10px] text-[#0B57D0] font-semibold">Active</div>
              <div className="text-base font-bold tabular-nums">62%</div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div className="h-full w-[62%] bg-[#0B57D0] rounded-full" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2">
              <div className="text-[10px] text-orange-600 font-semibold">Warning</div>
              <div className="text-sm font-bold">Offline</div>
              <div className="text-[10px] text-slate-500 tabular-nums">Retry</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'commerce-pos') {
    return (
      <div className="bg-white dark:bg-[#0B1222] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200/90 dark:border-white/10 overflow-hidden shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-white/10 pb-2.5">
          <span className="font-bold">Merchant Settlements · Live Store</span>
          <span className="text-[11px] font-semibold text-emerald-600 tabular-nums">+24.8% this week</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'M-Pesa / Mixx', value: 'TZS 14.2M', sub: '184 orders' },
            { label: 'Card & Stripe', value: '$6,420', sub: '48 orders' },
            { label: 'Fulfillment SLA', value: '98.4%', sub: 'Same-day dispatch' },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3 space-y-1">
              <div className="text-[10px] text-slate-500">{m.label}</div>
              <div className="text-sm sm:text-base font-bold tabular-nums">{m.value}</div>
              <div className="text-[10px] text-slate-500">{m.sub}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: Renewal radar / Ops metrics / Portal records
  return (
    <div className="bg-white dark:bg-[#0B1222] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200/90 dark:border-white/10 overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px] bg-slate-50/80 dark:bg-white/[0.02]">
        <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
          <BrandLogo size={16} />
          <span>{title || 'Renewal radar'}</span>
        </div>
        <span className="text-[10px] text-slate-500">Synced 2 min ago · Next 90 days</span>
      </div>
      <div className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <div className="text-[10px] text-slate-500">Renewing</div>
            <div className="text-lg font-bold tabular-nums">$1.42M</div>
            <div className="text-[10px] text-slate-500">8 accounts in 90d</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">At risk</div>
            <div className="text-lg font-bold tabular-nums">$210,000</div>
            <div className="text-[10px] text-rose-600 font-medium">3 accounts dropping</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">Average health</div>
            <div className="text-lg font-bold tabular-nums">74</div>
            <div className="text-[10px] text-emerald-600 font-medium">+2 pts vs last quarter</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">QBRs booked</div>
            <div className="text-lg font-bold tabular-nums">5 of 8</div>
            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 mt-1 overflow-hidden">
              <div className="h-full w-2/3 bg-[#0B57D0] rounded-full" />
            </div>
          </div>
        </div>
        <div className="grid sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 rounded-xl border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-[11px]">
            <div className="font-semibold">Renewals by status</div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-white/10">
              <span className="text-rose-600 font-medium">At risk</span>
              <span className="font-semibold">Redwing Parcels · Polarfield</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-white/10">
              <span className="text-amber-600 font-medium">Watch</span>
              <span>Ironside Haulage · Sable Logistics</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-emerald-600 font-medium">Healthy</span>
              <span>Wrenhall Group · Corbel Hire</span>
            </div>
          </div>
          <div className="sm:col-span-5 rounded-xl border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold">Redwing Parcels</span>
              <span className="text-rose-600 font-semibold">At risk</span>
            </div>
            <div className="text-[10px] text-slate-500">410 seats · renews in 12 days</div>
            <div className="text-base font-bold tabular-nums">
              268 <span className="text-[10px] text-rose-600 font-semibold">Down 34%</span>
            </div>
            <svg viewBox="0 0 180 34" className="w-full h-8 overflow-visible" aria-hidden="true">
              <path
                d="M2 6 C 40 8, 74 14, 112 20 C 138 24, 158 27, 178 30"
                fill="none"
                stroke="#E11D48"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

const HeroFlankingMiniCard: React.FC<{
  imageUrl?: string;
  brandId: string;
  brandName: string;
  lines?: 'bars' | 'grid' | 'checklist';
}> = ({ imageUrl, brandId, brandName, lines = 'bars' }) => {
  const [imgErr, setImgErr] = useState(false);

  if (imageUrl && !imgErr) {
    return (
      <div className="w-full aspect-[4/3] rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#0D1322] overflow-hidden shadow-sm">
        <img
          src={imageUrl}
          alt={brandName}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="w-full rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#0D1322] p-3 shadow-sm space-y-2.5">
      <div className="flex items-center gap-2">
        <BrandMarkSvg id={brandId} name={brandName} size={16} />
        <div className="h-2 w-12 rounded-full bg-slate-800 dark:bg-slate-200" />
      </div>
      {lines === 'grid' ? (
        <div className="grid grid-cols-5 gap-1">
          {Array.from({ length: 15 }).map((_, idx) => (
            <span
              key={idx}
              className={`h-2 rounded-xs ${
                idx % 4 === 0
                  ? 'bg-slate-700 dark:bg-slate-300'
                  : idx % 3 === 0
                  ? 'bg-slate-300 dark:bg-white/25'
                  : 'bg-slate-100 dark:bg-white/10'
              }`}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/10" />
          <div className="h-2 w-4/5 rounded-full bg-slate-100 dark:bg-white/10" />
          <div className="h-2 w-3/5 rounded-full bg-slate-200/80 dark:bg-white/15" />
        </div>
      )}
    </div>
  );
};

export const SolutionsPage: React.FC<SolutionsPageProps> = ({
  slug,
  solutionsPages,
  domainConfig,
  isAuthenticated,
  onSelectSolution,
  onBackHome,
  onOpenAuth,
  onStartWithPrompt,
  onOpenLegal,
  onOpenIntegrations,
  onOpenPricing,
  onOpenSecurity,
}) => {
  const pages = useMemo(() => {
    const active = solutionsPages.filter((p) => p.isActive);
    return active.length > 0 ? active : DEFAULT_SOLUTIONS_PAGES;
  }, [solutionsPages]);

  const currentPage = useMemo(() => {
    return pages.find((p) => p.slug === slug) ?? pages[0] ?? DEFAULT_SOLUTIONS_PAGES[0];
  }, [pages, slug]);

  const [solutionsMenuOpen, setSolutionsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [buildPromptInput, setBuildPromptInput] = useState('');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoForm, setDemoForm] = useState({
    fullName: '',
    email: '',
    company: '',
    teamSize: '10–50 people',
    notes: '',
  });
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoSubmittedMsg, setDemoSubmittedMsg] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSolutionsMenuOpen(false);
    setMobileMenuOpen(false);
  }, [currentPage.slug]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  const handleBuildPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = buildPromptInput.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(cleaned, 'build');
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    setDemoSubmitting(true);
    try {
      const res = await submitPublicDemoRequest({
        ...demoForm,
        solutionSlug: currentPage.slug,
      });
      setDemoSubmittedMsg(res.message);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Unable to send demo request.');
    } finally {
      setDemoSubmitting(false);
    }
  };

  const renderShowcaseMedia = (card: SolutionShowcaseCardDTO) => {
    if (card.imageUrl) {
      return (
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden shadow-xs aspect-[16/10]">
          <img
            src={card.imageUrl}
            alt={card.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    return <ShowcaseMockupPreview variant={card.mockupVariant} title={card.title} />;
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#05070D] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Top Bar Contract (3 Clean Zones) */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-slate-200/70 dark:border-white/10 bg-[#FAF9F6]/90 dark:bg-[#05070D]/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={28} className="shrink-0" />
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
              Selvix AI Builder
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setSolutionsMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-slate-950 dark:text-white font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-expanded={solutionsMenuOpen}
              >
                <span>Solutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${solutionsMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {solutionsMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSolutionsMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-2xl p-2 space-y-1">
                    {pages.map((p) => {
                      const active = p.slug === currentPage.slug;
                      return (
                        <button
                          key={p.slug}
                          type="button"
                          onClick={() => {
                            setSolutionsMenuOpen(false);
                            onSelectSolution(p.slug);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA]'
                              : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between gap-2">
                            <span>{p.menuLabel}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          </div>
                          {p.menuDescription && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                              {p.menuDescription}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <a
              href="#showcase"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Use cases
            </a>
            <a
              href="#connectors"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Connectors
            </a>
            {onOpenPricing && (
              <button
                type="button"
                onClick={onOpenPricing}
                className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pricing
              </button>
            )}
            {onOpenSecurity ? (
              <button
                type="button"
                onClick={onOpenSecurity}
                className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Security
              </button>
            ) : (
              <a
                href="#security"
                className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Security
              </a>
            )}
          </nav>

          {/* Zone 3: Primary CTA + Menu Button */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="navbar" />

            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-9 px-4 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentPage.primaryCtaText || 'Get started'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="w-9 h-9 rounded-full border border-slate-300/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-slate-800 dark:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
              aria-label="Open solutions navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen / Drawer Solutions Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 bg-[#FAF9F6] dark:bg-[#05070D] flex flex-col justify-between"
            role="dialog"
            aria-modal="true"
          >
            <div className="h-16 px-4 sm:px-8 border-b border-slate-200/80 dark:border-white/10 shrink-0">
              <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onBackHome}
                  className="flex items-center gap-2.5 cursor-pointer"
                >
                  <BrandLogo size={28} />
                  <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                    Selvix AI Builder
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-9 h-9 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.06] flex items-center justify-center cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 max-w-3xl w-full mx-auto space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onBackHome}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B57D0] dark:text-[#60A5FA] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Selvix AI Builder Home</span>
                </button>
                {onOpenPricing && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenPricing();
                    }}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white hover:text-[#0B57D0] cursor-pointer"
                  >
                    <span>Pricing</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
                {onOpenSecurity && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSecurity();
                    }}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white hover:text-[#0B57D0] cursor-pointer"
                  >
                    <span>Security</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">All Solutions</div>
                <div className="divide-y divide-slate-200/80 dark:divide-white/10 border-y border-slate-200/80 dark:border-white/10">
                  {pages.map((p) => {
                    const active = p.slug === currentPage.slug;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onSelectSolution(p.slug);
                        }}
                        className="w-full py-4 flex items-center justify-between text-left cursor-pointer"
                      >
                        <div>
                          <div
                            className={`text-base font-semibold ${
                              active
                                ? 'text-[#0B57D0] dark:text-[#60A5FA]'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {p.menuLabel}
                          </div>
                          {p.menuDescription && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {p.menuDescription}
                            </div>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 sm:px-8 border-t border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#070B14] shrink-0">
              <div className="max-w-3xl mx-auto grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="h-12 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('signup');
                  }}
                  className="h-12 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  {currentPage.primaryCtaText || 'Get started'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. HERO SECTION (Matching Screenshot 1) */}
      <section className="px-4 sm:px-8 pt-12 sm:pt-16 pb-14 max-w-6xl mx-auto text-center space-y-8">
        <div className="max-w-3xl mx-auto space-y-4">
          {currentPage.heroBadge && (
            <div className="inline-flex items-center px-4 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs">
              {currentPage.heroBadge}
            </div>
          )}

          <h1
            className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.06]"
            style={{ fontSize: 'clamp(2.25rem, 5vw, 4rem)', textWrap: 'balance' }}
          >
            {currentPage.heroTitle}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
            {currentPage.heroSubtitle}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {currentPage.secondaryCtaText && (
              <button
                type="button"
                onClick={() => {
                  setDemoSubmittedMsg(null);
                  setDemoError(null);
                  setDemoModalOpen(true);
                }}
                className="h-11 px-6 rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#0D1322] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentPage.secondaryCtaText}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-11 px-6 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentPage.primaryCtaText || 'Get started'}
            </button>
          </div>
        </div>

        {/* Hero Visual Showcase Row (Center Canvas + Flanking Cards) */}
        <div className="grid grid-cols-12 gap-3 sm:gap-5 items-center pt-2 max-w-5xl mx-auto">
          {/* Left Flank */}
          <div className="hidden sm:flex sm:col-span-3 flex-col gap-3">
            <HeroFlankingMiniCard
              imageUrl={currentPage.heroLeftTopImageUrl}
              brandId="supabase"
              brandName="PostgreSQL"
              lines="bars"
            />
            <HeroFlankingMiniCard
              imageUrl={currentPage.heroLeftBottomImageUrl}
              brandId="github"
              brandName="GitHub"
              lines="grid"
            />
          </div>

          {/* Center Main Hero Image / Rich Gradient Preview Card */}
          <div className="col-span-12 sm:col-span-6">
            {currentPage.heroImageUrl ? (
              <div className="rounded-3xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#0D1322] overflow-hidden shadow-[0_24px_60px_-20px_rgba(11,31,74,0.22)] aspect-[16/10]">
                <img
                  src={currentPage.heroImageUrl}
                  alt={currentPage.heroTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div
                className="relative rounded-3xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(11,31,74,0.28)] aspect-[16/10] p-4 sm:p-5 flex flex-col justify-between text-left"
                style={{
                  background:
                    'linear-gradient(135deg, #2589FF 0%, #9333EA 46%, #EC4899 72%, #F97316 100%)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/75" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/55" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/40" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-white/30" />
                    <span className="w-4 h-4 rounded-full bg-white/55" />
                    <span className="w-4 h-4 rounded-full bg-white/85" />
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2.5 my-auto py-3">
                  <div className="col-span-4 rounded-2xl bg-white/20 backdrop-blur-md border border-white/25 p-3 space-y-2">
                    <div className="h-2.5 w-3/4 rounded-full bg-white/75" />
                    <div className="h-2 w-1/2 rounded-full bg-white/45" />
                    <div className="pt-2 space-y-1.5">
                      <div className="h-5 rounded-lg bg-white/25" />
                      <div className="h-5 rounded-lg bg-white/20" />
                    </div>
                  </div>
                  <div className="col-span-4 rounded-2xl bg-white/95 text-slate-900 p-3 shadow-md space-y-2">
                    <div className="flex items-center justify-between">
                      <BrandLogo size={16} />
                      <span className="text-[9px] font-bold text-[#0B57D0]">LIVE</span>
                    </div>
                    <div className="h-2.5 w-4/5 rounded-full bg-slate-200" />
                    <div className="h-2 w-2/3 rounded-full bg-slate-100" />
                    <div className="h-8 rounded-lg bg-slate-100" />
                  </div>
                  <div className="col-span-4 rounded-2xl bg-white/20 backdrop-blur-md border border-white/25 p-3 space-y-2">
                    <div className="h-2.5 w-2/3 rounded-full bg-white/75" />
                    <div className="h-10 rounded-xl bg-white/20" />
                    <div className="h-2 w-full rounded-full bg-white/45" />
                  </div>
                </div>

                <div className="self-end w-44 rounded-xl bg-white text-slate-900 p-2.5 shadow-lg flex items-center justify-between gap-2">
                  <div className="space-y-1 flex-1">
                    <div className="h-2 w-4/5 rounded-full bg-slate-800" />
                    <div className="h-1.5 w-3/5 rounded-full bg-slate-300" />
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0B57D0] shrink-0" />
                </div>
              </div>
            )}
          </div>

          {/* Right Flank */}
          <div className="hidden sm:flex sm:col-span-3 flex-col gap-3">
            <HeroFlankingMiniCard
              imageUrl={currentPage.heroRightTopImageUrl}
              brandId="stripe"
              brandName="Stripe"
              lines="bars"
            />
            <HeroFlankingMiniCard
              imageUrl={currentPage.heroRightBottomImageUrl}
              brandId="google_sheets"
              brandName="Google Sheets"
              lines="bars"
            />
          </div>
        </div>
      </section>

      {/* 2. TRUSTED COMPANIES STRIP (Screenshot 1 Bottom) */}
      {currentPage.trustedCompanies.length > 0 && (
        <section className="px-4 sm:px-8 py-10 max-w-5xl mx-auto space-y-6">
          <h2
            className="font-display font-bold text-center text-slate-900 dark:text-white tracking-tight text-lg sm:text-xl max-w-md mx-auto"
            style={{ textWrap: 'balance' }}
          >
            {currentPage.trustedHeading}
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {currentPage.trustedCompanies.map((comp) => (
              <div
                key={comp.id}
                data-no-translate="true"
                className="h-20 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] px-4 flex items-center justify-center gap-2.5 shadow-2xs"
              >
                {comp.logoUrl ? (
                  <img
                    src={comp.logoUrl}
                    alt={comp.name}
                    referrerPolicy="no-referrer"
                    className="max-h-9 max-w-[130px] object-contain"
                  />
                ) : (
                  <>
                    {comp.glyph && <BrandMarkSvg id={comp.glyph} name={comp.name} size={22} />}
                    <span className="font-display font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100 truncate">
                      {comp.name}
                    </span>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. DEPARTMENT / USE-CASE SHOWCASE CARDS (Screenshot 2) */}
      <section id="showcase" className="px-4 sm:px-8 py-10 max-w-5xl mx-auto space-y-7">
        {currentPage.showcaseCards.map((card) => (
          <div
            key={card.id}
            className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#F3F2EE] dark:bg-[#0B1222] p-4 sm:p-8 space-y-5"
          >
            {renderShowcaseMedia(card)}

            <div className="flex flex-wrap items-end justify-between gap-4 px-1">
              <div className="space-y-1.5 max-w-2xl">
                <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {card.title}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.description}
                </p>
              </div>
              {card.promptTemplate && (
                <button
                  type="button"
                  onClick={() => onStartWithPrompt(card.promptTemplate!, 'build')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-900 dark:text-white hover:border-[#0B57D0] hover:text-[#0B57D0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Build similar app</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* 4. WORKFLOW TRIO: BUILD / RUN / GOVERN (Screenshot 3) */}
      <section className="px-4 sm:px-8 py-10 max-w-5xl mx-auto space-y-5">
        {/* Highlighted Build Card */}
        <div
          className="relative rounded-3xl overflow-hidden p-5 sm:p-8 text-white shadow-lg"
          style={
            currentPage.workflowBuildImageUrl
              ? undefined
              : {
                  background:
                    'linear-gradient(135deg, #2589FF 0%, #A855F7 44%, #EC4899 74%, #F97316 100%)',
                }
          }
        >
          {currentPage.workflowBuildImageUrl && (
            <>
              <img
                src={currentPage.workflowBuildImageUrl}
                alt={currentPage.workflowBuildTitle}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/30"
                aria-hidden="true"
              />
            </>
          )}

          <div className="relative z-10 space-y-7 max-w-2xl mx-auto">
            {/* Embedded Interactive Prompt Preview */}
            <form
              onSubmit={handleBuildPromptSubmit}
              className="rounded-2xl bg-white text-slate-900 p-4 sm:p-5 shadow-xl space-y-4"
            >
              <input
                type="text"
                value={buildPromptInput}
                onChange={(e) => setBuildPromptInput(e.target.value)}
                placeholder={currentPage.workflowBuildPromptPlaceholder || 'Ask Selvix...'}
                className="w-full bg-transparent text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-600">
                  <Plus className="w-4 h-4" />
                </span>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <span>Build</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                  <span className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-600">
                    <Mic className="w-3.5 h-3.5" />
                  </span>
                  <button
                    type="submit"
                    className="w-8 h-8 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Build with prompt"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </form>

            <div className="space-y-2 text-left">
              <h3 className="font-display text-2xl font-bold tracking-tight">
                {currentPage.workflowBuildTitle || 'Build'}
              </h3>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                {currentPage.workflowBuildDescription}
              </p>
            </div>
          </div>
        </div>

        {/* Run & Govern Cards */}
        <div className="grid md:grid-cols-2 gap-5">
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#F3F2EE] dark:bg-[#0B1222] p-6 sm:p-7 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-[#0B57D0] dark:text-[#60A5FA]">
              <Cloud className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              {currentPage.workflowRunTitle || 'Run'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {currentPage.workflowRunDescription}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#F3F2EE] dark:bg-[#0B1222] p-6 sm:p-7 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-orange-500">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              {currentPage.workflowGovernTitle || 'Govern'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {currentPage.workflowGovernDescription}
            </p>
          </div>
        </div>
      </section>

      {/* 5. DARK CONNECTORS SHOWCASE (Screenshot 4 Top) */}
      <section id="connectors" className="py-6">
        <div className="bg-[#111216] text-white py-14 sm:py-20 px-4 sm:px-8 border-y border-white/10">
          <div className="max-w-4xl mx-auto text-center space-y-8">
            {currentPage.connectorsImageUrl ? (
              <div className="max-w-2xl mx-auto rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
                <img
                  src={currentPage.connectorsImageUrl}
                  alt={currentPage.connectorsHeading}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-cover"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3.5" aria-hidden="true">
                {HUB_CONNECTOR_RINGS.map((row, rowIdx) => (
                  <div key={rowIdx} className="flex items-center justify-center gap-3 sm:gap-4">
                    {row.map((item) => {
                      if (item.id === 'CENTER_LOGO') {
                        return (
                          <div
                            key={item.id}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white flex items-center justify-center shadow-[0_0_40px_rgba(37,137,255,0.35)] mx-1"
                          >
                            <BrandLogo size={38} />
                          </div>
                        );
                      }
                      return (
                        <div
                          key={item.id}
                          className="w-11 h-11 sm:w-14 sm:h-14 rounded-full border border-white/10 bg-white/[0.06] flex items-center justify-center"
                          title={item.name}
                        >
                          <BrandMarkSvg id={item.id} name={item.name} size={22} />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-5 max-w-lg mx-auto">
              <h2
                className="font-display font-bold tracking-tight text-white text-2xl sm:text-3xl leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {currentPage.connectorsHeading}
              </h2>

              <button
                type="button"
                onClick={() => {
                  if (isAuthenticated && onOpenIntegrations) {
                    onOpenIntegrations();
                  } else {
                    onOpenAuth('signup');
                  }
                }}
                className="h-11 px-6 rounded-full bg-white text-slate-950 hover:bg-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                {currentPage.connectorsCtaText || 'Explore connectors'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. SECURITY BUILT IN SECTION (Screenshot 4 Bottom) */}
      <section id="security" className="px-4 sm:px-8 py-16 max-w-5xl mx-auto space-y-8">
        <h2
          className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-tight"
          style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
        >
          {currentPage.securityHeading}
        </h2>

        <div className="grid md:grid-cols-3 gap-5">
          {currentPage.securityItems.map((sec) => {
            const IconComp =
              sec.icon === 'shield'
                ? ShieldCheck
                : sec.icon === 'database'
                ? Database
                : sec.icon === 'key'
                ? KeyRound
                : Lock;

            return (
              <div
                key={sec.id}
                className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#F3F2EE] dark:bg-[#0B1222] p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {sec.imageUrl ? (
                    <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322]">
                      <img
                        src={sec.imageUrl}
                        alt={sec.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-amber-500">
                      <IconComp className="w-5 h-5" />
                    </div>
                  )}

                  <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    {sec.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {sec.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="bg-[#05070D] text-slate-300 border-t border-white/10 pt-12 pb-10 px-4 sm:px-8">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <BrandLogo size={28} />
              <span className="font-display font-bold text-base text-white">
                Selvix AI Builder
              </span>
            </button>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              {pages.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => onSelectSolution(p.slug)}
                  className={`hover:text-white transition-colors cursor-pointer ${
                    p.slug === currentPage.slug ? 'text-white font-semibold' : ''
                  }`}
                >
                  {p.menuLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
            <div className="flex items-center gap-4">
              <LanguageSelector variant="footer" />
              <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-white cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-white cursor-pointer">
                Terms of Service
              </button>
            </div>
            <span className="text-slate-500">
              © {new Date().getFullYear()} Selvix AI Builder · {domainConfig.studioDomain}
            </span>
          </div>
        </div>
      </footer>

      {/* BOOK A DEMO INTERACTIVE MODAL */}
      {demoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setDemoModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Book a live Selvix walkthrough
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Topic: {currentPage.menuLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Close demo dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {demoSubmittedMsg ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-3 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                  {demoSubmittedMsg}
                </p>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(false)}
                  className="px-5 py-2 rounded-full bg-[#0B1F4A] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleDemoSubmit} className="space-y-3">
                {demoError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
                    {demoError}
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={demoForm.fullName}
                    onChange={(e) => setDemoForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="e.g. Amina Hassan"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={demoForm.email}
                    onChange={(e) => setDemoForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="amina@company.co.tz"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Company
                    </label>
                    <input
                      type="text"
                      value={demoForm.company}
                      onChange={(e) => setDemoForm((p) => ({ ...p, company: e.target.value }))}
                      placeholder="Organization"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Team Size
                    </label>
                    <select
                      value={demoForm.teamSize}
                      onChange={(e) => setDemoForm((p) => ({ ...p, teamSize: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
                    >
                      <option>1–10 people</option>
                      <option>10–50 people</option>
                      <option>50–250 people</option>
                      <option>250+ enterprise</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    What would your team like to build?
                  </label>
                  <textarea
                    rows={3}
                    value={demoForm.notes}
                    onChange={(e) => setDemoForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Internal CRM, customer portal, M-Pesa storefront..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={demoSubmitting}
                  className="w-full h-11 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {demoSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Request walkthrough</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
