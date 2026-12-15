import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Database,
  Download,
  Eye,
  Globe,
  Layers,
  Lock,
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type {
  DomainConfigDTO,
  ResourceSlug,
  SolutionPageDTO,
} from '../../shared/types/models.ts';
import { PublicPageFooter } from '../components/PublicPageFooter.tsx';
import { PublicPageHeader } from '../components/PublicPageHeader.tsx';

interface CapabilitiesPageProps {
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onOpenSolution: (slug: string) => void;
  onOpenCommunity: () => void;
  onOpenResource: (slug: ResourceSlug) => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

type StudioStageKey = 'plan' | 'visual' | 'preview' | 'autofix' | 'export';

interface StudioStageItem {
  key: StudioStageKey;
  index: string;
  label: string;
  title: string;
  summary: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const STUDIO_STAGES: StudioStageItem[] = [
  {
    key: 'plan',
    index: '01',
    label: 'Plan & Build',
    title: 'Structured planning before writing a single file',
    summary:
      'Describe your product in plain English or Swahili. Selvix maps out routes, TypeScript models, database tables, and UI sections before generating multi-file React code while preserving your full conversation history.',
    highlights: [
      'Separate Plan mode vs. instant Build mode inside one chat thread',
      'Persistent chat history and version checkpoints attached to every project',
      'Image, screenshot, and document attachments parsed into UI components',
    ],
    icon: Layers,
  },
  {
    key: 'visual',
    index: '02',
    label: 'Click-to-Edit UI',
    title: 'Point directly at any element on screen to refine it',
    summary:
      'Skip digging through dozens of files just to change a button, card spacing, or layout section. Select any live element in the preview canvas and instruct Selvix to modify that exact target.',
    highlights: [
      'CSS selector + tag context sent automatically with your prompt',
      'Surgical single-file edits without overwriting unrelated working views',
      'Desktop and mobile viewport toggles built straight into the preview bar',
    ],
    icon: MousePointerClick,
  },
  {
    key: 'preview',
    index: '03',
    label: 'Code & Preview',
    title: 'Monaco IDE + instant sandboxed preview side by side',
    summary:
      'Inspect every generated React, Tailwind CSS, TypeScript, and Express route in an integrated file explorer and Monaco editor, or switch cleanly to full-screen interactive preview.',
    highlights: [
      'Real modular Vite + React + TypeScript file tree — never single-file blobs',
      'Live esbuild/Vite preview compilation inside isolated sandboxes',
      'Manual code edits auto-saved with full rollback version snapshots',
    ],
    icon: Code2,
  },
  {
    key: 'autofix',
    index: '04',
    label: '0-Credit Auto-Fix',
    title: 'Automated error detection & free repair loop',
    summary:
      'If a runtime error, broken import, or TypeScript compiler diagnostic appears during preview, Selvix’s Debugger Agent diagnoses the stack trace and repairs the affected file without charging extra build credits.',
    highlights: [
      'Captures console errors and build failures automatically',
      'Fixes broken imports or type mismatches at 0 credit cost',
      'One-Click Undo restores any prior verified working checkpoint',
    ],
    icon: RefreshCw,
  },
  {
    key: 'export',
    index: '05',
    label: 'Deploy & Export',
    title: '15-second pre-deploy analyzer, custom domains, or ZIP export',
    summary:
      'Publish straight to your *.selvix domain or custom company domain with TLS/SSL verification — or export the complete TypeScript project as a clean ZIP archive with zero vendor lock-in.',
    highlights: [
      '15-second pre-deployment validation inspects entry files, styles & bundle size',
      'Custom domain A/CNAME DNS instructions and Auto SSL verification',
      'Full Vite + React source ZIP download ready for any VPS or GitHub repo',
    ],
    icon: Download,
  },
];

type PaymentCorridorKey = 'tz' | 'ea' | 'global';

const PAYMENT_CORRIDORS: Record<
  PaymentCorridorKey,
  {
    label: string;
    currency: string;
    sampleAmount: string;
    methods: Array<{ name: string; type: string; settlement: string }>;
  }
> = {
  tz: {
    label: 'Tanzania · TZS',
    currency: 'TZS',
    sampleAmount: 'TZS 65,000',
    methods: [
      { name: 'Vodacom M-Pesa', type: 'STK Push', settlement: 'Instant' },
      { name: 'Mixx by Yas', type: 'Mobile Money', settlement: 'Instant' },
      { name: 'Airtel Money', type: 'Mobile Money', settlement: 'Instant' },
      { name: 'AzamPay & Selcom', type: 'Checkout Gateway', settlement: 'Verified' },
    ],
  },
  ea: {
    label: 'East Africa · KES / UGX',
    currency: 'KES / UGX',
    sampleAmount: 'KES 3,250',
    methods: [
      { name: 'M-Pesa Kenya', type: 'Mobile Money', settlement: 'Instant' },
      { name: 'MTN MoMo & Airtel', type: 'Mobile Money', settlement: 'Instant' },
      { name: 'Flutterwave', type: 'Local Cards & Mobile', settlement: 'Multi-currency' },
      { name: 'WhatsApp Merchant', type: 'Order Assist', settlement: 'Direct' },
    ],
  },
  global: {
    label: 'Global · USD / EUR',
    currency: 'USD / EUR',
    sampleAmount: '$25 / mo',
    methods: [
      { name: 'Stripe Cards', type: 'Visa & Mastercard', settlement: 'Instant' },
      { name: 'PayPal Checkout', type: 'Wallet & Card', settlement: 'Instant' },
      { name: 'Apple Pay & Google Pay', type: 'Express Card', settlement: 'Tokenized' },
      { name: 'Enterprise Invoicing', type: 'Annual Billing', settlement: 'SLA Backed' },
    ],
  },
};

const QUICK_BLUEPRINTS = [
  'Build an East Africa e-commerce storefront with M-Pesa STK checkout and live inventory',
  'Create an internal operations portal with team RBAC roles and invoice tracking',
  'Design a clinic booking and patient records portal with SMS appointment reminders',
];

export const CapabilitiesPage: React.FC<CapabilitiesPageProps> = ({
  domainConfig,
  solutionsPages,
  isAuthenticated,
  onBackHome,
  onOpenAuth,
  onStartWithPrompt,
  onOpenSolution,
  onOpenCommunity,
  onOpenResource,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
  onOpenLegal,
}) => {
  const [activeStageKey, setActiveStageKey] = useState<StudioStageKey>('plan');
  const [corridorKey, setCorridorKey] = useState<PaymentCorridorKey>('tz');
  const [promptValue, setPromptValue] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const activeStage =
    STUDIO_STAGES.find((s) => s.key === activeStageKey) ?? STUDIO_STAGES[0];
  const activeCorridor = PAYMENT_CORRIDORS[corridorKey];

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptValue.trim();
    if (!trimmed) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(trimmed, 'build');
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] text-slate-900 overflow-x-hidden selection:bg-[#0B57D0]/15 selection:text-[#0B1F4A]">
      <PublicPageHeader
        activeSection="capabilities"
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenCommunity={onOpenCommunity}
        onOpenResource={onOpenResource}
        onOpenPricing={onOpenPricing}
        onOpenSecurity={onOpenSecurity}
        onOpenFounderGuide={onOpenFounderGuide}
      />

      {/* 1. HERO SECTION */}
      <section className="relative pt-14 pb-12 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[380px] opacity-80"
          style={{
            background:
              'radial-gradient(58% 72% at 50% 0%, rgba(11, 87, 208, 0.12) 0%, rgba(249, 115, 22, 0.06) 48%, rgba(250, 249, 246, 0) 84%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
          <div className="text-xs sm:text-sm font-semibold text-[#0B57D0] flex items-center justify-center gap-2">
            <Cpu className="w-4 h-4" />
            <span>Platform Capabilities</span>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold tracking-tight text-slate-950 leading-[1.06]"
            style={{ fontSize: 'clamp(2.25rem, 4.8vw, 3.85rem)', textWrap: 'balance' }}
          >
            From first prompt to live custom-domain product.
          </motion.h1>

          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Selvix AI Builder combines multi-agent React &amp; TypeScript engineering, live visual editing, PostgreSQL row-level isolation, local &amp; global payments, and automated 15-second pre-deployment checks inside one workspace.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-11 px-6 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open builder workspace' : 'Start building free'}
            </button>
            <button
              type="button"
              onClick={() => onOpenResource('architecture')}
              className="h-11 px-6 rounded-full border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore multi-agent architecture
            </button>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE 5-STAGE BUILDER WORKFLOW */}
      <section className="px-4 sm:px-8 pb-16 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl border border-slate-200 bg-white max-w-3xl mx-auto shadow-2xs">
          {STUDIO_STAGES.map((stage) => {
            const active = stage.key === activeStageKey;
            return (
              <button
                key={stage.key}
                type="button"
                onClick={() => setActiveStageKey(stage.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0B1F4A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100/70'
                }`}
              >
                {stage.index}. {stage.label}
              </button>
            );
          })}
        </div>

        <motion.div
          key={activeStage.key}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center shadow-xs"
        >
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0B57D0]/10 text-[#0B57D0] flex items-center justify-center shrink-0">
                <activeStage.icon className="w-5 h-5" />
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Stage {activeStage.index} · {activeStage.label}
              </div>
            </div>

            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {activeStage.title}
            </h2>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {activeStage.summary}
            </p>

            <ul className="space-y-2.5 pt-1">
              {activeStage.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200/80 bg-white flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-slate-800">
                  Selvix Workspace · {activeStage.label}
                </span>
                <span className="font-mono">React 19 · TypeScript · Vite</span>
              </div>

              {activeStage.key === 'plan' && (
                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500">Prompt</div>
                    <div className="font-medium text-slate-900">
                      “Build a school fee portal with parent M-Pesa payments, receipt PDFs, and bursar approvals.”
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2">
                    <div className="font-semibold text-slate-900">Architect Agent Plan</div>
                    <div className="space-y-1.5 text-slate-600">
                      <div className="flex items-center justify-between">
                        <span>01. Database schema (students, fee_invoices, receipts)</span>
                        <span className="text-emerald-700 font-semibold">Planned</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>02. Server /api/payments M-Pesa + AzamPay route</span>
                        <span className="text-emerald-700 font-semibold">Planned</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>03. Parent portal &amp; bursar reconciliation view</span>
                        <span className="text-[#0B57D0] font-semibold">Generating</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeStage.key === 'visual' && (
                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Inspect mode active</span>
                      <span className="font-mono text-[#0B57D0]">button.checkout-cta</span>
                    </div>
                    <div className="rounded-xl border-2 border-dashed border-[#0B57D0] bg-[#0B57D0]/5 p-4 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-950">Pay Tuition Balance</div>
                        <div className="text-[11px] text-slate-500">Selected target node</div>
                      </div>
                      <span className="px-3.5 py-2 rounded-full bg-[#0B1F4A] text-white font-semibold">
                        Pay with M-Pesa
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-slate-700">
                      Edit instruction: “Make button full-width on mobile and show invoice reference below.”
                    </div>
                  </div>
                </div>
              )}

              {activeStage.key === 'preview' && (
                <div className="p-5 grid sm:grid-cols-12 gap-3 text-xs">
                  <div className="sm:col-span-5 rounded-xl bg-white border border-slate-200 p-3 space-y-1.5 font-mono text-[11px] text-slate-600">
                    <div className="font-sans font-semibold text-slate-900 mb-2">Project Files</div>
                    <div className="text-[#0B57D0] font-semibold">src/App.tsx</div>
                    <div>src/pages/Checkout.tsx</div>
                    <div>src/api/payments.ts</div>
                    <div>src/db/schema.ts</div>
                    <div>package.json</div>
                  </div>
                  <div className="sm:col-span-7 rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Live Preview Canvas</span>
                      <Eye className="w-4 h-4 text-[#0B57D0]" />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg bg-[#FAF9F6] border border-slate-200 p-2.5">
                        <div className="text-[10px] text-slate-500">Collected</div>
                        <div className="font-bold text-sm tabular-nums text-slate-950">TZS 4.8M</div>
                      </div>
                      <div className="rounded-lg bg-[#FAF9F6] border border-slate-200 p-2.5">
                        <div className="text-[10px] text-slate-500">Verified Receipts</div>
                        <div className="font-bold text-sm tabular-nums text-slate-950">142</div>
                      </div>
                    </div>
                    <div className="h-14 rounded-lg bg-gradient-to-r from-[#0B57D0]/10 via-sky-50 to-orange-500/10 border border-slate-200 flex items-center px-3 text-[11px] text-slate-600">
                      Instant interactive preview synced with Monaco file edits
                    </div>
                  </div>
                </div>
              )}

              {activeStage.key === 'autofix' && (
                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Debugger Agent Diagnostic</span>
                      <span className="font-semibold text-emerald-700">0 credits charged</span>
                    </div>
                    <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 font-mono text-[11px] text-rose-800">
                      Detected missing import: InvoiceSummaryCard in src/App.tsx
                    </div>
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900 flex items-center justify-between">
                      <span>Patched import &amp; re-verified TypeScript bundle</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    </div>
                  </div>
                </div>
              )}

              {activeStage.key === 'export' && (
                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">15-Second Pre-Deploy Analyzer</span>
                      <span className="font-mono text-[#0B57D0] tabular-nums">15s check</span>
                    </div>
                    <div className="space-y-1.5 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Entry &amp; framework detection (Vite + React)</span>
                        <span className="text-emerald-700 font-semibold">Ready</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Bundle &amp; secret exposure scan</span>
                        <span className="text-emerald-700 font-semibold">Clean</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Custom domain SSL &amp; ZIP export</span>
                        <span className="text-emerald-700 font-semibold">Available</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </section>

      {/* 3. ASYMMETRIC CAPABILITIES BENTO GRID */}
      <section className="px-4 sm:px-8 py-10 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h2
              className="font-display font-bold tracking-tight text-slate-950"
              style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.5rem)', textWrap: 'balance' }}
            >
              Built-in infrastructure that turns prototypes into real businesses.
            </h2>
            <p className="text-sm text-slate-600">
              Every app generated on Selvix inherits production hosting, regional payment corridors, database isolation, and server-side connectors.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {/* Card 1: Payments (2 cols wide) */}
          <div className="md:col-span-2 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B57D0]">
                  <Wallet className="w-4 h-4" />
                  <span>01. Payments &amp; Settlement Rails</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                  Accept M-Pesa, Mixx by Yas, Airtel Money, Stripe &amp; PayPal out of the box
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Automatically adapts checkout options and currency conversion between TZS, KES, UGX, USD, and EUR based on your customer’s country.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                {(['tz', 'ea', 'global'] as PaymentCorridorKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCorridorKey(key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      corridorKey === key
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {PAYMENT_CORRIDORS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activeCorridor.methods.map((method) => (
                <div
                  key={method.name}
                  className="rounded-2xl border border-slate-200/80 bg-[#FAF9F6] p-3.5 space-y-1"
                >
                  <div className="text-xs font-bold text-slate-900">{method.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {method.type} · {method.settlement}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500 tabular-nums">
                Sample checkout benchmark: {activeCorridor.sampleAmount}
              </span>
              <button
                type="button"
                onClick={() => onOpenResource('payments')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B57D0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Read Payment Rails Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 2: Native Hosting & Custom Domains */}
          <div className="rounded-3xl border border-slate-200/90 bg-[#F3F2EE] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#0B57D0]">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="text-xs font-semibold text-slate-500">02. Managed Delivery</div>
              <h3 className="font-display text-xl font-bold text-slate-950">
                Native Hosting &amp; Custom Domains
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Launch instantly on <span className="font-mono text-slate-900">*.{domainConfig.publishDomain}</span> or map your own domain with automated DNS checks, TLS certificates, and Nginx reverse-proxy routing.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenResource('hosting')}
              className="inline-flex items-center justify-between w-full px-4 py-2.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-900 hover:border-[#0B57D0] hover:text-[#0B57D0] transition-colors cursor-pointer"
            >
              <span>Explore Hosting &amp; DNS</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: Workspace Connectors & APIs */}
          <div className="rounded-3xl border border-slate-200/90 bg-[#F3F2EE] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-orange-500">
                <Globe className="w-5 h-5" />
              </div>
              <div className="text-xs font-semibold text-slate-500">03. Ecosystem Links</div>
              <h3 className="font-display text-xl font-bold text-slate-950">
                Connectors, OAuth &amp; Webhooks
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Connect Google Workspace, GitHub, PostgreSQL, Gemini AI, and custom webhooks cleanly through server-side proxy endpoints without leaking credentials.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenResource('connectors')}
              className="inline-flex items-center justify-between w-full px-4 py-2.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-900 hover:border-[#0B57D0] hover:text-[#0B57D0] transition-colors cursor-pointer"
            >
              <span>View Connectors Guide</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 4: PostgreSQL & Row-Level Security (2 cols wide) */}
          <div className="md:col-span-2 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="grid sm:grid-cols-2 gap-6 items-start">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Database className="w-4 h-4 text-[#0B57D0]" />
                  <span>04. Data &amp; Governance</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                  PostgreSQL Persistence, RBAC &amp; Pre-Publish Scans
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Every saved project, chat history thread, version snapshot, and collaborator permission is persisted reliably with owner-scoped queries and pre-publish security verification.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-[#FAF9F6] p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-[#0B57D0]" />
                  <span>Built-In Engineering Safeguards</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-200/80 text-slate-600">
                  <span>Secrets isolated on /api/* backend</span>
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-200/80 text-slate-600">
                  <span>Collaborator RBAC (Owner · Admin · Editor · Viewer)</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="flex items-center justify-between py-1.5 text-slate-600">
                  <span>Full version checkpoints &amp; one-click undo</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenSecurity}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B57D0] hover:underline cursor-pointer"
              >
                <span>Open Security Center</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenFounderGuide}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <span>Read Founder Security Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. BOTTOM PROMPT LAUNCHER */}
      <section className="px-4 sm:px-8 py-16 max-w-4xl mx-auto text-center space-y-6">
        <h2
          className="font-display font-bold tracking-tight text-slate-950"
          style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', textWrap: 'balance' }}
        >
          Put every capability to work in one prompt.
        </h2>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {QUICK_BLUEPRINTS.map((bp) => (
            <button
              key={bp}
              type="button"
              onClick={() => setPromptValue(bp)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-[#0B57D0]/60 text-xs text-slate-700 text-left transition-colors cursor-pointer"
            >
              {bp}
            </button>
          ))}
        </div>

        <form
          onSubmit={handlePromptSubmit}
          className="max-w-2xl mx-auto rounded-3xl border border-slate-300 bg-white p-4 shadow-sm text-left space-y-3"
        >
          <textarea
            rows={2}
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            placeholder="Describe the web app, dashboard, or marketplace you want Selvix AI Builder to create..."
            className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Free starter credits included · Full source code export
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Build now</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </section>

      <PublicPageFooter
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenCommunity={onOpenCommunity}
        onOpenResource={onOpenResource}
        onOpenPricing={onOpenPricing}
        onOpenSecurity={onOpenSecurity}
        onOpenFounderGuide={onOpenFounderGuide}
        onOpenLegal={onOpenLegal}
      />
    </div>
  );
};
