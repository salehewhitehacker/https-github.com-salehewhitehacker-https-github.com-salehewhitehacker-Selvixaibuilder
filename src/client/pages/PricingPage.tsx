import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Gift,
  Info,
  Lightbulb,
  Loader2,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type {
  DomainConfigDTO,
  PlanConfigDTO,
  SolutionPageDTO,
} from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { submitPublicDemoRequest } from '../services/adminApi.ts';

interface CreditTierOption {
  credits: number;
  monthlyUsd: number;
}

const DEFAULT_PRO_TIERS: CreditTierOption[] = [
  { credits: 100, monthlyUsd: 25 },
  { credits: 200, monthlyUsd: 50 },
  { credits: 400, monthlyUsd: 100 },
  { credits: 800, monthlyUsd: 200 },
  { credits: 1200, monthlyUsd: 290 },
  { credits: 2000, monthlyUsd: 450 },
  { credits: 5000, monthlyUsd: 990 },
];

const DEFAULT_BUSINESS_TIERS: CreditTierOption[] = [
  { credits: 100, monthlyUsd: 50 },
  { credits: 200, monthlyUsd: 100 },
  { credits: 400, monthlyUsd: 200 },
  { credits: 800, monthlyUsd: 400 },
  { credits: 2000, monthlyUsd: 950 },
  { credits: 5000, monthlyUsd: 2100 },
  { credits: 10000, monthlyUsd: 3900 },
];

const FAQ_ITEMS: Array<{ question: string; answer: string }> = [
  {
    question: 'What is Selvix AI Builder and how does it work?',
    answer:
      'Selvix AI Builder is an AI software engineer that helps teams and founders go from idea to full-stack web applications using natural language. Describe what you need and Selvix plans the database schema, writes modular React & TypeScript code, runs live previews, connects payments and auth, and deploys directly to custom domains.',
  },
  {
    question: 'What is a credit?',
    answer:
      'Credits power AI code generation, multi-file refactoring, security audits, and automated UI updates inside the workspace. One prompt consumes credits proportionally to the scope of edits performed — and built-in Auto-Fix error recovery is free so syntax repairs never waste your balance.',
  },
  {
    question: 'How do I use credits in Selvix AI Builder?',
    answer:
      'Simply prompt the builder in Build or Plan mode, generate components, wire backend endpoints, or iterate on designs. Your remaining monthly quota and Pay-As-You-Go top-up balance are displayed transparently in real time inside your Usage view.',
  },
  {
    question: 'Do credits expire?',
    answer:
      'Monthly credits on Pro and Business plans roll over into the following billing cycle for active subscriptions, so unused capacity stays available when launches ramp up. Pay-As-You-Go top-up packs remain in your wallet with no sudden monthly wipeout.',
  },
  {
    question: 'What happens to my credits if my subscription ends?',
    answer:
      'Your deployed projects, exported source code, and repository history remain accessible on the Free tier. Any remaining subscription rollover credits pause until you reactivate, while purchased Pay-As-You-Go balances stay linked to your account.',
  },
  {
    question: 'Are credits refundable?',
    answer:
      'If you experience an accidental duplicate charge or platform-side generation failure, contact our support team within 14 days for prompt review. Auto-Fix builds and cancelled generations never deduct permanent credit allowances.',
  },
  {
    question: 'What is included in free and paid plans?',
    answer:
      'Free includes starter credits, unlimited collaborators, up to 5 *.selvix.app preview apps, Cloud SQL + RLS, and full code export. Paid Pro and Business plans add monthly credit allowances, credit rollovers, unlimited custom domains with Auto SSL, badge removal, team RBAC, SSO, and priority support.',
  },
  {
    question: 'How do I buy credits for a team, class, or community?',
    answer:
      'Start a Pro or Business workspace and allocate per-member credit limits to unlimited collaborators with no per-seat fee. You can also top up instantly starting from TZS 2,000 ($1) via M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, Stripe, or PayPal.',
  },
  {
    question: 'Do you charge per seat or per user?',
    answer:
      'No — Selvix AI Builder includes unlimited collaborators across Free, Pro, Business, and Enterprise plans. You only pay for the shared AI credit capacity your organization needs, with optional per-member credit caps on Pro and above.',
  },
  {
    question: 'How much does it cost to run my app on Selvix?',
    answer:
      'Live preview hosting on *.selvix.app subdomains and managed custom domain SSL certificates are included at no extra hosting markup on paid plans. High-volume enterprise workloads scale transparently based on traffic and compute SLA.',
  },
];

