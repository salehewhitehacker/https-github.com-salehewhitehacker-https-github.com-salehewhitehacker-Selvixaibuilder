import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  EyeOff,
  FileCheck2,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Menu,
  ScanSearch,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type { DomainConfigDTO, SolutionPageDTO } from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { submitPublicDemoRequest } from '../services/adminApi.ts';

interface SecurityPageProps {
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onOpenPricing: () => void;
  onOpenSolution: (slug: string) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  onOpenFounderGuide: () => void;
}

const TRUST_PILLARS = [
  {
    id: 'auth',
    title: 'Zero-Trust Auth & RBAC',
    detail:
      'Scoped Google & GitHub OAuth, signed session tokens, and workspace role boundaries verified on every API route.',
    colors: ['#93C5FD', '#60A5FA'],
  },
  {
    id: 'isolation',
    title: 'Cloud SQL Row-Level Isolation',
    detail:
      'Tenant data lives inside strict per-project isolation with parameterized SQL queries and encrypted backups.',
    colors: ['#60A5FA', '#3B82F6'],
  },
  {
    id: 'scans',
    title: 'Automated Pre-Publish Scans',
    detail:
      'Automatic checks catch exposed tokens, missing access guards, and vulnerable dependencies before deployment.',
    colors: ['#3B82F6', '#0B57D0'],
  },
  {
    id: 'secrets',
    title: 'Server-Side Secrets Vault',
    detail:
      'Payment keys, database URLs, and third-party API secrets remain encrypted on the server — never inside client bundles.',
    colors: ['#1D4ED8', '#0B1F4A'],
  },
];

const TRUSTED_TEAM_CARDS = [
  {
    name: 'CRDB Bank',
    sector: 'Banking & Finance',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-0e8c1c74-5db4-41ba-9e59-3a2dd02870e1.jpg',
  },
  {
    name: 'NMB Bank',
    sector: 'Financial Services',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-7be88b3e-fd2d-4994-af2b-6fed4967981e.jpg',
  },
  {
    name: 'Vodacom',
    sector: 'Telecom & Mobile Money',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-19ab1620-f529-4c5d-b247-06c8242db5cb.jpg',
  },
  {
    name: 'Airtel',
    sector: 'Telecom & Fintech',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-b77eda02-e2f5-4949-ab1d-05eec6a2d643.jpg',
  },
  {
    name: 'Azam Group',
    sector: 'Enterprise & Logistics',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-9d2afe7d-d608-44ad-9777-48fc8927bac2.jpg',
  },
  {
    name: 'Serengeti Breweries',
    sector: 'Consumer & Supply',
    logoUrl:
      'https://cdn.phototourl.com/member/2026-12-14-4eaf6625-c783-4504-9c50-220c0ed93477.jpg',
  },
];

const LIVE_SCAN_CHECKS = [
  { label: 'Client bundle secret scan', outcome: '0 leaked keys' },
  { label: 'SQL parameterization & RLS policies', outcome: 'Verified' },
  { label: 'OAuth origin & CSRF state binding', outcome: 'Enforced' },
  { label: 'HTTPS / Auto SSL domain rules', outcome: 'Active' },
];

