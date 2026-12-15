import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Gift,
  Globe,
  Layers,
  Loader2,
  Send,
  Users,
  X,
} from 'lucide-react';
import type {
  CustomerStoryDTO,
  DomainConfigDTO,
  PlatformTemplateSummary,
  ReferralSettingsDTO,
  ResourceSlug,
  SolutionPageDTO,
  TemplateDefinition,
} from '../../shared/types/models.ts';
import { PublicPageFooter } from '../components/PublicPageFooter.tsx';
import { PublicPageHeader } from '../components/PublicPageHeader.tsx';
import { submitPublicDemoRequest } from '../services/adminApi.ts';

interface CommunityPageProps {
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  customerStories?: CustomerStoryDTO[];
  templatesCatalog?: PlatformTemplateSummary[];
  referralOffer?: ReferralSettingsDTO;
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onStartWithPrompt: (prompt: string, mode: 'build' | 'plan') => void;
  onStartWithTemplate: (tpl: TemplateDefinition) => void;
  onOpenSolution: (slug: string) => void;
  onOpenCapabilities: () => void;
  onOpenResource: (slug: ResourceSlug) => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

type BlueprintCategory = 'all' | 'commerce' | 'ops' | 'education' | 'agency';

interface CommunityBlueprint {
  id: string;
  category: Exclude<BlueprintCategory, 'all'>;
  categoryLabel: string;
  title: string;
  summary: string;
  stack: string;
  prompt: string;
}

const COMMUNITY_BLUEPRINTS: CommunityBlueprint[] = [
  {
    id: 'bp-mpesa-shop',
    category: 'commerce',
    categoryLabel: 'Commerce & Fintech',
    title: 'Multi-Currency Storefront with M-Pesa Checkout',
    summary:
      'Product catalog, shopping bag, regional TZS/KES/USD pricing switcher, order tracking, and mobile-money checkout flow.',
    stack: 'React · TypeScript · M-Pesa / AzamPay API',
    prompt:
      'Build an East Africa multi-currency e-commerce storefront supporting TZS, KES, and USD with shopping cart, M-Pesa STK checkout flow, and order status tracker',
  },
  {
    id: 'bp-sacco-ledger',
    category: 'commerce',
    categoryLabel: 'Commerce & Fintech',
    title: 'SACCO & Microfinance Member Portal',
    summary:
      'Member savings ledger, loan installment schedules, guarantor approvals, and downloadable receipt statements.',
    stack: 'PostgreSQL · Role-Based Access · Charts',
    prompt:
      'Create a SACCO & microfinance member portal with savings deposits, loan repayment schedule table, guarantor approvals, and member statement view',
  },
  {
    id: 'bp-fleet-dispatch',
    category: 'ops',
    categoryLabel: 'Internal Ops',
    title: 'Fleet Dispatch & Proof-of-Delivery Tracker',
    summary:
      'Assign drivers, monitor active regional routes, log fuel expenses, and verify delivery confirmations.',
    stack: 'Express API · PostgreSQL · Live Status',
    prompt:
      'Build an East Africa logistics fleet dispatch board with active trip table, driver assignments, proof-of-delivery status, and fuel expense logs',
  },
  {
    id: 'bp-inventory-crm',
    category: 'ops',
    categoryLabel: 'Internal Ops',
    title: 'Wholesale Inventory & Supplier PO Hub',
    summary:
      'Low-stock alerts, purchase order approvals, supplier price comparison, and multi-warehouse transfer history.',
    stack: 'React · Drizzle PostgreSQL · RBAC',
    prompt:
      'Build a wholesale inventory and supplier purchase order dashboard with low-stock threshold alerts, warehouse filter, and approval workflow',
  },
  {
    id: 'bp-school-fees',
    category: 'education',
    categoryLabel: 'Education & Clinics',
    title: 'School Admissions & Parent Fee Portal',
    summary:
      'Term fee balances, parent payment receipts, student attendance calendar, and teacher announcements.',
    stack: 'Auth · Parent & Bursar Roles · Print Receipts',
    prompt:
      'Create a school fee and parent portal with student term invoice ledger, mobile money receipt verification, and class timetable view',
  },
  {
    id: 'bp-clinic-booking',
    category: 'education',
    categoryLabel: 'Education & Clinics',
    title: 'Outpatient Clinic Booking & Triage Desk',
    summary:
      'Doctor availability slots, patient intake queue, lab test status tracking, and billing invoice summary.',
    stack: 'TypeScript · Appointment Scheduler · RBAC',
    prompt:
      'Create an outpatient clinic booking and patient intake portal with doctor schedule slots, triage queue status, and consultation invoice receipt',
  },
  {
    id: 'bp-agency-portal',
    category: 'agency',
    categoryLabel: 'Agencies & Client Sites',
    title: 'Agency Client Delivery & Milestone Portal',
    summary:
      'Client project milestones, asset sign-off checklists, change request intake, and recurring retainer billing view.',
    stack: 'Invite Auth · Collaborator Permissions',
    prompt:
      'Build a client delivery portal for a digital agency with project milestone tracker, deliverable sign-off checklist, and invoice history',
  },
  {
    id: 'bp-booking-landing',
    category: 'agency',
    categoryLabel: 'Agencies & Client Sites',
    title: 'Hospitality Lodge & Safari Booking Site',
    summary:
      'Editorial suite showcase, seasonal availability calendar, group inquiry builder, and direct WhatsApp concierge link.',
    stack: 'Responsive Showcase · Availability Form',
    prompt:
      'Build a luxury boutique lodge and safari booking website with suite comparison, date availability inquiry form, and itinerary builder',
  },
];

const CATEGORY_TABS: Array<{ key: BlueprintCategory; label: string }> = [
  { key: 'all', label: 'All Blueprints' },
  { key: 'commerce', label: 'Commerce & Fintech' },
  { key: 'ops', label: 'Internal Ops' },
  { key: 'education', label: 'Education & Clinics' },
  { key: 'agency', label: 'Agencies & Client Sites' },
];

export const CommunityPage: React.FC<CommunityPageProps> = ({
  domainConfig,
  solutionsPages,
  customerStories,
  templatesCatalog,
  referralOffer,
  isAuthenticated,
  onBackHome,
  onOpenAuth,
  onStartWithPrompt,
  onStartWithTemplate,
  onOpenSolution,
  onOpenCapabilities,
  onOpenResource,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
  onOpenLegal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<BlueprintCategory>('all');
  const [expandedStoryId, setExpandedStoryId] = useState<string | null>(null);

  // Showcase submission modal
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitForm, setSubmitForm] = useState({
    fullName: '',
    email: '',
    projectName: '',
    liveUrl: '',
    summary: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const filteredBlueprints = useMemo(() => {
    if (selectedCategory === 'all') return COMMUNITY_BLUEPRINTS;
    return COMMUNITY_BLUEPRINTS.filter((b) => b.category === selectedCategory);
  }, [selectedCategory]);

  const activeStories = useMemo(
    () => (customerStories ?? []).filter((s) => s.isActive),
    [customerStories]
  );

  const activeTemplates = useMemo(
    () => (templatesCatalog ?? []).filter((t) => t.isActive),
    [templatesCatalog]
  );

  const rewardCredits = referralOffer?.referrerRewardCredits ?? 100;
  const inviteeBonus = referralOffer?.inviteeBonusCredits ?? 25;

  const handleShowcaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await submitPublicDemoRequest({
        fullName: submitForm.fullName,
        email: submitForm.email,
        company: submitForm.projectName,
        teamSize: submitForm.liveUrl || 'Community Showcase',
        notes: submitForm.summary,
        solutionSlug: 'community-showcase-submission',
      });
      setSubmittedMsg(
        res.message ||
          'Thank you! Your app submission has been received for our community showcase review.'
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit showcase app.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] text-slate-900 overflow-x-hidden selection:bg-[#0B57D0]/15 selection:text-[#0B1F4A]">
      <PublicPageHeader
        activeSection="community"
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={onOpenCapabilities}
        onOpenCommunity={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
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
              'radial-gradient(56% 72% at 50% 0%, rgba(11, 87, 208, 0.11) 0%, rgba(236, 72, 153, 0.06) 46%, rgba(250, 249, 246, 0) 84%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
          <div className="text-xs sm:text-sm font-semibold text-[#0B57D0] flex items-center justify-center gap-2">
            <Users className="w-4 h-4" />
            <span>Selvix Builder Community</span>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold tracking-tight text-slate-950 leading-[1.06]"
            style={{ fontSize: 'clamp(2.25rem, 4.8vw, 3.85rem)', textWrap: 'balance' }}
          >
            Build together, remix real blueprints, and ship faster.
          </motion.h1>

          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Explore ready-to-launch prompt blueprints shared for founders, product teams, and agencies across East Africa and global markets — or submit your live Selvix build to be featured.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-11 px-6 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open builder workspace' : 'Join & start building'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedMsg(null);
                setSubmitError(null);
                setSubmitModalOpen(true);
              }}
              className="h-11 px-6 rounded-full border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit a live app
            </button>
          </div>
        </div>
      </section>

      {/* 2. OPEN PROMPT BLUEPRINTS (CLICK TO LAUNCH DIRECTLY IN BUILDER) */}
      <section className="px-4 sm:px-8 pb-14 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              Open Blueprint Prompts
            </h2>
            <p className="text-sm text-slate-600">
              Select any curated prompt blueprint below to launch a tailored workspace build immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-slate-200">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedCategory(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === tab.key
                    ? 'bg-[#0B1F4A] text-white'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {filteredBlueprints.map((bp) => (
            <div
              key={bp.id}
              className="rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 hover:border-[#0B57D0]/50 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="text-xs text-slate-500">
                  {bp.categoryLabel} · {bp.stack}
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                  {bp.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{bp.summary}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-slate-500 truncate">
                  Ready in Build mode
                </span>
                <button
                  type="button"
                  onClick={() => onStartWithPrompt(bp.prompt, 'build')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Build from blueprint</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. REAL ADMIN-PUBLISHED TEMPLATES (ONLY WHEN AVAILABLE) */}
      {activeTemplates.length > 0 && (
        <section className="px-4 sm:px-8 pb-14 max-w-6xl mx-auto space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
              Starter Templates Gallery
            </h2>
            <p className="text-sm text-slate-600">
              Official multi-file React starter kits published inside Selvix AI Builder.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  const def: TemplateDefinition = {
                    id: tpl.id,
                    name: tpl.name,
                    category: tpl.category,
                    tagline: tpl.tagline,
                    description: tpl.description,
                    targetUseCase: tpl.targetUseCase,
                    previewImage: tpl.previewImage,
                    files: tpl.files ?? {},
                  };
                  onStartWithTemplate(def);
                }}
                className="text-left rounded-3xl border border-slate-200/90 bg-white overflow-hidden hover:border-[#0B57D0]/60 transition-colors flex flex-col cursor-pointer"
              >
                <div className="aspect-[16/10] bg-gradient-to-br from-[#0B57D0]/10 to-orange-500/10 flex items-center justify-center overflow-hidden">
                  {tpl.previewImage ? (
                    <img
                      src={tpl.previewImage}
                      alt={tpl.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Code2 className="w-7 h-7 text-[#0B57D0]" />
                  )}
                </div>
                <div className="p-5 space-y-1.5">
                  <div className="text-xs text-slate-500">{tpl.category}</div>
                  <div className="font-display text-base font-bold text-slate-950">
                    {tpl.name}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{tpl.tagline}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. REAL CUSTOMER STORIES OR HONEST SHOWCASE SUBMISSION CALLOUT */}
      <section className="px-4 sm:px-8 pb-14 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Customer Stories &amp; Production Launches
            </h2>
            <p className="text-sm text-slate-600">
              Verified apps built and deployed by teams using Selvix AI Builder.
            </p>
          </div>
        </div>

        {activeStories.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-5">
            {activeStories.map((story) => {
              const isExpanded = expandedStoryId === story.id;
              return (
                <div
                  key={story.id}
                  className="rounded-3xl border border-slate-200/90 bg-white overflow-hidden flex flex-col justify-between"
                >
                  {story.imageUrl && (
                    <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                      <img
                        src={story.imageUrl}
                        alt={story.company}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-display font-bold text-sm text-[#0B57D0]">
                        {story.company}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedStoryId(isExpanded ? null : story.id)}
                        className="text-xs font-semibold text-slate-700 hover:text-[#0B57D0] cursor-pointer"
                      >
                        {isExpanded ? 'Hide narrative' : 'Read full story'}
                      </button>
                    </div>

                    <h3 className="font-display text-xl font-bold text-slate-950 leading-snug">
                      {story.headline || story.summary}
                    </h3>

                    {story.metrics.length > 0 && (
                      <div className="grid grid-cols-3 gap-3 pt-1 border-t border-slate-100">
                        {story.metrics.slice(0, 3).map((m, idx) => (
                          <div key={`${story.id}-${idx}`} className="pt-2 tabular-nums">
                            <div className="font-bold text-base text-slate-950">{m.value}</div>
                            <div className="text-[11px] text-slate-500">{m.label}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.22 }}
                          className="rounded-2xl bg-[#FAF9F6] border border-slate-200 p-4 text-xs text-slate-700 space-y-2.5 leading-relaxed"
                        >
                          <p>{story.summary}</p>
                          {story.beforeText && (
                            <p>
                              <strong className="text-slate-950">Before Selvix:</strong>{' '}
                              {story.beforeText}
                            </p>
                          )}
                          {story.outcomeText && (
                            <p>
                              <strong className="text-slate-950">Outcome:</strong>{' '}
                              {story.outcomeText}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-8 sm:p-10 grid md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-8 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B57D0]">
                <Globe className="w-4 h-4" />
                <span>Showcase Directory</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                Built something on *.{domainConfig.publishDomain} or a custom domain?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                We only publish verified, real-world customer builds here. Share your deployed product link and workflow story to be featured alongside East African &amp; global startups on Selvix.
              </p>
            </div>
            <div className="md:col-span-4 flex md:justify-end">
              <button
                type="button"
                onClick={() => {
                  setSubmittedMsg(null);
                  setSubmitError(null);
                  setSubmitModalOpen(true);
                }}
                className="h-11 px-6 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Submit Your App
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. COMMUNITY REFERRAL PROGRAM & COLLABORATION */}
      <section className="px-4 sm:px-8 pb-20 max-w-6xl mx-auto">
        <div className="rounded-3xl border border-slate-200/90 bg-[#F3F2EE] p-7 sm:p-10 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B57D0]">
              <Gift className="w-4 h-4" />
              <span>Creator Referral Program</span>
            </div>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              Invite builders, earn {rewardCredits} credits per verified team.
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every Selvix workspace includes a unique referral link. When a teammate or fellow founder signs up with your link and runs their first AI build, you receive{' '}
              <span className="font-semibold text-slate-900 tabular-nums">{rewardCredits} credits</span>{' '}
              and they start with{' '}
              <span className="font-semibold text-slate-900 tabular-nums">{inviteeBonus} bonus credits</span>.
            </p>
          </div>

          <div className="md:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Layers className="w-4 h-4 text-[#0B57D0]" />
              <span>How Community Invites Work</span>
            </div>
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>01. Sign in and copy your workspace invite link from the sidebar</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>02. Collaborators also join projects free with unlimited seats</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>03. Track earned referral credits transparently in Usage</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="w-full h-10 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isAuthenticated ? 'Open referral invite in app' : 'Create account to get invite link'}
            </button>
          </div>
        </div>
      </section>

      <PublicPageFooter
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        onBackHome={onBackHome}
        onOpenAuth={onOpenAuth}
        onOpenSolution={onOpenSolution}
        onOpenCapabilities={onOpenCapabilities}
        onOpenCommunity={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenResource={onOpenResource}
        onOpenPricing={onOpenPricing}
        onOpenSecurity={onOpenSecurity}
        onOpenFounderGuide={onOpenFounderGuide}
        onOpenLegal={onOpenLegal}
      />

      {/* SUBMIT SHOWCASE APP MODAL */}
      {submitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSubmitModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Submit a Live App to Selvix Community
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Share what you built with Selvix AI Builder for showcase review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submittedMsg ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-medium text-emerald-950">{submittedMsg}</p>
                <button
                  type="button"
                  onClick={() => setSubmitModalOpen(false)}
                  className="px-5 py-2 rounded-full bg-[#0B1F4A] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleShowcaseSubmit} className="space-y-3.5">
                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {submitError}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={submitForm.fullName}
                      onChange={(e) => setSubmitForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="e.g. Juma Bakari"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Contact Email *</label>
                    <input
                      type="email"
                      required
                      value={submitForm.email}
                      onChange={(e) => setSubmitForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="you@domain.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">App / Company Name *</label>
                    <input
                      type="text"
                      required
                      value={submitForm.projectName}
                      onChange={(e) => setSubmitForm((p) => ({ ...p, projectName: e.target.value }))}
                      placeholder="e.g. Karibu Mart"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Deployed URL</label>
                    <input
                      type="text"
                      value={submitForm.liveUrl}
                      onChange={(e) => setSubmitForm((p) => ({ ...p, liveUrl: e.target.value }))}
                      placeholder={`https://app.${domainConfig.publishDomain}`}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    What does your app solve? *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={submitForm.summary}
                    onChange={(e) => setSubmitForm((p) => ({ ...p, summary: e.target.value }))}
                    placeholder="Describe who uses it, what stack/payments are connected, and results achieved..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-full bg-[#0B1F4A] hover:bg-[#0B57D0] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Submit for showcase</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