interface PricingPageProps {
  domainConfig: DomainConfigDTO;
  plansCatalog?: PlanConfigDTO[];
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onSelectPlanCheckout: (planId: string, billingCycle: 'monthly' | 'annual', credits?: number) => void;
  onOpenSolution: (slug: string) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  onOpenSecurity?: () => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  domainConfig,
  plansCatalog,
  solutionsPages,
  isAuthenticated,
  onBackHome,
  onOpenAuth,
  onSelectPlanCheckout,
  onOpenSolution,
  onOpenLegal,
  onOpenSecurity,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [proTierIdx, setProTierIdx] = useState(0);
  const [bizTierIdx, setBizTierIdx] = useState(0);
  const [expandedGrants, setExpandedGrants] = useState<Record<string, boolean>>({});
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [infoTip, setInfoTip] = useState<string | null>(null);

  const [solutionsMenuOpen, setSolutionsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedDrawerSolutions, setExpandedDrawerSolutions] = useState(false);

  // Program Info Modal (Students / Kids)
  const [programModal, setProgramModal] = useState<'students' | 'kids' | null>(null);

  // Demo / Contact Sales Modal (Enterprise / Universities)
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoTopic, setDemoTopic] = useState<'Enterprise' | 'Universities'>('Enterprise');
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
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const activeSolutionItems = useMemo(() => {
    const active = (solutionsPages ?? []).filter((p) => p.isActive);
    return active.length > 0 ? active : DEFAULT_SOLUTIONS_PAGES;
  }, [solutionsPages]);

  const planById = useMemo(() => {
    const map = new Map<string, PlanConfigDTO>();
    for (const p of plansCatalog ?? []) {
      map.set(p.id, p);
      map.set(p.id.toLowerCase().replace(/[^a-z0-9]+/g, '_'), p);
    }
    return map;
  }, [plansCatalog]);

  const freePlan = planById.get('free');
  const proPlan = planById.get('pro');
  const bizPlan = planById.get('business');
  const enterprisePlan = planById.get('enterprise');

  const proTiers =
    proPlan?.tiers && proPlan.tiers.length > 0 ? proPlan.tiers : DEFAULT_PRO_TIERS;
  const bizTiers =
    bizPlan?.tiers && bizPlan.tiers.length > 0 ? bizPlan.tiers : DEFAULT_BUSINESS_TIERS;

  const proSelected = proTiers[proTierIdx] ?? proTiers[0];
  const bizSelected = bizTiers[bizTierIdx] ?? bizTiers[0];

  const computeEffectiveMonthly = (monthlyUsd: number) =>
    billingCycle === 'annual' ? Math.round(monthlyUsd * 0.8) : monthlyUsd;

  const proPrice = computeEffectiveMonthly(proSelected.monthlyUsd);
  const bizPrice = computeEffectiveMonthly(bizSelected.monthlyUsd);

  const toggleGrants = (key: string) => {
    setExpandedGrants((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openDemoModal = (topic: 'Enterprise' | 'Universities') => {
    setDemoTopic(topic);
    setDemoSubmittedMsg(null);
    setDemoError(null);
    setDemoModalOpen(true);
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    setDemoSubmitting(true);
    try {
      const res = await submitPublicDemoRequest({
        ...demoForm,
        solutionSlug: demoTopic === 'Universities' ? 'pricing-universities' : 'pricing-enterprise',
      });
      setDemoSubmittedMsg(res.message);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Unable to send request.');
    } finally {
      setDemoSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] text-slate-900 overflow-x-hidden selection:bg-[#0B57D0]/15 selection:text-[#0B1F4A]">
      {/* Sticky Top Navigation Bar (Strict Light Mode + 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-slate-200/80 bg-[#FAF9F6]/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={28} className="shrink-0" />
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
              Selvix AI Builder
            </span>
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-slate-600">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setSolutionsMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-expanded={solutionsMenuOpen}
              >
                <span>Solutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    solutionsMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {solutionsMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSolutionsMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
                    {activeSolutionItems.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setSolutionsMenuOpen(false);
                          onOpenSolution(item.slug);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 flex items-center justify-between gap-2">
                          <span>{item.menuLabel}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        {item.menuDescription && (
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {item.menuDescription}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <a
              href="#plans-grid"
              className="text-slate-950 font-semibold whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#programs"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Education
            </a>
            {onOpenSecurity && (
              <button
                type="button"
                onClick={onOpenSecurity}
                className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Security
              </button>
            )}
            <a
              href="#faq"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          {/* Zone 3: Primary CTA + Menu Drawer Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="navbar" />

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Log in
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                isAuthenticated ? onSelectPlanCheckout('Pro', billingCycle, proSelected.credits) : onOpenAuth('signup')
              }
              className="h-9 px-4 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open billing' : 'Get started'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="w-9 h-9 rounded-full border border-slate-300/90 bg-white text-slate-800 flex items-center justify-center hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Light-Mode Full-Screen / Drawer Navigation Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 bg-[#FAF9F6] text-slate-900 flex flex-col justify-between"
            role="dialog"
            aria-modal="true"
            aria-label="Pricing navigation menu"
          >
            <div className="h-16 px-4 sm:px-8 border-b border-slate-200/80 shrink-0">
              <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackHome();
                  }}
                  className="flex items-center gap-2.5 cursor-pointer"
                >
                  <BrandLogo size={28} />
                  <span className="font-display text-base font-bold text-slate-950">
                    Selvix AI Builder
                  </span>
                </button>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      isAuthenticated
                        ? onSelectPlanCheckout('Pro', billingCycle, proSelected.credits)
                        : onOpenAuth('signup');
                    }}
                    className="h-9 px-4 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {isAuthenticated ? 'Open billing' : 'Get started'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-9 h-9 rounded-full border border-slate-300 bg-white text-slate-800 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 max-w-3xl w-full mx-auto divide-y divide-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onBackHome();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 cursor-pointer"
              >
                <span>Home</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() => setExpandedDrawerSolutions((v) => !v)}
                  className="w-full flex items-center justify-between py-1 text-lg font-semibold text-slate-900 cursor-pointer"
                >
                  <span>Solutions</span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-500 transition-transform ${
                      expandedDrawerSolutions ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {expandedDrawerSolutions && (
                  <div className="mt-2.5 pl-3 space-y-2 border-l border-slate-200">
                    {activeSolutionItems.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenSolution(item.slug);
                        }}
                        className="block w-full text-left py-1.5 text-sm text-slate-600 hover:text-[#0B57D0] cursor-pointer"
                      >
                        {item.menuLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <a
                href="#plans-grid"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-[#0B57D0]"
              >
                <span>Pricing</span>
                <ChevronRight className="w-4 h-4 text-[#0B57D0]" />
              </a>

              <a
                href="#programs"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
              >
                <span>Students &amp; Universities</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>

              {onOpenSecurity ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSecurity();
                  }}
                  className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 cursor-pointer"
                >
                  <span>Security &amp; Trust</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              ) : (
                <a
                  href="#security"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
                >
                  <span>Security &amp; Trust</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </a>
              )}

              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
              >
                <span>Frequently Asked Questions</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>
            </div>

            <div className="p-4 sm:px-8 border-t border-slate-200/80 bg-white shrink-0">
              <div className="max-w-3xl mx-auto grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="h-12 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  {isAuthenticated ? 'Dashboard' : 'Log in'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    isAuthenticated
                      ? onSelectPlanCheckout('Pro', billingCycle, proSelected.credits)
                      : onOpenAuth('signup');
                  }}
                  className="h-12 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-sm font-semibold cursor-pointer"
                >
                  Get started
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO SECTION (Bright Editorial White / Warm Canvas) */}
      <section className="relative pt-14 pb-10 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[340px] opacity-65"
          style={{
            background:
              'radial-gradient(60% 80% at 50% 0%, rgba(11, 87, 208, 0.10) 0%, rgba(236, 72, 153, 0.05) 45%, rgba(250, 249, 246, 0) 80%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-3xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center justify-center gap-3">
            <BrandLogo size={40} className="shrink-0" />
            <h1
              className="font-display font-bold tracking-tight text-slate-950"
              style={{ fontSize: 'clamp(2.2rem, 5vw, 3.4rem)', textWrap: 'balance' }}
            >
              Pricing
            </h1>
          </div>

          <p className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto leading-relaxed">
            Start for free. Upgrade to get the capacity that exactly matches your team&apos;s needs.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="pt-2 flex flex-col items-center gap-3">
            <div
              className="inline-flex items-center p-1 rounded-full bg-white border border-slate-200/90 shadow-xs"
              role="group"
              aria-label="Billing frequency"
            >
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-[#0B1F4A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                  billingCycle === 'annual'
                    ? 'bg-[#0B1F4A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span>Yearly</span>
                <span
                  className={
                    billingCycle === 'annual' ? 'text-sky-300' : 'text-[#0B57D0]'
                  }
                >
                  2 months free
                </span>
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Need instant credits only? Pay-As-You-Go top-ups start at{' '}
              <span className="font-semibold text-slate-800">TZS 2,000 ($1)</span> via M-Pesa,
              Mixx by Yas, Airtel Money, Stripe, and PayPal.
            </p>
          </div>
        </div>
      </section>

      {/* MAIN 4-TIER PRICING CARDS GRID */}
      <section id="plans-grid" className="py-4 pb-16 px-4 sm:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
          {/* 1. FREE CARD */}
          <article className="rounded-3xl border border-slate-200/90 bg-white shadow-xs flex flex-col overflow-hidden">
            <div className="p-6 sm:p-7 border-b border-slate-100 space-y-5">
              <div className="space-y-1.5 min-h-[74px]">
                <h2 className="font-display text-xl font-bold text-slate-950">
                  {freePlan?.name || 'Free'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {freePlan?.subtitle || 'Discover what Selvix AI Builder can do for you'}
                </p>
              </div>

              <div className="flex items-baseline gap-1.5 tabular-nums min-h-[48px]">
                <span className="font-display text-4xl font-bold text-slate-950">$0</span>
                <span className="text-sm text-slate-500">/ month</span>
              </div>

              <div className="pt-1">
                <div className="h-[42px]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onSelectPlanCheckout('Free', billingCycle, 30)}
                  className="mt-3 w-full h-11 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Get started
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-7 flex-1 space-y-5 text-sm text-slate-700">
              <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>No credit card needed</span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => toggleGrants('free')}
                    className="flex items-center gap-2.5 text-slate-700 hover:text-[#0B57D0] transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Free grants</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        expandedGrants.free ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expandedGrants.free && (
                    <p className="mt-2 pl-6.5 text-xs text-slate-500 leading-relaxed">
                      Includes 30 starter credits on signup, free Auto-Fix error recovery, and access to community hackathons.
                    </p>
                  )}
                </div>
              </div>

              <ul className="space-y-3 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Unlimited collaborators</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>5 *.{domainConfig.publishDomain} apps</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span className="inline-flex items-center gap-1.5">
                    Invite-only publishing
                    <button
                      type="button"
                      onClick={() =>
                        setInfoTip(
                          infoTip === 'invite'
                            ? null
                            : 'Share live preview URLs privately with invited teammates before going public.'
                        )
                      }
                      aria-label="About invite-only publishing"
                      className="text-slate-400 hover:text-[#0B57D0] cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Cloud SQL &amp; RLS</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Community support</span>
                </li>
              </ul>

              {infoTip && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {infoTip}
                </div>
              )}
            </div>
          </article>

          {/* 2. PRO CARD (Highlighted Clean Light Surface) */}
          <article className="rounded-3xl border-2 border-[#0B57D0]/60 bg-white shadow-md flex flex-col overflow-hidden relative">
            <div className="p-6 sm:p-7 border-b border-slate-100 space-y-5 bg-gradient-to-b from-[#0B57D0]/[0.03] to-white">
              <div className="space-y-1.5 min-h-[74px]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-slate-950">
                    {proPlan?.name || 'Pro'}
                  </h2>
                  <span className="text-xs font-semibold text-[#0B57D0]">Most popular</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {proPlan?.subtitle ||
                    'Designed for fast-moving teams building together in real time.'}
                </p>
              </div>

              <div className="min-h-[48px]">
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-display text-4xl font-bold text-slate-950">
                    ${proPrice}
                  </span>
                  <span className="text-sm text-slate-500">/ month</span>
                </div>
                {billingCycle === 'annual' && (
                  <p className="text-[11px] text-[#0B57D0] font-medium mt-0.5 tabular-nums">
                    ${proPrice * 12} billed annually · 20% saved
                  </p>
                )}
              </div>

              <div className="pt-1 space-y-3">
                <div className="relative">
                  <select
                    aria-label="Select Pro monthly credits"
                    value={proTierIdx}
                    onChange={(e) => setProTierIdx(Number(e.target.value))}
                    className="w-full h-[42px] appearance-none rounded-xl border border-slate-300 bg-white px-3.5 pr-9 text-xs sm:text-[13px] font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 focus:border-[#0B57D0] cursor-pointer"
                  >
                    {proTiers.map((tier, idx) => (
                      <option key={tier.credits} value={idx}>
                        {tier.credits.toLocaleString()} monthly credits
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSelectPlanCheckout('Pro', billingCycle, proSelected.credits)
                  }
                  className="w-full h-11 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Get started
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-7 flex-1 space-y-5 text-sm text-slate-700">
              <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Unlimited users</span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => toggleGrants('pro')}
                    className="flex items-center gap-2.5 text-slate-700 hover:text-[#0B57D0] transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Free grants</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        expandedGrants.pro ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expandedGrants.pro && (
                    <p className="mt-2 pl-6.5 text-xs text-slate-500 leading-relaxed">
                      Up to 50% off for verified students plus bonus builder credits for early-stage East African &amp; global startups.
                    </p>
                  )}
                </div>
              </div>

              <ul className="space-y-3 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5 font-semibold text-slate-950">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Everything in Free, plus</span>
                </li>
                <li className="flex items-start gap-2.5 tabular-nums">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>{proSelected.credits.toLocaleString()} Pro credits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span className="inline-flex items-center gap-1.5">
                    Credit rollovers
                    <button
                      type="button"
                      onClick={() =>
                        setInfoTip(
                          infoTip === 'rollover'
                            ? null
                            : 'Unused monthly Pro credits automatically roll over while your subscription remains active.'
                        )
                      }
                      aria-label="About credit rollovers"
                      className="text-slate-400 hover:text-[#0B57D0] cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>On-demand credit top-ups</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Unlimited *.{domainConfig.publishDomain} domains</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Custom domains &amp; Auto SSL</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>User roles &amp; permissions</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Per-member credit limits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Remove the Selvix badge</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Email support</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Design systems</span>
                </li>
              </ul>
            </div>
          </article>

          {/* 3. BUSINESS CARD */}
          <article className="rounded-3xl border border-slate-200/90 bg-white shadow-xs flex flex-col overflow-hidden">
            <div className="p-6 sm:p-7 border-b border-slate-100 space-y-5">
              <div className="space-y-1.5 min-h-[74px]">
                <h2 className="font-display text-xl font-bold text-slate-950">
                  {bizPlan?.name || 'Business'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {bizPlan?.subtitle ||
                    'Advanced controls and power features for growing departments.'}
                </p>
              </div>

              <div className="min-h-[48px]">
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-display text-4xl font-bold text-slate-950">
                    ${bizPrice}
                  </span>
                  <span className="text-sm text-slate-500">/ month</span>
                </div>
                {billingCycle === 'annual' && (
                  <p className="text-[11px] text-[#0B57D0] font-medium mt-0.5 tabular-nums">
                    ${bizPrice * 12} billed annually · 20% saved
                  </p>
                )}
              </div>

              <div className="pt-1 space-y-3">
                <div className="relative">
                  <select
                    aria-label="Select Business monthly credits"
                    value={bizTierIdx}
                    onChange={(e) => setBizTierIdx(Number(e.target.value))}
                    className="w-full h-[42px] appearance-none rounded-xl border border-slate-300 bg-white px-3.5 pr-9 text-xs sm:text-[13px] font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 focus:border-[#0B57D0] cursor-pointer"
                  >
                    {bizTiers.map((tier, idx) => (
                      <option key={tier.credits} value={idx}>
                        {tier.credits.toLocaleString()} monthly credits
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSelectPlanCheckout('Business', billingCycle, bizSelected.credits)
                  }
                  className="w-full h-11 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Get started
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-7 flex-1 space-y-5 text-sm text-slate-700">
              <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Unlimited users</span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => toggleGrants('business')}
                    className="flex items-center gap-2.5 text-slate-700 hover:text-[#0B57D0] transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Free grants</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        expandedGrants.business ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expandedGrants.business && (
                    <p className="mt-2 pl-6.5 text-xs text-slate-500 leading-relaxed">
                      Includes workspace migration onboarding grants and dedicated architecture review for scaling teams.
                    </p>
                  )}
                </div>
              </div>

              <ul className="space-y-3 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5 font-semibold text-slate-950">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Everything in Pro, plus</span>
                </li>
                <li className="flex items-start gap-2.5 tabular-nums">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>{bizSelected.credits.toLocaleString()} Business credits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Team workspace</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Role-based access (RBAC)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span className="inline-flex items-center gap-1.5">
                    Workspace publish
                    <button
                      type="button"
                      onClick={() =>
                        setInfoTip(
                          infoTip === 'workspace-publish'
                            ? null
                            : 'Publish internal tools privately so only verified members of your company workspace can access them.'
                        )
                      }
                      aria-label="About workspace publish"
                      className="text-slate-400 hover:text-[#0B57D0] cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>SSO</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Security center</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Design templates</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Priority support</span>
                </li>
              </ul>
            </div>
          </article>

          {/* 4. ENTERPRISE CARD */}
          <article className="rounded-3xl border border-slate-200/90 bg-white shadow-xs flex flex-col overflow-hidden">
            <div className="p-6 sm:p-7 border-b border-slate-100 space-y-5">
              <div className="space-y-1.5 min-h-[74px]">
                <h2 className="font-display text-xl font-bold text-slate-950">
                  {enterprisePlan?.name || 'Enterprise'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {enterprisePlan?.subtitle ||
                    'Built for large orgs needing flexibility, scale, and governance.'}
                </p>
              </div>

              <div className="flex items-baseline gap-1.5 min-h-[48px]">
                <span className="font-display text-3xl font-bold text-slate-950">Custom</span>
              </div>

              <div className="pt-1">
                <div className="h-[42px]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => openDemoModal('Enterprise')}
                  className="mt-3 w-full h-11 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Book a demo
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-7 flex-1 space-y-5 text-sm text-slate-700">
              <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Volume based pricing</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Unlimited users</span>
                </div>
              </div>

              <ul className="space-y-2.5 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5 font-semibold text-slate-950">
                  <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>Everything in Business, plus</span>
                </li>
                {[
                  'Directory sync (SCIM)',
                  'Audit logs',
                  'Restrict who publishes and invites',
                  'Auto-retire inactive apps',
                  'Scheduled deep security scans',
                  'Sensitive data detection and control',
                  'Advanced design systems support',
                  'Git sync data residency',
                  'Global & EU inference',
                  'GitHub Enterprise, cloud or self-hosted',
                  'Private npm registry',
                  'Named CSM, onboarding and deployment',
                  'Custom SLA',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      </section>

      {/* EDUCATION & SPECIAL PROGRAMS (Students / Universities / Kids) */}
      <section id="programs" className="py-10 px-4 sm:px-8 max-w-7xl mx-auto">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-10 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
            {/* For Students */}
            <div className="space-y-4 pt-2 md:pt-0 md:pr-6 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-slate-950">
                  <BookOpen className="w-5 h-5 text-[#0B57D0] shrink-0" />
                  <h3 className="font-display text-lg font-bold">Selvix for students</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Verify student status and get access to up to 50% off Selvix Pro.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setProgramModal('students')}
                  className="px-5 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 transition-colors cursor-pointer"
                >
                  Learn more
                </button>
              </div>
            </div>

            {/* For Universities */}
            <div className="space-y-4 pt-6 md:pt-0 md:px-6 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-slate-950">
                  <Building2 className="w-5 h-5 text-[#0B57D0] shrink-0" />
                  <h3 className="font-display text-lg font-bold">Selvix for universities</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Billing and administrative controls for universities, faculties, and colleges.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => openDemoModal('Universities')}
                  className="px-5 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 transition-colors cursor-pointer"
                >
                  Contact sales
                </button>
              </div>
            </div>

            {/* For Kids & Schools */}
            <div className="space-y-4 pt-6 md:pt-0 md:pl-6 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-slate-950">
                  <Lightbulb className="w-5 h-5 text-[#0B57D0] shrink-0" />
                  <h3 className="font-display text-lg font-bold">Selvix for schools &amp; youth</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Compliant access &amp; structured curriculum for schools, coding clubs, and bootcamps.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setProgramModal('kids')}
                  className="px-5 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 transition-colors cursor-pointer"
                >
                  Learn more
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ENTERPRISE-GRADE SECURITY & COMPLIANCE CERTIFICATIONS */}
      <section id="security" className="py-12 px-4 sm:px-8 max-w-5xl mx-auto">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-8 sm:p-10 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="space-y-5 max-w-md">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              Enterprise-grade security and compliance certifications
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every app generated on Selvix inherits row-level database security, encrypted secrets handling, and verified compliance controls.
            </p>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-900 transition-colors cursor-pointer"
            >
              <span>Visit the trust center</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            {/* SOC 2 Type II Circle */}
            <div className="w-24 h-24 rounded-full border border-slate-300 bg-[#FAF9F6] flex flex-col items-center justify-center text-center p-2">
              <span className="text-xs font-bold tracking-wide text-slate-900">SOC 2</span>
              <span className="text-[10px] font-medium tracking-wider text-slate-500 mt-0.5">
                TYPE II
              </span>
            </div>

            {/* ISO 27001 Circle */}
            <div className="w-24 h-24 rounded-full border border-slate-300 bg-[#FAF9F6] relative flex flex-col items-center justify-center text-center p-2">
              <div className="w-16 h-16 rounded-full border border-slate-200 flex flex-col items-center justify-center">
                <span className="text-sm font-extrabold tracking-tight text-slate-900">ISO</span>
                <span className="text-[10px] font-semibold text-slate-500">27001</span>
              </div>
            </div>

            {/* AIUC-1 Circle */}
            <div className="w-24 h-24 rounded-full border border-slate-300 bg-[#FAF9F6] flex flex-col items-center justify-center text-center p-2 gap-1">
              <ShieldCheck className="w-6 h-6 text-slate-700" />
              <span className="text-[10px] font-bold tracking-wider text-slate-700">AIUC-1</span>
            </div>
          </div>
        </div>
      </section>

      {/* FREQUENTLY ASKED QUESTIONS */}
      <section id="faq" className="py-12 pb-20 px-4 sm:px-8 max-w-4xl mx-auto space-y-8">
        <div className="space-y-2">
          <h2
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Frequently asked questions
          </h2>
          <p className="text-sm text-slate-600">
            Everything you need to know about Selvix AI Builder credits, subscriptions, teams, and local Mobile Money billing.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 shadow-xs overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={item.question} className="transition-colors">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <span className="font-display text-sm sm:text-base font-semibold text-slate-950">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#0B57D0]' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* CLEAN LIGHT FOOTER */}
      <footer className="bg-white border-t border-slate-200 pt-14 pb-12 px-4 sm:px-8 text-slate-700">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <BrandLogo size={30} />
              <span className="font-display font-bold text-base text-slate-950">
                Selvix AI Builder
              </span>
            </button>
            <div data-no-translate="true" className="text-xs text-slate-500 font-mono">
              {domainConfig.studioDomain} · {domainConfig.supportEmail}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <div className="font-bold text-slate-950">Product</div>
              <ul className="space-y-2 text-slate-600">
                <li>
                  <button type="button" onClick={onBackHome} className="hover:text-[#0B57D0] cursor-pointer">
                    AI App Builder
                  </button>
                </li>
                <li>
                  <a href="#plans-grid" className="hover:text-[#0B57D0]">
                    Plans &amp; Pricing
                  </a>
                </li>
                <li>
                  <a href="#programs" className="hover:text-[#0B57D0]">
                    Education Programs
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-slate-950">Solutions</div>
              <ul className="space-y-2 text-slate-600">
                {activeSolutionItems.map((item) => (
                  <li key={item.slug}>
                    <button
                      type="button"
                      onClick={() => onOpenSolution(item.slug)}
                      className="hover:text-[#0B57D0] text-left cursor-pointer"
                    >
                      {item.menuLabel}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-slate-950">Resources</div>
              <ul className="space-y-2 text-slate-600">
                <li>
                  <a href="#security" className="hover:text-[#0B57D0]">
                    Compliance &amp; Certifications
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#0B57D0]">
                    Pricing FAQ
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="hover:text-[#0B57D0] cursor-pointer"
                  >
                    Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-slate-950">Legal &amp; Support</div>
              <ul className="space-y-2 text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="hover:text-[#0B57D0] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="hover:text-[#0B57D0] cursor-pointer"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openDemoModal('Enterprise')}
                    className="hover:text-[#0B57D0] cursor-pointer"
                  >
                    Contact Sales
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>© {new Date().getFullYear()} Selvix AI Builder. Built for teams everywhere.</div>
            <LanguageSelector
              variant="compact"
              className="!bg-white !border-slate-300 !text-slate-800 hover:!bg-slate-100"
            />
          </div>
        </div>
      </footer>

      {/* STUDENT / SCHOOL PROGRAM MODAL */}
      {programModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-slate-950">
                  {programModal === 'students'
                    ? 'Selvix for Students (50% Off Pro)'
                    : 'Selvix for Schools & Youth Programs'}
                </h3>
                <p className="text-xs text-slate-500">
                  {programModal === 'students'
                    ? 'Verify with your school or university email when creating your workspace.'
                    : 'Safe, managed AI app building labs for high schools and coding bootcamps.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProgramModal(null)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200 p-4 space-y-2 text-xs text-slate-700 leading-relaxed">
              {programModal === 'students' ? (
                <>
                  <p>
                    Students and researchers receive up to 50% off Selvix Pro monthly credits, unlimited preview apps on *.{domainConfig.publishDomain}, and collaborative capstone team workspaces.
                  </p>
                  <p className="text-slate-500">
                    Sign up using your academic email or reach out to {domainConfig.supportEmail} with your student ID.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Includes guided starter templates, educator workspace supervision, centralized credit caps, and privacy-first student guardrails.
                  </p>
                  <p className="text-slate-500">
                    Request an educational cohort setup directly with our academic team.
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setProgramModal(null)}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetTopic = programModal === 'kids' ? 'Universities' : null;
                  setProgramModal(null);
                  if (targetTopic) {
                    openDemoModal('Universities');
                  } else {
                    onOpenAuth('signup');
                  }
                }}
                className="px-5 py-2 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {programModal === 'students' ? 'Claim with student signup' : 'Request school access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ENTERPRISE / UNIVERSITIES DEMO MODAL */}
      {demoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  {demoTopic === 'Universities'
                    ? 'Contact academic & institutional sales'
                    : 'Book an Enterprise walkthrough'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tell us about your team and our solution architects will configure volume pricing, SSO, and SLA terms.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {demoSubmittedMsg ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-medium text-emerald-950">{demoSubmittedMsg}</p>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(false)}
                  className="px-5 py-2 rounded-full bg-[#0B1F4A] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleDemoSubmit} className="space-y-3.5">
                {demoError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {demoError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={demoForm.fullName}
                    onChange={(e) => setDemoForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="e.g. Amina Hassan"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={demoForm.email}
                    onChange={(e) => setDemoForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="amina@company.co.tz"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      {demoTopic === 'Universities' ? 'Institution' : 'Company'}
                    </label>
                    <input
                      type="text"
                      value={demoForm.company}
                      onChange={(e) => setDemoForm((p) => ({ ...p, company: e.target.value }))}
                      placeholder={demoTopic === 'Universities' ? 'University name' : 'Organization'}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Team Size</label>
                    <select
                      value={demoForm.teamSize}
                      onChange={(e) => setDemoForm((p) => ({ ...p, teamSize: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    >
                      <option>1–10 people</option>
                      <option>10–50 people</option>
                      <option>50–250 people</option>
                      <option>250+ enterprise</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Deployment &amp; security requirements
                  </label>
                  <textarea
                    rows={3}
                    value={demoForm.notes}
                    onChange={(e) => setDemoForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Volume credits, SCIM/SSO, custom SLA, academic lab..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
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
