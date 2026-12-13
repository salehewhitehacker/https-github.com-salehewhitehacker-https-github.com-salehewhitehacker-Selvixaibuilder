import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FileCheck2,
  KeyRound,
  Lock,
  Menu,
  ScanSearch,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type { DomainConfigDTO, SolutionPageDTO } from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';

interface FounderGuidePageProps {
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onBackHome: () => void;
  onBackToSecurity: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onOpenPricing: () => void;
  onOpenSolution: (slug: string) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

interface GuideChapter {
  id: string;
  num: string;
  title: string;
  summary: string;
  auditorsAsk: string;
  selvixStandard: string;
  keyControls: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'secrets',
    num: '01',
    title: 'Lock down secrets & API keys on the server',
    summary:
      'Credentials for Stripe, M-Pesa, Mixx by Yas, Airtel Money, Gemini, and PostgreSQL must never touch browser JavaScript bundles or public git history.',
    auditorsAsk:
      '“Can an anonymous user open DevTools Network/Sources and discover any payment secret, admin API token, or database URL?”',
    selvixStandard:
      'Selvix separates client React bundles from Express /api/* backend routes. Sensitive credentials stay exclusively inside server environment stores and encrypted vault configs.',
    keyControls: [
      'Prefix public browser keys only; isolate private API keys in server process.env',
      'Mask bearer tokens and authorization headers from application logs',
      'Automated pre-publish scan blocks builds containing leaked private keys',
    ],
    icon: Lock,
  },
  {
    id: 'rbac',
    num: '02',
    title: 'Verify row-level ownership & RBAC on every mutation',
    summary:
      'Client-side UI hiding is never security. Every read, update, and delete endpoint must verify who is calling and whether they own the target record or hold the workspace role.',
    auditorsAsk:
      '“If a logged-in user swaps another customer’s projectId or invoiceId in a fetch request, does your API reject it with 403?”',
    selvixStandard:
      'Generated backends enforce session token validation, parameterized PostgreSQL queries, and server-side ownership or organization RBAC checks before executing mutations.',
    keyControls: [
      'Authenticate caller identity via verified session middleware on every protected route',
      'Scope all SQL WHERE clauses by authenticated user_id or workspace_id',
      'Separate admin, editor, and viewer permissions with least-privilege defaults',
    ],
    icon: Users,
  },
  {
    id: 'oauth',
    num: '03',
    title: 'Harden OAuth callbacks, origins & CSRF protection',
    summary:
      'Misconfigured OAuth redirect URIs or wildcard origin policies allow session hijacking and account takeover during sign-in.',
    auditorsAsk:
      '“Are OAuth origin and callback URLs pinned strictly to verified domains, and how do you protect state transitions against CSRF?”',
    selvixStandard:
      'Selvix pins authorized JavaScript origins and OAuth callback endpoints per environment, validates cryptographic state tokens, and enforces SameSite & HTTPS-only cookies.',
    keyControls: [
      'Maintain explicit allowlists for every preview and production domain',
      'Bind OAuth authorization requests with single-use state verification',
      'Enforce automatic HTTPS/TLS certificates across custom domains',
    ],
    icon: KeyRound,
  },
  {
    id: 'scanning',
    num: '04',
    title: 'Run continuous pre-publish & dependency security checks',
    summary:
      'Fast product iteration should never introduce silent SQL injection vectors, outdated packages, or accidentally exposed admin routes.',
    auditorsAsk:
      '“Do you run automated security and static type checks before changes reach customers in production?”',
    selvixStandard:
      'Whenever you prepare to publish on Selvix, automated scanners audit TypeScript types, auth coverage, bundle secrets, and database rules — with 0-credit Auto-Fix repair.',
    keyControls: [
      'Pre-publish safety gate validates auth guards and SQL parameterization',
      'Workspace administrators can block publishing until critical checks resolve',
      'Instant 0-credit Auto-Fix remediation speeds up safe releases',
    ],
    icon: ScanSearch,
  },
  {
    id: 'resilience',
    num: '05',
    title: 'Isolate tenant data & enable one-click rollback',
    summary:
      'Enterprise buyers expect predictable data residency, clean tenant boundaries, encrypted storage at rest, and fast recovery from bad deployments.',
    auditorsAsk:
      '“How is customer data separated across tenants, encrypted at rest, and restored if a faulty deploy breaks production?”',
    selvixStandard:
      'Selvix stores workspace records in encrypted Cloud SQL databases, keeps project snapshots versioned, and provides One-Click Undo rollback alongside full ZIP source export.',
    keyControls: [
      'Logical tenant isolation enforced at both API and PostgreSQL query layers',
      'Versioned project checkpoints for instant zero-downtime rollback',
      'Full source code ownership with zero vendor lock-in',
    ],
    icon: Database,
  },
  {
    id: 'diligence',
    num: '06',
    title: 'Package audit-ready answers for investors & CISOs',
    summary:
      'Closing seed rounds or B2B contracts goes much faster when your security architecture, subprocessors, and compliance posture are documented upfront.',
    auditorsAsk:
      '“Can you share your subprocessor list, encryption overview, vulnerability disclosure channel, and privacy/terms policies today?”',
    selvixStandard:
      'Selvix gives founders clean Trust Center documentation, Privacy & Terms pages, AIUC-1 / SOC 2 Type II / ISO 27001 aligned controls, and direct vulnerability routing.',
    keyControls: [
      'Transparent subprocessor disclosure covering compute, auth, and payment rails',
      'Zero model-training default for Business and Enterprise organizations',
      'Published Privacy Policy, Terms of Service, and responsible disclosure inbox',
    ],
    icon: FileCheck2,
  },
];

