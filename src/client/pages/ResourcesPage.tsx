import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Cloud,
  Cpu,
  Globe,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type {
  DomainConfigDTO,
  ResourceSlug,
  SolutionPageDTO,
} from '../../shared/types/models.ts';
import { PublicPageFooter } from '../components/PublicPageFooter.tsx';
import { PublicPageHeader, RESOURCE_MENU_ITEMS } from '../components/PublicPageHeader.tsx';

interface ResourcesPageProps {
  slug: ResourceSlug;
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onSelectResource: (slug: ResourceSlug) => void;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onOpenSolution: (slug: string) => void;
  onOpenCapabilities: () => void;
  onOpenCommunity: () => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

interface ResourceGuideChapter {
  num: string;
  title: string;
  body: string;
}

interface ResourceGuideMeta {
  slug: ResourceSlug;
  kicker: string;
  headline: string;
  subtitle: string;
  promptSuggestion: string;
  chapters: ResourceGuideChapter[];
}

const RESOURCE_GUIDES: Record<ResourceSlug, ResourceGuideMeta> = {
  hosting: {
    slug: 'hosting',
    kicker: 'Native Hosting & Custom Domains',
    headline: 'Deploy instantly to *.selvix or your own custom domain.',
    subtitle:
      'Every project includes a 15-second pre-deployment analyzer, instant subdomain previews, custom DNS verification, automated Let’s Encrypt SSL, and full React/Vite ZIP export.',
    promptSuggestion:
      'Create a SaaS company portal ready for custom domain deployment with health check status and pricing page',
    chapters: [
      {
        num: '01',
        title: '15-Second Pre-Deployment Project Analyzer',
        body: 'Before any release publishes, Selvix scans your entry file, validates React/Vite framework configuration, inspects CSS bundling, and confirms zero missing imports over a clear 15-second live progress sequence.',
      },
      {
        num: '02',
        title: 'Instant Preview Subdomains & Custom Domain DNS',
        body: 'Ship preview builds on managed wildcard subdomains in one click, or point your own company domain via clean A or CNAME DNS records with guided verification.',
      },
      {
        num: '03',
        title: 'Automatic HTTPS / TLS & Nginx Reverse Proxy',
        body: 'Verified custom domains receive automated TLS certificate issuance and renewal via Certbot / Let’s Encrypt plus clean HTTP-to-HTTPS enforcement.',
      },
      {
        num: '04',
        title: 'Zero Vendor Lock-In via Source ZIP Export',
        body: 'Download your complete Vite, React, Tailwind CSS, TypeScript, and Express codebase anytime as a ZIP archive to self-host on your own Ubuntu VPS or Docker cluster.',
      },
    ],
  },
  architecture: {
    slug: 'architecture',
    kicker: 'Multi-Agent Builder Architecture',
    headline: 'Three specialized agents collaborating from prompt to verified app.',
    subtitle:
      'Instead of generating fragile single-file prototypes, Selvix routes every build through dedicated Architect, Coder, and Debugger stages while preserving full conversation history.',
    promptSuggestion:
      'Plan and build a multi-role inventory and billing workspace with PostgreSQL persistence and audit logs',
    chapters: [
      {
        num: '01',
        title: 'Architect Agent — System Planning & Data Modeling',
        body: 'Breaks down natural-language prompts and image/screenshot attachments into clean page routes, TypeScript interfaces, API contracts, and relational table structures.',
      },
      {
        num: '02',
        title: 'Coder Agent — Modular Multi-File Engineering',
        body: 'Writes cleanly organized React components, hooks, Express /api/* server routes, and Tailwind styling across real files — never unmaintainable monolithic snippets.',
      },
      {
        num: '03',
        title: 'Verifier & Auto-Debugger — 0-Credit Error Repair',
        body: 'Sandboxed compilation checks catch TypeScript diagnostics or runtime exceptions immediately and patch the exact affected lines automatically without charging extra user credits.',
      },
      {
        num: '04',
        title: 'Full Chat Memory & Atomic Version Snapshots',
        body: 'Every prompt, AI plan, modified file list, and snapshot checkpoint is stored directly on the project so you can review full chat history or roll back in one click.',
      },
    ],
  },
  payments: {
    slug: 'payments',
    kicker: 'Local & Global Payment Rails',
    headline: 'Regional Mobile Money and global cards wired safely on the server.',
    subtitle:
      'Serve East African customers in TZS, KES, or UGX alongside global buyers in USD or EUR — with server-verified webhooks and zero client-side secret exposure.',
    promptSuggestion:
      'Create an event ticketing app supporting M-Pesa, Mixx by Yas, Airtel Money, and Stripe card checkouts',
    chapters: [
      {
        num: '01',
        title: 'Country-Aware Gateway & Currency Detection',
        body: 'Automatically adapts checkout options and currency rates based on visitor country while allowing instant manual currency switching between local and international markets.',
      },
      {
        num: '02',
        title: 'East African Mobile Money & Aggregator Support',
        body: 'Configured rails for Vodacom M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, AzamPay, Selcom, and Flutterwave STK pushes and checkout links.',
      },
      {
        num: '03',
        title: 'Global Card & Digital Wallet Processing',
        body: 'Stripe and PayPal server routes handle tokenized global card checkouts, subscription upgrades, and Pay-As-You-Go credit packs cleanly.',
      },
      {
        num: '04',
        title: 'Server-Verified Webhooks & Ledger Idempotency',
        body: 'All payment secrets remain strictly on backend Express routes, verifying gateway signatures before crediting accounts or marking orders paid.',
      },
    ],
  },
  connectors: {
    slug: 'connectors',
    kicker: 'Workspace Connectors & APIs',
    headline: 'Connect OAuth, PostgreSQL, Google Workspace, and external webhooks cleanly.',
    subtitle:
      'Extend your Selvix applications with authenticated API integrations where tokens stay protected and server routes enforce strict caller authorization.',
    promptSuggestion:
      'Build a customer CRM that syncs leads via Google Sheets and sends status updates over webhooks',
    chapters: [
      {
        num: '01',
        title: 'Google Identity & Google Workspace Connectors',
        body: 'Integrate sign-in with Google, Gmail, Drive, Sheets, and Calendar using scoped OAuth flows and clean Bearer authorization.',
      },
      {
        num: '02',
        title: 'Managed PostgreSQL & Drizzle ORM Persistence',
        body: 'Store structured business entities with parameterized SQL queries, owner/workspace scoping, and clean migration workflows.',
      },
      {
        num: '03',
        title: 'GitHub & Custom REST / Webhook Endpoints',
        body: 'Connect external SaaS services via server-side API keys, encrypted vault entries, and outbound signed webhook notifications.',
      },
      {
        num: '04',
        title: 'Environment Isolation Across Dev & Production',
        body: 'Separate local preview credentials from production VPS domain secrets automatically without editing source files during deployment.',
      },
    ],
  },
};

type PipelineAgentKey = 'architect' | 'coder' | 'debugger';
type ConnectorFilterKey = 'all' | 'auth' | 'workspace' | 'data';

const CONNECTOR_CATALOG = [
  { name: 'Google OAuth & Workspace', group: 'workspace', detail: 'Sign-In, Gmail, Drive, Sheets & Calendar via Bearer OAuth' },
  { name: 'PostgreSQL / Cloud SQL', group: 'data', detail: 'Parameterized Drizzle ORM queries with workspace isolation' },
  { name: 'GitHub Repositories', group: 'auth', detail: 'OAuth identity & clean TypeScript repository export' },
  { name: 'AzamPay / Selcom / M-Pesa', group: 'data', detail: 'Server-verified STK push & local currency settlement' },
  { name: 'Stripe & PayPal', group: 'data', detail: 'Tokenized international subscriptions & top-up webhooks' },
  { name: 'Custom REST & Webhooks', group: 'workspace', detail: 'Server-proxied third-party APIs with encrypted vault keys' },
];

export const ResourcesPage: React.FC<ResourcesPageProps> = ({
  slug,
  domainConfig,
  solutionsPages,
  isAuthenticated,
  onSelectResource,
  onBackHome,
  onOpenAuth,
  onStartWithPrompt,
  onOpenSolution,
  onOpenCapabilities,
  onOpenCommunity,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
  onOpenLegal,
}) => {
  const [hostingMode, setHostingMode] = useState<'subdomain' | 'custom'>('custom');
  const [agentStep, setAgentStep] = useState<PipelineAgentKey>('architect');
  const [paymentRegion, setPaymentRegion] = useState<'tz' | 'global'>('tz');
  const [connectorFilter, setConnectorFilter] = useState<ConnectorFilterKey>('all');
  const [promptInput, setPromptInput] = useState('');

  const guide = RESOURCE_GUIDES[slug] ?? RESOURCE_GUIDES.hosting;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setPromptInput(guide.promptSuggestion);
  }, [slug, guide.promptSuggestion]);

  const handlePromptLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promptInput.trim();
    if (!cleaned) {
      onOpenAuth('signup');
      return;
    }
    onStartWithPrompt(cleaned, 'build');
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] text-slate-900 overflow-x-hidden selection:bg-[#0B57D0]/15 selection:text-[#0B1F4A]">
      <PublicPageHeader
        activeSection="resources"
        activeResourceSlug={slug}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={onOpenCapabilities}
        onOpenCommunity={onOpenCommunity}
        onOpenResource={onSelectResource}
        onOpenPricing={onOpenPricing}
        onOpenSecurity={onOpenSecurity}
        onOpenFounderGuide={onOpenFounderGuide}
      />

      {/* RESOURCE SWITCHER RIBBON */}
      <div className="border-b border-slate-200/80 bg-white/75 px-4 sm:px-8 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {RESOURCE_MENU_ITEMS.map((item) => {
              const active = item.slug === slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => onSelectResource(item.slug)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B1F4A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  {item.title}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onOpenFounderGuide}
            className="text-xs font-semibold text-[#0B57D0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Founder Security Guide →
          </button>
        </div>
      </div>

      {/* 1. HERO SECTION */}
      <section className="relative pt-14 pb-12 px-4 sm:px-8 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-80"
          style={{
            background:
              'radial-gradient(56% 72% at 50% 0%, rgba(11, 87, 208, 0.11) 0%, rgba(56, 189, 248, 0.06) 46%, rgba(250, 249, 246, 0) 84%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
          <div className="text-xs sm:text-sm font-semibold text-[#0B57D0] flex items-center justify-center gap-2">
            {slug === 'hosting' && <Cloud className="w-4 h-4" />}
            {slug === 'architecture' && <Cpu className="w-4 h-4" />}
            {slug === 'payments' && <Wallet className="w-4 h-4" />}
            {slug === 'connectors' && <Globe className="w-4 h-4" />}
            <span>{guide.kicker}</span>
          </div>

          <motion.h1
            key={slug}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold tracking-tight text-slate-950 leading-[1.06]"
            style={{ fontSize: 'clamp(2.2rem, 4.6vw, 3.6rem)', textWrap: 'balance' }}
          >
            {guide.headline}
          </motion.h1>

          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
            {guide.subtitle}
          </p>
        </div>
      </section>

      {/* 2. TAILORED INTERACTIVE EXPLORER PER RESOURCE SLUG */}
      <section className="px-4 sm:px-8 pb-14 max-w-5xl mx-auto">
        {slug === 'hosting' && (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                  Interactive Domain &amp; SSL Routing Explorer
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Compare instant *.{domainConfig.publishDomain} previews with your own custom company domain.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setHostingMode('subdomain')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    hostingMode === 'subdomain'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Instant *.{domainConfig.publishDomain}
                </button>
                <button
                  type="button"
                  onClick={() => setHostingMode('custom')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    hostingMode === 'custom'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Custom Domain
                </button>
              </div>
            </div>

            {hostingMode === 'subdomain' ? (
              <div className="grid sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-1">
                  <div className="text-slate-500">Assigned URL</div>
                  <div className="font-mono font-bold text-slate-950">
                    yourapp.{domainConfig.publishDomain}
                  </div>
                  <div className="text-emerald-700 font-medium">Zero DNS setup needed</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-1">
                  <div className="text-slate-500">Pre-Deploy Analyzer</div>
                  <div className="font-bold text-slate-950 tabular-nums">15 seconds</div>
                  <div className="text-slate-600">Validates React/Vite entry &amp; bundle</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-1">
                  <div className="text-slate-500">Code Portability</div>
                  <div className="font-bold text-slate-950">Full Vite ZIP Export</div>
                  <div className="text-slate-600">Download project source anytime</div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-3 px-4 font-semibold">Record Type</th>
                        <th className="py-3 px-4 font-semibold">Host / Name</th>
                        <th className="py-3 px-4 font-semibold">Target Value</th>
                        <th className="py-3 px-4 font-semibold">TLS / SSL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 font-mono text-slate-800">
                      <tr>
                        <td className="py-3 px-4 font-semibold">A Record</td>
                        <td className="py-3 px-4">app.yourdomain.co.tz</td>
                        <td className="py-3 px-4">Your VPS IPv4 Address</td>
                        <td className="py-3 px-4 font-sans text-emerald-700 font-semibold">
                          Auto SSL (Let&apos;s Encrypt)
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold">CNAME</td>
                        <td className="py-3 px-4">www.yourdomain.co.tz</td>
                        <td className="py-3 px-4">{domainConfig.publishDomain}</td>
                        <td className="py-3 px-4 font-sans text-emerald-700 font-semibold">
                          HTTPS Redirect Enforced
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-[#0B57D0]" />
                    <span>
                      Nginx reverse proxy routes port 80/443 cleanly to Node/Express on port 3000
                    </span>
                  </span>
                  <span className="font-semibold text-emerald-700">Ready for production traffic</span>
                </div>
              </div>
            )}
          </div>
        )}

        {slug === 'architecture' && (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                  Interactive 3-Agent Pipeline Inspector
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any stage to see how Selvix turns your prompt into clean, verified TypeScript code.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                {(
                  [
                    { key: 'architect', label: '01. Architect' },
                    { key: 'coder', label: '02. Coder' },
                    { key: 'debugger', label: '03. Auto-Debugger' },
                  ] as Array<{ key: PipelineAgentKey; label: string }>
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAgentStep(item.key)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      agentStep === item.key
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-5 space-y-2.5">
                {agentStep === 'architect' && (
                  <>
                    <div className="text-xs font-semibold text-[#0B57D0]">
                      Stage 01 · Intent &amp; Blueprint
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-950">
                      Maps routes, tables &amp; full project context
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Reads your existing project tree and prior chat messages, extracts requirements from uploaded screenshots, and produces a step-by-step architecture plan before modifying files.
                    </p>
                  </>
                )}
                {agentStep === 'coder' && (
                  <>
                    <div className="text-xs font-semibold text-[#0B57D0]">
                      Stage 02 · Multi-File Engineering
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-950">
                      Writes clean React, Tailwind &amp; Express modules
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Applies targeted create, update, and delete file mutations across components, services, and backend API routes while preserving existing working logic.
                    </p>
                  </>
                )}
                {agentStep === 'debugger' && (
                  <>
                    <div className="text-xs font-semibold text-emerald-700">
                      Stage 03 · Self-Healing Verification
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-950">
                      Repairs runtime or syntax errors at 0 credit cost
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Whenever esbuild or TypeScript surfaces an error in preview, Auto-Fix isolates the broken file and repairs it free of charge — alongside One-Click Undo snapshots.
                    </p>
                  </>
                )}
              </div>

              <div className="md:col-span-7 rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-slate-500 pb-2 border-b border-slate-200/80">
                  <span className="font-semibold text-slate-900">
                    Execution Trace · {agentStep.toUpperCase()}
                  </span>
                  <RefreshCw className="w-3.5 h-3.5 text-[#0B57D0]" />
                </div>
                {agentStep === 'architect' && (
                  <div className="space-y-1.5 font-mono text-[11px] text-slate-700">
                    <div>→ Loaded conversationHistory + project file map</div>
                    <div>→ Planned schema: projects, orders, audit_trail</div>
                    <div className="text-emerald-700">✓ Plan emitted cleanly to chat thread</div>
                  </div>
                )}
                {agentStep === 'coder' && (
                  <div className="space-y-1.5 font-mono text-[11px] text-slate-700">
                    <div>CREATE src/pages/OrdersDashboard.tsx</div>
                    <div>UPDATE src/App.tsx (wired route &amp; state)</div>
                    <div className="text-emerald-700">✓ Version checkpoint saved automatically</div>
                  </div>
                )}
                {agentStep === 'debugger' && (
                  <div className="space-y-1.5 font-mono text-[11px] text-slate-700">
                    <div>CHECK esbuild preview bundle &amp; imports</div>
                    <div>FIX resolved TypeScript symbol mismatch</div>
                    <div className="text-emerald-700">✓ 0 credits deducted for Auto-Fix repair</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {slug === 'payments' && (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                  Interactive Checkout Corridor Preview
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Switch regions to see how payment gateways and currencies adapt automatically.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentRegion('tz')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    paymentRegion === 'tz' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  East Africa (TZS / KES)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentRegion('global')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    paymentRegion === 'global'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  International (USD / EUR)
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              {(paymentRegion === 'tz'
                ? [
                    { name: 'Vodacom M-Pesa & Mixx', detail: 'Instant mobile push in TZS & KES' },
                    { name: 'Airtel Money & HaloPesa', detail: 'Direct wallet confirmation webhooks' },
                    { name: 'AzamPay & Selcom', detail: 'Verified merchant gateway aggregation' },
                  ]
                : [
                    { name: 'Stripe Card Processing', detail: 'Visa, Mastercard & Apple Pay in USD/EUR' },
                    { name: 'PayPal Checkout', detail: 'Global buyer wallet & instant receipts' },
                    { name: 'Flutterwave Multi-Rail', detail: 'Cross-border African & global cards' },
                  ]
              ).map((item) => (
                <div
                  key={item.name}
                  className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-1.5"
                >
                  <div className="font-bold text-slate-950">{item.name}</div>
                  <div className="text-slate-600">{item.detail}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {slug === 'connectors' && (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                  Server-Protected Connectors &amp; OAuth Flows
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filter integrations ready to attach to your generated Express + React applications.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'workspace', label: 'Google & Webhooks' },
                    { key: 'data', label: 'DB & Payments' },
                    { key: 'auth', label: 'Identity' },
                  ] as Array<{ key: ConnectorFilterKey; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setConnectorFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      connectorFilter === tab.key
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {CONNECTOR_CATALOG.filter(
                (item) => connectorFilter === 'all' || item.group === connectorFilter
              ).map((item) => (
                <div
                  key={item.name}
                  className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-950">{item.name}</span>
                    <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  </div>
                  <p className="text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. NUMBERED ENGINEERING CHAPTERS */}
      <section className="px-4 sm:px-8 pb-14 max-w-5xl mx-auto space-y-6">
        <div className="grid md:grid-cols-2 gap-5">
          {guide.chapters.map((chap) => (
            <div
              key={chap.num}
              className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 space-y-3"
            >
              <div className="text-xs font-bold text-[#0B57D0] tabular-nums">
                {chap.num}. Technical Standard
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                {chap.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{chap.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. LAUNCH PROMPT DIRECTLY FROM RESOURCE GUIDE */}
      <section className="px-4 sm:px-8 pb-20 max-w-4xl mx-auto text-center space-y-5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
          <ShieldCheck className="w-4 h-4 text-[#0B57D0]" />
          <span>Try it inside Selvix AI Builder</span>
        </div>
        <h2
          className="font-display font-bold tracking-tight text-slate-950"
          style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.4rem)', textWrap: 'balance' }}
        >
          Launch a workspace using this architecture right now.
        </h2>

        <form
          onSubmit={handlePromptLaunch}
          className="max-w-2xl mx-auto rounded-3xl border border-slate-300 bg-white p-4 shadow-sm text-left space-y-3"
        >
          <textarea
            rows={2}
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Includes persistent chat history &amp; snapshots</span>
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Build with Selvix</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs">
          <button
            type="button"
            onClick={onOpenCapabilities}
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#0B57D0] cursor-pointer"
          >
            <span>Explore all capabilities</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenPricing}
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#0B57D0] cursor-pointer"
          >
            <span>Compare plans &amp; pricing</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      <PublicPageFooter
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={onOpenCapabilities}
        onOpenCommunity={onOpenCommunity}
        onOpenResource={onSelectResource}
        onOpenPricing={onOpenPricing}
        onOpenSecurity={onOpenSecurity}
        onOpenFounderGuide={onOpenFounderGuide}
        onOpenLegal={onOpenLegal}
      />
    </div>
  );
};