const SECURITY_FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'Where is customer data stored?',
    answer:
      'Customer workspaces, authentication metadata, and generated application databases are stored on managed cloud infrastructure with regional residency options and encrypted PostgreSQL persistence at rest.',
  },
  {
    question: 'Is customer data used to train AI?',
    answer:
      'No Business or Enterprise workspace code, prompts, or secrets are used to train foundation models. Free and Pro builders can also restrict model telemetry and opt out directly inside workspace privacy settings.',
  },
  {
    question: 'Is Selvix AI Builder multi-tenant, and how is customer data isolated?',
    answer:
      'Yes. Every workspace and deployed project runs with strict logical tenant isolation, owner-scoped server queries, and row-level authorization policies so one organization can never read or modify another team’s data.',
  },
  {
    question: 'Which subprocessors does Selvix use?',
    answer:
      'Selvix relies on vetted cloud compute, managed PostgreSQL hosting, Google & GitHub identity infrastructure, and regional payment processors (M-Pesa, Mixx by Yas, Airtel Money, Stripe, and PayPal). Full disclosures are available in our Privacy & Trust documentation.',
  },
  {
    question: 'Does Selvix access or clone our source code?',
    answer:
      'Your generated source code belongs exclusively to you. Automated security and build runners process your project transiently inside isolated containers and never grant external engineers uninvited access.',
  },
  {
    question: 'Does Selvix require access to our CI/CD pipelines or production infrastructure?',
    answer:
      'No. You can build and deploy straight on *.selvix domains with zero external credentials, or optionally export full TypeScript source code as a ZIP archive or sync to repositories you explicitly authorize.',
  },
  {
    question: 'How are publishing controls enforced?',
    answer:
      'Workspaces support invite-only previews, workspace-restricted internal releases, custom domain DNS ownership checks, and admin publishing locks while unresolved critical security checks remain open.',
  },
  {
    question: 'How does Selvix enforce role-based access control (RBAC)?',
    answer:
      'Server-side middleware verifies authenticated user identities, collaborator invite tokens, and organization roles (owner, admin, editor, viewer) on every mutation and deployment action.',
  },
  {
    question: 'Does Selvix support least-privilege access?',
    answer:
      'Yes. Collaborators receive only the permissions assigned to their project or organization role, and billing or secret-management scopes remain restricted to workspace administrators.',
  },
  {
    question: 'How are secrets and API credentials managed?',
    answer:
      'API keys, database passwords, and OAuth secrets stay in isolated server-side environment stores and encrypted vault configurations, stripped from browser bundles and masked from build logs.',
  },
  {
    question: 'Does Selvix run security checks automatically?',
    answer:
      'Yes. Pre-publish checks validate TypeScript integrity, missing auth guards, insecure storage patterns, and accidental client-side secret references before your app goes live.',
  },
  {
    question: 'Is Selvix SOC 2 or GDPR compliant?',
    answer:
      'Selvix implements SOC 2 Type II security controls, GDPR data-handling rights, ISO 27001 aligned risk governance, and AIUC-1 agent safety safeguards. Review details anytime in our Trust Center.',
  },
];