const DILIGENCE_CHECKLIST_ITEMS = [
  { id: 'chk-secrets', label: 'Private API & payment keys verified exclusively on /api/* server routes' },
  { id: 'chk-rbac', label: 'Session auth & owner/workspace checks active on all write endpoints' },
  { id: 'chk-oauth', label: 'Google / GitHub OAuth origins & callback URLs locked to production domain' },
  { id: 'chk-scans', label: 'Automated pre-publish security scan passed with zero unresolved critical alerts' },
  { id: 'chk-ssl', label: 'Custom domain bound with active HTTPS / Auto SSL & security headers' },
  { id: 'chk-legal', label: 'Privacy Policy, Terms of Service, and support contact published' },
];

const INVESTOR_QA = [
  {
    q: 'Who has access to our customer production databases?',
    a: 'Only authenticated endpoints within your application and authorized administrators within your workspace. Automated platform runners never expose raw tenant rows to third parties, and database traffic is encrypted over TLS.',
  },
  {
    q: 'Are our codebases and end-user prompts used to train public AI models?',
    a: 'No. Business and Enterprise workspace artifacts stay completely excluded from AI model training automatically, and Free/Pro creators can opt out directly in workspace privacy controls.',
  },
  {
    q: 'How do you handle PCI compliance for Stripe, PayPal, and Mobile Money?',
    a: 'Selvix apps never store raw credit card PAN/CVV numbers or Mobile Money PINs in application tables. Checkouts delegate card tokenization and STK pushes directly to licensed payment processors over signed server requests.',
  },
  {
    q: 'What happens if our startup moves to our own DevOps cluster later?',
    a: 'You own 100% of your generated React, TypeScript, and Express code. Export a clean ZIP archive anytime or deploy using Docker / Node directly on your own infrastructure with zero runtime lock-in.',
  },
  {
    q: 'How quickly can we recover if a release introduces a bug?',
    a: 'Every prompt iteration saves a restore point inside your workspace. You can roll back to any prior verified working snapshot in one click without writing manual git revert commands.',
  },
];

export const FounderGuidePage: React.FC<FounderGuidePageProps> = ({
  domainConfig,
  solutionsPages,
  isAuthenticated,
  onBackHome,
  onBackToSecurity,
  onOpenAuth,
  onStartWithPrompt,
  onOpenPricing,
  onOpenSolution,
  onOpenLegal,
}) => {
  const [checkedControls, setCheckedControls] = useState<Record<string, boolean>>({
    'chk-secrets': true,
    'chk-rbac': true,
  });
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);
  const [solutionsMenuOpen, setSolutionsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedDrawerSolutions, setExpandedDrawerSolutions] = useState(false);
  const [bottomPrompt, setBottomPrompt] = useState('');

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

  const verifiedCount = useMemo(
    () => DILIGENCE_CHECKLIST_ITEMS.filter((item) => checkedControls[item.id]).length,
    [checkedControls]
  );

  const toggleControl = (id: string) => {
    setCheckedControls((prev) => ({ ...prev, [id]: !prev[id] }));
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
    <div className="min-h-screen w-full bg-[#FAF9F6] text-slate-900 overflow-x-hidden selection:bg-[#0B57D0]/15 selection:text-[#0B1F4A]">
      {/* Sticky Top Bar (Strict 3-Zone Contract) */}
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

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-slate-600">
            <button
              type="button"
              onClick={onBackToSecurity}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Security</span>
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

            <button
              type="button"
              onClick={onOpenPricing}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>

            <a
              href="#chapters"
              className="text-slate-950 font-semibold whitespace-nowrap shrink-0"
            >
              Founder Guide
            </a>

            <a
              href="#readiness-checklist"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Checklist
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
              onClick={() => onOpenAuth('signup')}
              className="h-9 px-4 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open workspace' : 'Get started'}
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

      {/* Mobile / Full-Screen Drawer */}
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
            aria-label="Founder guide navigation menu"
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

            <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 max-w-3xl w-full mx-auto divide-y divide-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onBackToSecurity();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-[#0B57D0] cursor-pointer"
              >
                <span>Back to Security Overview</span>
                <ChevronRight className="w-4 h-4 text-[#0B57D0]" />
              </button>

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

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPricing();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 cursor-pointer"
              >
                <span>Pricing</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <a
                href="#readiness-checklist"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
              >
                <span>Due Diligence Checklist</span>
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
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('signup');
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

      {/* EDITORIAL HERO SECTION */}
      <section className="relative pt-12 pb-14 px-4 sm:px-8 overflow-hidden border-b border-slate-200/75 bg-white">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-65"
          style={{
            background:
              'radial-gradient(65% 80% at 50% 0%, rgba(11, 87, 208, 0.09) 0%, rgba(236, 72, 153, 0.04) 50%, rgba(255, 255, 255, 0) 85%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
            <button
              type="button"
              onClick={onBackToSecurity}
              className="inline-flex items-center gap-1.5 text-[#0B57D0] font-semibold hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Security at Selvix</span>
            </button>
            <span aria-hidden="true">/</span>
            <span>Founder&apos;s Guide to Secure Shipping</span>
            <span aria-hidden="true">·</span>
            <span>Technical Due Diligence Playbook</span>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold tracking-tight text-slate-950 max-w-3xl"
            style={{ fontSize: 'clamp(2.15rem, 5vw, 3.6rem)', textWrap: 'balance' }}
          >
            Founder&apos;s Guide to Secure Shipping
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed"
          >
            Everything founders and technical leads need to pass investor technical due diligence, win enterprise security reviews, and safeguard customer data without slowing down product launches.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <a
              href="#readiness-checklist"
              className="h-11 px-6 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors"
            >
              <span>Run readiness checklist</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="h-11 px-6 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Trust &amp; Privacy docs</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </motion.div>
        </div>
      </section>

      {/* MAIN CHAPTERS + STICKY TABLE OF CONTENTS */}
      <section id="chapters" className="py-14 px-4 sm:px-8 max-w-6xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-10 items-start">
          {/* Left Sticky Outline (Desktop) */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24 space-y-6">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-950">
                <ShieldCheck className="w-4 h-4 text-[#0B57D0]" />
                <span>In this guide</span>
              </div>
              <nav className="space-y-1">
                {GUIDE_CHAPTERS.map((chap) => (
                  <a
                    key={chap.id}
                    href={`#chapter-${chap.id}`}
                    className="flex items-start gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-[#0B57D0] transition-colors"
                  >
                    <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums shrink-0 mt-0.5">
                      {chap.num}
                    </span>
                    <span className="leading-snug">{chap.title}</span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-950">
                <Server className="w-4 h-4 text-[#0B57D0]" />
                <span>Audit readiness score</span>
              </div>
              <div className="text-2xl font-display font-bold text-slate-950 tabular-nums">
                {verifiedCount} / {DILIGENCE_CHECKLIST_ITEMS.length} verified
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  className="h-full bg-[#0B57D0] rounded-full"
                  initial={false}
                  animate={{
                    width: `${(verifiedCount / DILIGENCE_CHECKLIST_ITEMS.length) * 100}%`,
                  }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <a
                href="#readiness-checklist"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B57D0] hover:underline pt-1"
              >
                <span>Review checklist items</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </aside>

          {/* Right Detailed Chapters Stream */}
          <div className="lg:col-span-8 space-y-6">
            {GUIDE_CHAPTERS.map((chap, idx) => {
              const Icon = chap.icon;
              return (
                <motion.article
                  id={`chapter-${chap.id}`}
                  key={chap.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                  className="scroll-mt-24 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs space-y-5"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-11 h-11 rounded-2xl bg-[#0B57D0]/[0.08] text-[#0B57D0] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-mono font-semibold text-[#0B57D0] tabular-nums">
                        {chap.num}. Security Principle
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                        {chap.title}
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                    {chap.summary}
                  </p>

                  <div className="grid sm:grid-cols-2 gap-4 pt-1">
                    <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200/80 p-4 space-y-1.5">
                      <div className="text-xs font-bold text-slate-900">What investors ask</div>
                      <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed italic">
                        {chap.auditorsAsk}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#0B57D0]/[0.04] border border-[#0B57D0]/15 p-4 space-y-1.5">
                      <div className="text-xs font-bold text-[#0B1F4A]">
                        How Selvix solves this
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        {chap.selvixStandard}
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-slate-100 text-xs sm:text-[13px] text-slate-700">
                    {chap.keyControls.map((ctrl) => (
                      <li key={ctrl} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                        <span>{ctrl}</span>
                      </li>
                    ))}
                  </ul>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE PRE-FUNDRAISE DUE DILIGENCE CHECKLIST */}
      <section
        id="readiness-checklist"
        className="py-12 px-4 sm:px-8 max-w-4xl mx-auto space-y-6"
      >
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-9 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-slate-950">
                Pre-Fundraise Readiness Checklist
              </h2>
              <p className="text-sm text-slate-600">
                Verify these six production controls before sending access to enterprise buyers or investors.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="font-display text-2xl font-bold text-[#0B57D0] tabular-nums">
                {verifiedCount} of {DILIGENCE_CHECKLIST_ITEMS.length}
              </div>
              <div className="text-xs text-slate-500">Controls confirmed</div>
            </div>
          </div>

          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <motion.div
              className="h-full bg-[#0B57D0] rounded-full"
              initial={false}
              animate={{
                width: `${(verifiedCount / DILIGENCE_CHECKLIST_ITEMS.length) * 100}%`,
              }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          <div className="space-y-2.5">
            {DILIGENCE_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(checkedControls[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleControl(item.id)}
                  className={`w-full flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    checked
                      ? 'border-[#0B57D0]/35 bg-[#0B57D0]/[0.03]'
                      : 'border-slate-200/80 bg-[#FAF9F6] hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#0B57D0] border-[#0B57D0] text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span
                    className={`text-sm font-medium ${
                      checked ? 'text-slate-950' : 'text-slate-700'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* INVESTOR TECHNICAL DUE DILIGENCE Q&A */}
      <section className="py-10 pb-20 px-4 sm:px-8 max-w-4xl mx-auto space-y-6">
        <div className="space-y-2">
          <h2
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Common investor due-diligence questions
          </h2>
          <p className="text-sm text-slate-600">
            Clear answers you can reference directly when completing enterprise vendor questionnaires.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 shadow-xs overflow-hidden">
          {INVESTOR_QA.map((item, idx) => {
            const isOpen = openQaIdx === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenQaIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/75 transition-colors cursor-pointer"
                >
                  <span className="font-display text-sm sm:text-base font-semibold text-slate-950">
                    {item.q}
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
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* BOTTOM RADIANT CONVERSION SECTION */}
      <section className="relative bg-[#05070D] text-white pt-20 pb-24 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[-12%] h-[85%] blur-[80px] opacity-90"
          style={{
            background:
              'radial-gradient(75% 75% at 50% 95%, rgba(249, 115, 22, 0.90) 0%, rgba(236, 72, 153, 0.78) 40%, rgba(37, 137, 255, 0.72) 72%, transparent 94%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6">
          <h2
            className="font-display font-bold tracking-tight leading-tight"
            style={{ fontSize: 'clamp(1.85rem, 4.5vw, 3rem)', textWrap: 'balance' }}
          >
            Build your audit-ready product today
          </h2>

          <form
            onSubmit={handleBottomSubmit}
            className="rounded-3xl bg-white/95 text-slate-900 p-4 sm:p-5 shadow-2xl text-left space-y-3"
          >
            <textarea
              rows={2}
              value={bottomPrompt}
              onChange={(e) => setBottomPrompt(e.target.value)}
              placeholder="Describe the application you want to build securely..."
              className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Sparkles className="w-3.5 h-3.5 text-[#0B57D0]" />
                <span>Server-side secrets, RBAC, and pre-publish scans included</span>
              </span>
              <button
                type="submit"
                className="w-10 h-10 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Start building"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="bg-[#05070D] text-slate-300 border-t border-white/10 pt-12 pb-10 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto space-y-8">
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
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
              <button type="button" onClick={onBackToSecurity} className="hover:text-white cursor-pointer">
                Security Overview
              </button>
              <button type="button" onClick={onOpenPricing} className="hover:text-white cursor-pointer">
                Pricing
              </button>
              <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-white cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-white cursor-pointer">
                Terms of Service
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>© {new Date().getFullYear()} Selvix AI Builder · {domainConfig.studioDomain}</div>
            <LanguageSelector variant="footer" />
          </div>
        </div>
      </footer>
    </div>
  );
};