export const SecurityPage: React.FC<SecurityPageProps> = ({
  domainConfig,
  solutionsPages,
  isAuthenticated,
  onBackHome,
  onOpenAuth,
  onStartWithPrompt,
  onOpenPricing,
  onOpenSolution,
  onOpenLegal,
  onOpenFounderGuide,
}) => {
  const [activePillarIdx, setActivePillarIdx] = useState(2);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [scanStep, setScanStep] = useState(0);

  const [solutionsMenuOpen, setSolutionsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedDrawerSolutions, setExpandedDrawerSolutions] = useState(false);

  // Interactive report modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    fullName: '',
    email: '',
    severity: 'Medium — Auth or access issue',
    details: '',
  });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSentMsg, setReportSentMsg] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  // Bottom prompt composer
  const [bottomPrompt, setBottomPrompt] = useState('');
  const [bottomMode, setBottomMode] = useState<'build' | 'plan'>('build');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setScanStep((prev) => (prev + 1) % LIVE_SCAN_CHECKS.length);
    }, 2200);
    return () => window.clearInterval(timer);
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

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    setReportSubmitting(true);
    try {
      const res = await submitPublicDemoRequest({
        fullName: reportForm.fullName,
        email: reportForm.email,
        company: 'Security Advisory Submission',
        teamSize: reportForm.severity,
        notes: reportForm.details,
        solutionSlug: 'security-vulnerability-report',
      });
      setReportSentMsg(
        res.message ||
          'Thank you. Your security report has been logged for priority review by our trust team.'
      );
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit security report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleBottomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bottomPrompt.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(cleaned, bottomMode);
  };

  const activePillar = TRUST_PILLARS[activePillarIdx] ?? TRUST_PILLARS[0];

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

            <button
              type="button"
              onClick={onOpenPricing}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>

            <a
              href="#protection"
              className="text-slate-950 font-semibold whitespace-nowrap shrink-0"
            >
              Security
            </a>

            <a
              href="#security-faq"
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

      {/* Full-Screen Drawer Menu */}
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
            aria-label="Security navigation menu"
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
                href="#protection"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-[#0B57D0]"
              >
                <span>Security &amp; Protection</span>
                <ChevronRight className="w-4 h-4 text-[#0B57D0]" />
              </a>

              <a
                href="#founders"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
              >
                <span>Security for Founders</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>

              <a
                href="#security-faq"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900"
              >
                <span>Security FAQ</span>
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

      {/* SECTION 1: HERO ("Build securely") + ANIMATED TRUST STARBURSTS */}
      <section className="relative pt-14 pb-16 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-75"
          style={{
            background:
              'radial-gradient(60% 75% at 50% 0%, rgba(11, 87, 208, 0.11) 0%, rgba(236, 72, 153, 0.06) 45%, rgba(250, 249, 246, 0) 82%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs sm:text-sm font-semibold text-slate-600 flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-[#0B57D0]" />
            <span>Security at Selvix AI Builder</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold tracking-tight text-slate-950"
            style={{ fontSize: 'clamp(2.45rem, 6vw, 4.1rem)', textWrap: 'balance' }}
          >
            Build securely
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto leading-relaxed"
          >
            Selvix AI Builder brings together platform security, app-level controls, and encrypted data protections to help you or your team ship safely.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center justify-center gap-3 pt-1"
          >
            <button
              type="button"
              onClick={() => {
                setReportSentMsg(null);
                setReportError(null);
                setReportModalOpen(true);
              }}
              className="h-11 px-6 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
            >
              Report an issue
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="h-11 px-6 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>Visit the trust center</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </motion.div>

          {/* Animated Signature Security Starbursts */}
          <div className="pt-8 space-y-5">
            <div className="flex items-center justify-center gap-4 sm:gap-7">
              {TRUST_PILLARS.map((pillar, idx) => {
                const isSelected = activePillarIdx === idx;
                return (
                  <motion.button
                    key={pillar.id}
                    type="button"
                    onClick={() => setActivePillarIdx(idx)}
                    initial={{ opacity: 0, scale: 0.75, rotate: -18 }}
                    animate={{
                      opacity: 1,
                      scale: isSelected ? 1.08 : 0.96,
                      rotate: isSelected ? 0 : idx % 2 === 0 ? -4 : 4,
                    }}
                    whileHover={{ scale: 1.12, rotate: 18 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{
                      duration: 0.45,
                      delay: 0.12 + idx * 0.06,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    aria-label={pillar.title}
                    className={`relative p-1.5 rounded-2xl transition-shadow cursor-pointer ${
                      isSelected ? 'ring-2 ring-[#0B57D0]/30 bg-white/80 shadow-sm' : ''
                    }`}
                  >
                    <motion.svg
                      width="56"
                      height="56"
                      viewBox="0 0 64 64"
                      animate={{ rotate: [0, 360] }}
                      transition={{
                        duration: 28 + idx * 6,
                        repeat: Infinity,
                        ease: 'linear',
                      }}
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id={`star-grad-${pillar.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor={pillar.colors[0]} />
                          <stop offset="100%" stopColor={pillar.colors[1]} />
                        </linearGradient>
                      </defs>
                      <path
                        d="M32 3 L37.6 15.6 L50.4 9.6 L46.6 22.8 L60.2 25.2 L49.6 34.2 L58.4 45.1 L44.7 45.8 L44.8 59.5 L33.7 51.1 L24.6 61.3 L22.7 47.6 L9.3 50.8 L15.7 38.4 L4.2 31.1 L16.9 25.9 L12.1 12.9 L25.6 17.1 Z"
                        fill={`url(#star-grad-${pillar.id})`}
                      />
                    </motion.svg>
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activePillar.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="max-w-lg mx-auto rounded-2xl border border-slate-200/90 bg-white/90 px-5 py-3.5 shadow-xs"
              >
                <div className="text-xs font-bold text-[#0B57D0]">{activePillar.title}</div>
                <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                  {activePillar.detail}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* TRUSTED BY TOP TEAMS GRID */}
      <section className="py-6 pb-14 px-4 sm:px-8 max-w-5xl mx-auto space-y-6">
        <p className="text-center text-sm font-semibold text-slate-700">
          Trusted by top engineering &amp; finance teams
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {TRUSTED_TEAM_CARDS.map((team, idx) => (
            <motion.div
              key={team.name}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-4 text-center shadow-2xs transition-colors hover:border-slate-300 flex flex-col items-center justify-center"
            >
              <div className="w-full h-12 mb-2.5 flex items-center justify-center rounded-xl bg-white overflow-hidden px-1">
                <img
                  src={team.logoUrl}
                  alt={team.name}
                  loading="lazy"
                  className="max-h-10 w-auto max-w-full object-contain"
                />
              </div>
              <div className="font-display text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
                {team.name}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{team.sector}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SECTION 2: SECRETS, GOVERNANCE & CERTIFICATIONS (Crisp Light Cards) */}
      <section className="py-8 pb-16 px-4 sm:px-8 max-w-5xl mx-auto space-y-6">
        {/* Highlighted Gradient Access Governance Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-3xl p-7 sm:p-9 text-white overflow-hidden shadow-md"
          style={{
            background:
              'linear-gradient(135deg, #0B1F4A 0%, #0B57D0 42%, #EC4899 88%, #F97316 100%)',
          }}
        >
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-y-10 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent -skew-x-12"
            animate={{ x: ['-120%', '380%'] }}
            transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut', repeatDelay: 2.5 }}
          />
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-white/85">
              <KeyRound className="w-4 h-4" />
              <span>Enterprise Identity &amp; Access Controls</span>
            </div>
            <h2
              className="font-display text-xl sm:text-2xl font-bold leading-snug"
              style={{ textWrap: 'balance' }}
            >
              Connect SAML or OIDC providers like Google Workspace and Okta, automate provisioning with SCIM, and enforce server-side roles for viewing, editing, approving, and publishing.
            </h2>
          </div>
        </motion.div>

        {/* Bento Light Grid: Secrets + Certifications + Residency + Guardrails */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Independently Certified Card */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-slate-200/90 bg-white p-7 shadow-xs flex flex-col justify-between gap-7"
          >
            <div className="flex items-center justify-center gap-3 sm:gap-5 pt-2">
              <motion.div
                whileHover={{ scale: 1.06 }}
                className="w-24 h-24 rounded-full border border-slate-200 bg-[#FAF9F6] flex flex-col items-center justify-center text-center"
              >
                <span className="text-xs font-bold text-slate-900">SOC 2</span>
                <span className="text-[10px] text-slate-500 mt-0.5">TYPE II</span>
              </motion.div>

              <motion.div
                whileHover={{ scale: 1.08 }}
                animate={{
                  boxShadow: [
                    '0 0 0 0 rgba(11, 87, 208, 0.12)',
                    '0 0 28px 4px rgba(11, 87, 208, 0.22)',
                    '0 0 0 0 rgba(11, 87, 208, 0.12)',
                  ],
                }}
                transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-28 h-28 rounded-full border-2 border-[#0B57D0]/45 bg-white flex flex-col items-center justify-center text-center gap-1"
              >
                <Globe className="w-7 h-7 text-[#0B57D0]" />
                <span className="text-[11px] font-bold tracking-wide text-slate-900">AIUC-1</span>
              </motion.div>

              <motion.div
                whileHover={{ scale: 1.06 }}
                className="w-24 h-24 rounded-full border border-slate-200 bg-[#FAF9F6] flex flex-col items-center justify-center text-center"
              >
                <span className="text-sm font-extrabold text-slate-900">ISO</span>
                <span className="text-[10px] font-semibold text-slate-500">27001</span>
              </motion.div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-lg font-bold text-slate-950">
                Independently certified
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Selvix AI Builder aligns with AIUC-1 security principles designed specifically for AI coding agents, paired with SOC 2 Type II and ISO 27001 operational assurances.
              </p>
            </div>
          </motion.article>

          {/* Secrets + Residency + Guardrails Stacked / Right Grid */}
          <div className="grid gap-5">
            <motion.article
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.42, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -2 }}
              className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-[#0B57D0]/[0.08] text-[#0B57D0] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950">Secrets stay secret</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Selvix keeps API keys, database URLs, and payment credentials where they belong: encrypted at rest, restricted by role, and completely excluded from client bundles and logs.
              </p>
            </motion.article>

            <div className="grid sm:grid-cols-2 gap-5">
              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -2 }}
                className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0B57D0] flex items-center justify-center">
                  <Globe className="w-4 h-4" />
                </div>
                <h3 className="font-display text-base font-bold text-slate-950">
                  Your data, where you need it
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  Isolated Cloud SQL hosting with EU, Africa, and U.S. edge routing plus full subprocessor transparency.
                </p>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -2 }}
                className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0B57D0] flex items-center justify-center">
                  <Upload className="w-4 h-4" />
                </div>
                <h3 className="font-display text-base font-bold text-slate-950">
                  Built-in guardrails
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  Control who can invite members, restrict internal app publishing, and roll back any change in one click.
                </p>
              </motion.article>
            </div>
          </div>
        </div>

        {/* Review Control Strip */}
        <div className="rounded-2xl border border-slate-200/90 bg-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="font-display text-sm sm:text-base font-bold text-slate-900">
            Review every control before rollout in the Selvix trust center.
          </p>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs sm:text-sm font-semibold transition-colors shrink-0 cursor-pointer"
          >
            <span>Visit the trust center</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* SECTION 3: DARK CONTRAST BAND ("Always-on protection") WITH LIVE SCANNER ANIMATION */}
      <section
        id="protection"
        className="bg-[#0B0E14] text-white py-20 px-4 sm:px-8 border-y border-white/10"
      >
        <div className="max-w-5xl mx-auto space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3"
          >
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Always-on protection
            </h2>
            <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
              Multi-layered platform defense that safeguards generated code, runtime APIs, and workspace permissions around the clock.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Automatic Security Checks (Wide Card with Live Animated Scanner) */}
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 rounded-3xl border border-white/10 bg-[#141821] p-7 space-y-6 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white">
                  Automatic security checks
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Catch potential problems before they go live. Selvix runs automatic checks when you open the publish dialog, repairs eligible database and package vulnerabilities with 0-credit Auto-Fix, and lets workspace admins block deploys while critical findings remain unresolved.
                </p>
              </div>

              {/* Animated Pre-Publish Security Scanner Visual */}
              <div className="rounded-2xl border border-white/10 bg-[#0B0E14] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-white/10">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                    <ScanSearch className="w-3.5 h-3.5 text-sky-400" />
                    Pre-publish Verification Suite
                  </span>
                  <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                    4 / 4 Checks
                  </span>
                </div>
                <div className="space-y-2">
                  {LIVE_SCAN_CHECKS.map((chk, idx) => {
                    const isFocused = scanStep === idx;
                    return (
                      <motion.div
                        key={chk.label}
                        animate={{
                          backgroundColor: isFocused
                            ? 'rgba(56, 189, 248, 0.10)'
                            : 'rgba(255, 255, 255, 0.02)',
                        }}
                        transition={{ duration: 0.3 }}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 text-slate-200">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                              isFocused ? 'text-sky-400' : 'text-emerald-400'
                            }`}
                          />
                          <span>{chk.label}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {chk.outcome}
                        </span>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </motion.article>

            {/* Right Stack of 3 Defense Cards */}
            <div className="lg:col-span-5 grid gap-5">
              <motion.article
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-2.5 hover:border-white/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  Continuous monitoring
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  Selvix monitors for anomalies across every workspace and session. Automated guardrails enforce adaptive rate limits while our trust team reviews high-risk events.
                </p>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-2.5 hover:border-white/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-pink-500/15 text-pink-400 flex items-center justify-center">
                  <Cloud className="w-4 h-4" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  Layered defenses
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  Apps hosted on Selvix receive stacked defense: web application firewalling, isolated runtimes, encrypted Cloud SQL storage, and per-workspace rate throttling.
                </p>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-3xl border border-white/10 bg-[#141821] p-6 space-y-2.5 hover:border-white/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center">
                  <EyeOff className="w-4 h-4" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  Keep your work out of model training
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  Business and Enterprise workspace data stays out automatically, and Pro or Free builders can opt out cleanly in settings.
                </p>
              </motion.article>
            </div>
          </div>

          {/* Dark-Band Vulnerability Report Strip */}
          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              Found a vulnerability? Tell the Selvix security team.
            </h3>
            <button
              type="button"
              onClick={() => {
                setReportSentMsg(null);
                setReportError(null);
                setReportModalOpen(true);
              }}
              className="h-11 px-6 rounded-full bg-white text-slate-950 hover:bg-slate-200 text-sm font-semibold transition-colors shrink-0 cursor-pointer"
            >
              Report an issue
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: SECURITY FOR FOUNDERS (Light Interactive Bento Trio) */}
      <section id="founders" className="py-16 px-4 sm:px-8 max-w-5xl mx-auto space-y-8">
        <div className="space-y-2">
          <h2
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Security for founders
          </h2>
          <p className="text-sm text-slate-600 max-w-xl">
            Prepare your product for enterprise procurement, security questionnaires, and technical due diligence.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: AI Penetration Testing */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -4 }}
            onClick={onOpenFounderGuide}
            className="group rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-xs cursor-pointer flex flex-col"
          >
            <div
              className="h-44 p-5 flex items-center justify-center relative overflow-hidden"
              style={{
                background:
                  'linear-gradient(155deg, #0B1222 35%, #1D4ED8 70%, #EC4899 90%, #F97316 100%)',
              }}
            >
              <div className="flex items-center gap-3 text-white font-display font-bold text-base">
                <BrandLogo size={24} />
                <span>Selvix</span>
                <span className="text-white/40">|</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-sky-300" />
                  Audit Lab
                </span>
              </div>
            </div>
            <div className="p-6 space-y-2 flex-1">
              <div className="text-xs font-medium text-slate-500">Penetration testing</div>
              <h3 className="font-display text-lg font-bold text-slate-950 group-hover:text-[#0B57D0] transition-colors">
                AI penetration testing
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Get an audit-ready verification summary for SOC 2, ISO 27001, and investor due diligence proving your app is secure.
              </p>
            </div>
          </motion.article>

          {/* Card 2: Founder Security Guide */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -4 }}
            onClick={onOpenFounderGuide}
            className="group rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-xs cursor-pointer flex flex-col"
          >
            <div className="h-44 bg-[#0B0E14] flex items-center justify-center relative overflow-hidden">
              <motion.div
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Shield className="w-16 h-16 text-sky-400 drop-shadow-[0_0_24px_rgba(56,189,248,0.45)]" />
              </motion.div>
            </div>
            <div className="p-6 space-y-2 flex-1">
              <div className="text-xs font-medium text-slate-500">Guide</div>
              <h3 className="font-display text-lg font-bold text-slate-950 group-hover:text-[#0B57D0] transition-colors">
                Your guide to security as a Selvix founder
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                What investors look for in a technical due diligence review, and how Selvix helps you pass effortlessly.
              </p>
            </div>
          </motion.article>

          {/* Card 3: Secure Vibe Coding */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -4 }}
            onClick={onOpenFounderGuide}
            className="group rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-xs cursor-pointer flex flex-col"
          >
            <div
              className="h-44 flex items-center justify-center px-4 text-center relative overflow-hidden"
              style={{
                background: 'radial-gradient(80% 90% at 50% 60%, #1E1B4B 0%, #090C14 85%)',
              }}
            >
              <span className="font-display text-2xl font-extrabold tracking-tight bg-gradient-to-r from-sky-400 via-pink-400 to-orange-400 bg-clip-text text-transparent">
                Secure Vibe Coding
              </span>
            </div>
            <div className="p-6 space-y-2 flex-1">
              <div className="text-xs font-medium text-slate-500">Security checks</div>
              <h3 className="font-display text-lg font-bold text-slate-950 group-hover:text-[#0B57D0] transition-colors">
                Find vulnerabilities before they find you
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Selvix runs automatic security checks on every major change, plus on-demand deep scans across your codebase.
              </p>
            </div>
          </motion.article>
        </div>

        {/* Founder Guide Action Bar */}
        <div className="rounded-2xl border border-slate-200/90 bg-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="font-display text-sm sm:text-base font-bold text-slate-900">
            Get your app audit-ready before your next fundraise.
          </div>
          <button
            type="button"
            onClick={onOpenFounderGuide}
            className="h-10 px-5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <FileCheck2 className="w-4 h-4 text-[#0B57D0]" />
            <span>Read the founder guide</span>
          </button>
        </div>
      </section>

      {/* SECTION 5: SECURITY FAQ ACCORDION */}
      <section id="security-faq" className="py-10 pb-20 px-4 sm:px-8 max-w-4xl mx-auto space-y-8">
        <div className="space-y-2">
          <h2
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Frequently asked questions
          </h2>
          <p className="text-sm text-slate-600">
            Answers on data residency, zero-training guarantees, RBAC, secrets handling, and compliance.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 shadow-xs overflow-hidden">
          {SECURITY_FAQS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/75 transition-colors cursor-pointer"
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

      {/* SECTION 6: RADIANT CONVERSION BANNER ("Ready to bring your idea to life?") */}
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
            style={{ fontSize: 'clamp(1.9rem, 4.5vw, 3.1rem)', textWrap: 'balance' }}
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
              placeholder="Describe the secure web app or portal you want to build..."
              className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBottomMode((m) => (m === 'build' ? 'plan' : 'build'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0B57D0]" />
                  <span>{bottomMode === 'build' ? 'Build' : 'Plan'}</span>
                </button>
                <span className="hidden sm:inline text-[11px] text-slate-500">
                  Built-in auth, RLS &amp; secrets safety included
                </span>
              </div>
              <button
                type="submit"
                className="w-10 h-10 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Start building securely"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* DARK EDITORIAL FOOTER MATCHING LANDING PAGE BOTTOM */}
      <footer className="bg-[#05070D] text-slate-300 border-t border-white/10 pt-14 pb-12 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <BrandLogo size={30} />
              <span className="font-display font-bold text-base text-white">
                Selvix AI Builder
              </span>
            </button>
            <div data-no-translate="true" className="text-xs text-slate-400 font-mono">
              {domainConfig.studioDomain} · {domainConfig.supportEmail}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <div className="font-bold text-white">Product</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={onBackHome} className="hover:text-white cursor-pointer">
                    AI App Builder
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenPricing} className="hover:text-white cursor-pointer">
                    Plans &amp; Pricing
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
              <div className="font-bold text-white">Trust &amp; Safety</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <a href="#protection" className="hover:text-white">
                    Always-On Protection
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenFounderGuide}
                    className="hover:text-white cursor-pointer"
                  >
                    Founder Security Guide
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setReportSentMsg(null);
                      setReportError(null);
                      setReportModalOpen(true);
                    }}
                    className="hover:text-white cursor-pointer"
                  >
                    Report a Vulnerability
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-white">Legal</div>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="hover:text-white cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="hover:text-white cursor-pointer"
                  >
                    Terms of Service
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>© {new Date().getFullYear()} Selvix AI Builder. Engineered with security by default.</div>
            <LanguageSelector variant="footer" />
          </div>
        </div>
      </footer>

      {/* REPORT SECURITY ISSUE MODAL */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Report a Security Issue
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Responsible disclosures are routed directly to our platform trust &amp; security engineers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportSentMsg ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-medium text-emerald-950">{reportSentMsg}</p>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="px-5 py-2 rounded-full bg-[#0B1F4A] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-3.5">
                {reportError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {reportError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={reportForm.fullName}
                      onChange={(e) => setReportForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Contact Email *</label>
                    <input
                      type="email"
                      required
                      value={reportForm.email}
                      onChange={(e) => setReportForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="security@domain.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Severity / Category</label>
                  <select
                    value={reportForm.severity}
                    onChange={(e) => setReportForm((p) => ({ ...p, severity: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  >
                    <option>Critical — Data or credential exposure</option>
                    <option>High — Auth bypass or privilege escalation</option>
                    <option>Medium — Auth or access issue</option>
                    <option>Low — Best practice / hardening inquiry</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Reproduction steps &amp; affected URL *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={reportForm.details}
                    onChange={(e) => setReportForm((p) => ({ ...p, details: e.target.value }))}
                    placeholder="Describe the endpoint, expected behavior, and reproducible steps..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="w-full h-11 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {reportSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Submit security report</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
