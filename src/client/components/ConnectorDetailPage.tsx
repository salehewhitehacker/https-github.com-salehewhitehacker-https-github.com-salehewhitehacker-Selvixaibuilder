import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  Layers,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  ConnectorAccessScope,
  ConnectorApprovalMode,
  ConnectorEnvironment,
  Project,
  UserIntegrationConnectionDTO,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../shared/types/models.ts';
import { BrandMarkSvg } from './BrandMarkSvg.tsx';
import { SnippeDocsPanel } from './SnippeDocsPanel.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

export type ConnectorDetailMode = 'unconnected' | 'setup' | 'connecting_success' | 'connected';

interface ConnectorDetailPageProps {
  item: WorkspaceIntegrationCatalogItemDTO;
  connection?: UserIntegrationConnectionDTO;
  initialMode: ConnectorDetailMode;
  projects: Project[];
  userName: string;
  userEmail: string;
  userAvatarUrl?: string | null;
  userWorkspaceName?: string;
  googleConnecting?: boolean;
  googleWorkspaceSlot?: React.ReactNode;
  onBack: () => void;
  onGlobalSearch?: (query: string) => void;
  onConnectGoogleOAuth: (item: WorkspaceIntegrationCatalogItemDTO) => Promise<void>;
  onSaveApiKeyConnection: (payload: {
    integrationId: string;
    accountLabel: string;
    apiKey: string;
    environment: ConnectorEnvironment;
    publicClientId?: string;
    accessScope: ConnectorAccessScope;
  }) => Promise<UserIntegrationConnectionDTO>;
  onUpdateConnection: (
    integrationId: string,
    payload: {
      accountLabel?: string;
      environment?: ConnectorEnvironment;
      publicClientId?: string;
      accessScope?: ConnectorAccessScope;
      approvalMode?: ConnectorApprovalMode;
      linkedProjectIds?: string[];
    }
  ) => Promise<UserIntegrationConnectionDTO>;
  onDeleteConnection: (integrationId: string, displayName: string) => Promise<void>;
}

function safeHref(raw?: string | null): string | null {
  const val = (raw ?? '').trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function displayHost(raw?: string | null): string {
  const href = safeHref(raw);
  if (!href) return '';
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
}

function formatCreatedDate(iso?: string): string {
  if (!iso) return 'Today';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Today';
  }
}

function getPromptExamplesForConnector(item: WorkspaceIntegrationCatalogItemDTO): {
  title: string;
  prompt: string;
  gradient: string;
}[] {
  if (item.id === 'google_maps') {
    return [
      {
        title: 'Store Locator',
        prompt: `Add a store locator for my three shops using ${item.name}`,
        gradient: 'from-[#0F172A] via-[#3B0764] to-[#EC4899]',
      },
      {
        title: 'Delivery Routing',
        prompt: `Calculate courier travel time and live distance with ${item.name}`,
        gradient: 'from-[#F97316] via-[#EC4899] to-[#6366F1]',
      },
    ];
  }
  if (item.id === 'paypal' || item.id === 'stripe' || item.id === 'azampay' || item.id === 'snippe') {
    return [
      {
        title: 'Checkout Flow',
        prompt: `Add a fast checkout button and receipt page using ${item.name}`,
        gradient: 'from-[#0B1F4A] via-[#0B57D0] to-[#38BDF8]',
      },
      {
        title: 'Subscription Billing',
        prompt: `Collect monthly plan payments and manage invoices with ${item.name}`,
        gradient: 'from-[#312E81] via-[#6366F1] to-[#F97316]',
      },
    ];
  }
  if (item.googleService === 'gmail' || item.id === 'resend') {
    return [
      {
        title: 'Welcome Emails',
        prompt: `Send an automated welcome email to every new signup via ${item.name}`,
        gradient: 'from-[#0F172A] via-[#0B57D0] to-[#EC4899]',
      },
      {
        title: 'Order Receipts',
        prompt: `Email instant order confirmations and receipts using ${item.name}`,
        gradient: 'from-[#EA4335] via-[#F97316] to-[#FACC15]',
      },
    ];
  }
  return [
    {
      title: 'Quick Workflow',
      prompt: `Integrate ${item.name} into my workspace project and sync live data`,
      gradient: 'from-[#0B1F4A] via-[#2563EB] to-[#38BDF8]',
    },
    {
      title: 'Smart Automation',
      prompt: `Trigger real-time updates whenever a user submits a form using ${item.name}`,
      gradient: 'from-[#4C1D95] via-[#EC4899] to-[#F97316]',
    },
  ];
}

export const ConnectorDetailPage: React.FC<ConnectorDetailPageProps> = ({
  item,
  connection,
  initialMode,
  projects,
  userName,
  userEmail,
  userAvatarUrl,
  userWorkspaceName,
  googleConnecting = false,
  googleWorkspaceSlot,
  onBack,
  onGlobalSearch,
  onConnectGoogleOAuth,
  onSaveApiKeyConnection,
  onUpdateConnection,
  onDeleteConnection,
}) => {
  const [mode, setMode] = useState<ConnectorDetailMode>(initialMode);
  const [searchText, setSearchText] = useState('');
  const [connectMenuOpen, setConnectMenuOpen] = useState(false);

  // Setup form state
  const [displayName, setDisplayName] = useState(
    connection?.accountLabel || `${item.name} Connection`
  );
  const [environment, setEnvironment] = useState<ConnectorEnvironment>(
    connection?.environment || 'sandbox'
  );
  const [publicClientId, setPublicClientId] = useState(connection?.publicClientId || '');
  const [secretInput, setSecretInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [accessScopeDraft, setAccessScopeDraft] = useState<ConnectorAccessScope>(
    connection?.accessScope || 'workspace'
  );
  const [setupScopeEditing, setSetupScopeEditing] = useState(false);
  const [savingSetup, setSavingSetup] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  // Success toast & animation state
  const [showSuccessToast, setShowSuccessToast] = useState(true);

  // Connected view expandable sections & sheets
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(connection?.accountLabel || item.name);
  const [creditsExpanded, setCreditsExpanded] = useState(false);
  const [creditsRange, setCreditsRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [scopeExpanded, setScopeExpanded] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(false);
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [transferEmail, setTransferEmail] = useState('');
  const [replaceSheetOpen, setReplaceSheetOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [updatingField, setUpdatingField] = useState(false);
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, item.id]);

  useEffect(() => {
    if (connection?.accountLabel) {
      setDisplayName(connection.accountLabel);
      setTitleDraft(connection.accountLabel);
    } else {
      setDisplayName(`${item.name} Connection`);
      setTitleDraft(item.name);
    }
    setEnvironment(connection?.environment || 'sandbox');
    setPublicClientId(connection?.publicClientId || '');
    setAccessScopeDraft(connection?.accessScope || 'workspace');
  }, [connection?.id, connection?.accountLabel, connection?.environment, connection?.publicClientId, connection?.accessScope, item.name]);

  // Auto-advance from shake animation success screen into connected details
  useEffect(() => {
    if (mode !== 'connecting_success') return;
    setShowSuccessToast(true);
    const timer = window.setTimeout(() => {
      setMode('connected');
    }, 1900);
    return () => window.clearTimeout(timer);
  }, [mode]);

  const isConnected = connection?.status === 'connected';
  const linkedIds = connection?.linkedProjectIds ?? [];
  const linkedSet = useMemo(() => new Set(linkedIds), [linkedIds]);
  const promptCards = useMemo(() => getPromptExamplesForConnector(item), [item]);

  const docsHref = safeHref(item.docsUrl);
  const termsHref = safeHref(item.termsUrl);
  const pricingHref = safeHref(item.pricingUrl);
  const rulesHref = safeHref(item.providerRulesUrl);
  const credsHref = safeHref(item.credentialsUrl);
  const createdByHref = safeHref(item.createdByUrl) || 'https://www.google.com';
  const createdByLabel =
    item.createdByLabel ||
    (item.category === 'Google Workspace' ? 'Selvix AI by Google' : item.name);

  const initials = (userName || userEmail || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const flashFeedback = (msg: string) => {
    setInlineFeedback(msg);
    window.setTimeout(() => {
      setInlineFeedback((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const handlePrimaryConnectClick = async () => {
    setConnectMenuOpen(false);
    if (item.authType === 'google_oauth') {
      try {
        await onConnectGoogleOAuth(item);
        setMode('connecting_success');
      } catch {
        // Error surfaced by parent banner
      }
      return;
    }
    setSetupError(null);
    setSecretInput('');
    setMode('setup');
  };

  const handleSubmitSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInput.trim() || secretInput.trim().length < 4) {
      setSetupError(`Please enter a valid ${item.apiKeyLabel || 'API key / secret'}.`);
      return;
    }
    setSavingSetup(true);
    setSetupError(null);
    try {
      await onSaveApiKeyConnection({
        integrationId: item.id,
        accountLabel: displayName.trim() || `${item.name} Connection`,
        apiKey: secretInput.trim(),
        environment,
        publicClientId: publicClientId.trim() || undefined,
        accessScope: accessScopeDraft,
      });
      setSecretInput('');
      setMode('connecting_success');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Unable to save connection.');
    } finally {
      setSavingSetup(false);
    }
  };

  const handleUpdatePatch = async (
    patch: Parameters<ConnectorDetailPageProps['onUpdateConnection']>[1],
    feedbackLabel?: string
  ) => {
    if (!connection) return;
    setUpdatingField(true);
    try {
      await onUpdateConnection(item.id, patch);
      if (feedbackLabel) flashFeedback(feedbackLabel);
    } catch {
      // Handled by parent banner
    } finally {
      setUpdatingField(false);
    }
  };

  const handleToggleProjectLink = async (projectId: string) => {
    const next = new Set(linkedSet);
    if (next.has(projectId)) {
      next.delete(projectId);
    } else {
      next.add(projectId);
    }
    await handleUpdatePatch({ linkedProjectIds: Array.from(next) }, 'Project access updated.');
  };

  const scopeSummaryLabel =
    (connection?.accessScope || accessScopeDraft) === 'private'
      ? 'Only you'
      : (connection?.accessScope || accessScopeDraft) === 'restricted'
      ? 'Specific workspace members'
      : 'All workspace members';

  // Full-screen Connection Success Transition with Shake Animation (Image 4)
  if (mode === 'connecting_success') {
    return (
      <div className="flex-1 min-h-full bg-white dark:bg-[#05070D] flex flex-col items-center justify-center relative px-6 py-12 overflow-hidden">
        {showSuccessToast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-lg px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                Connection created successfully
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSuccessToast(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Close success alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Isometric Glowing Card + Shake & Ripple */}
        <div className="relative flex flex-col items-center justify-center">
          <div className="relative w-56 h-56 flex items-center justify-center">
            <div className="absolute inset-4 rounded-[36px] border-2 border-slate-200/90 dark:border-white/15 rotate-45 selvix-connector-ripple" />
            <div className="absolute inset-8 rounded-[32px] border border-slate-200 dark:border-white/10 rotate-45" />
            <div className="relative selvix-connector-shake">
              <div className="w-28 h-28 rounded-3xl rotate-45 p-[2px] bg-gradient-to-tr from-[#2563EB] via-[#EC4899] to-[#F97316] shadow-[0_22px_50px_rgba(37,99,235,0.28)]">
                <div className="w-full h-full rounded-[22px] bg-white dark:bg-[#0D1322] flex items-center justify-center border border-white/70 dark:border-white/10">
                  <div className="-rotate-45">
                    <BrandMarkSvg
                      id={item.id}
                      name={item.name}
                      logoUrl={item.logoUrl}
                      brandColor={item.brandColor}
                      size={44}
                    />
                  </div>
                </div>
              </div>
              <div className="w-28 h-4 -mt-6 mx-auto bg-slate-200/70 dark:bg-white/10 rounded-full blur-md" />
            </div>
          </div>

          <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white text-center">
            {item.name} is connected
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Preparing your workspace connection controls...
          </p>
          <button
            type="button"
            onClick={() => setMode('connected')}
            className="mt-5 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
          >
            Open connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#FAF9F6] dark:bg-[#05070D]">
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-5 sm:py-7 space-y-5">
        {/* Global Search Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onGlobalSearch?.(searchText);
          }}
          className="relative"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Ask anything"
            className="w-full pl-10 pr-4 py-2 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0B57D0]"
          />
        </form>

        {/* Breadcrumb Header */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] dark:hover:text-[#60A5FA] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Connectors</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
          {mode === 'setup' ? (
            <>
              <button
                type="button"
                onClick={() => setMode(isConnected ? 'connected' : 'unconnected')}
                className="font-medium hover:text-[#0B57D0] dark:hover:text-[#60A5FA] cursor-pointer"
              >
                {item.name}
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
              <span className="font-semibold text-slate-900 dark:text-white">New connection</span>
            </>
          ) : (
            <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span>
          )}
        </div>

        {inlineFeedback && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{inlineFeedback}</span>
          </div>
        )}

        {/* ==================== MODE 1: UNCONNECTED DETAIL PAGE ==================== */}
        {mode === 'unconnected' && (
          <div className="space-y-6">
            {/* Title + Status Badges */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-white/15 flex items-center justify-center shrink-0 shadow-xs">
                <BrandMarkSvg
                  id={item.id}
                  name={item.name}
                  logoUrl={item.logoUrl}
                  brandColor={item.brandColor}
                  size={26}
                />
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                {item.name}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Not connected
              </span>
              {item.usesCredits && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  <Layers className="w-3 h-3" />
                  <span>Uses credits</span>
                </span>
              )}
            </div>

            {/* Selvix AI Consent & Credits Info Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-2.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                {item.usesCredits ? (
                  <>
                    Enabling instructs <span className="font-semibold text-slate-900 dark:text-white">Selvix AI</span> to send data to{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span> and deduct{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">Selvix Credits</span>. You also accept the {item.name} terms.
                  </>
                ) : item.authType === 'google_oauth' ? (
                  <>
                    Enabling opens the official Google permission screen so <span className="font-semibold text-slate-900 dark:text-white">Selvix AI</span> can access only the {item.name} scopes you approve. You can revoke access anytime.
                  </>
                ) : (
                  <>
                    Enabling securely connects your <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span> credentials to <span className="font-semibold text-slate-900 dark:text-white">Selvix AI</span>. Keys are AES-256 encrypted server-side and never exposed in browser storage.
                  </>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-0.5">
                {pricingHref && (
                  <a
                    href={pricingHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                  >
                    <span>Pricing</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
                {rulesHref && (
                  <a
                    href={rulesHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                  >
                    <span>Provider rules</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Full-Width Royal-Blue Split Connect Button */}
            <div className="relative">
              <div className="flex rounded-xl overflow-hidden bg-[#1D4ED8] shadow-sm">
                <button
                  type="button"
                  disabled={googleConnecting}
                  onClick={() => void handlePrimaryConnectClick()}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {googleConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opening Google Sign-In...</span>
                    </>
                  ) : (
                    <span>Connect</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setConnectMenuOpen((v) => !v)}
                  aria-label="More connection options"
                  className="px-3 border-l border-white/20 text-white hover:bg-[#1E40AF] transition-colors cursor-pointer flex items-center justify-center"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              {connectMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-xl py-1.5 z-20 text-xs">
                  {item.authType === 'google_oauth' ? (
                    <button
                      type="button"
                      onClick={() => void handlePrimaryConnectClick()}
                      className="w-full px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      Sign in with Google OAuth
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConnectMenuOpen(false);
                        setMode('setup');
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      Connect with your own API credentials
                    </button>
                  )}
                  {docsHref && (
                    <a
                      href={docsHref}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setConnectMenuOpen(false)}
                      className="block w-full px-3.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                    >
                      View setup documentation ↗
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Description */}
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {item.description}
            </p>

            {/* Horizontal Prompt Preview Carousel */}
            <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar">
              {promptCards.map((card) => (
                <div
                  key={card.title}
                  className={`min-w-[270px] sm:min-w-[300px] rounded-2xl p-4 bg-gradient-to-br ${card.gradient} relative overflow-hidden shadow-sm shrink-0`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/80 mb-2">
                    {card.title}
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#0D1322] p-3.5 shadow-lg space-y-2">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                      {card.prompt}
                    </p>
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                      <BrandMarkSvg id={item.id} name={item.name} logoUrl={item.logoUrl} size={12} />
                      <span>{item.name}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Isometric Empty Connections Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] py-10 px-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="relative w-28 h-24 flex items-center justify-center">
                <div className="absolute top-6 w-20 h-16 rounded-2xl rotate-45 border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.03]" />
                <div className="relative w-20 h-16 rounded-2xl rotate-45 border border-dashed border-slate-300 dark:border-white/25 bg-white/90 dark:bg-[#0D1322]/90 flex items-center justify-center shadow-sm">
                  <div className="-rotate-45 opacity-45 grayscale">
                    <BrandMarkSvg id={item.id} name={item.name} logoUrl={item.logoUrl} size={24} />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  No connections yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  Connect {item.name} to use it in your projects.
                </p>
              </div>
            </div>

            {/* Footer Metadata Grid (Admin-editable URLs!) */}
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-5 text-xs">
              <div className="space-y-1">
                <div className="text-slate-500 dark:text-slate-400 font-medium">Created by</div>
                <a
                  href={createdByHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                >
                  <span>{createdByLabel}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>

              {docsHref && (
                <div className="space-y-1">
                  <div className="text-slate-500 dark:text-slate-400 font-medium">Docs</div>
                  <a
                    href={docsHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                  >
                    <span>{displayHost(docsHref) || 'Documentation'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {termsHref && (
                <div className="space-y-1">
                  <div className="text-slate-500 dark:text-slate-400 font-medium">Terms</div>
                  <a
                    href={termsHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                  >
                    <span>{displayHost(termsHref) || 'Terms'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== MODE 2: FULL-PAGE API KEY SETUP ==================== */}
        {mode === 'setup' && (
          <form onSubmit={handleSubmitSetup} className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-white/15 flex items-center justify-center shrink-0 shadow-xs">
                <BrandMarkSvg
                  id={item.id}
                  name={item.name}
                  logoUrl={item.logoUrl}
                  brandColor={item.brandColor}
                  size={26}
                />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Connect {item.name}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.category}</p>
              </div>
            </div>

            {/* App + Chat Connector Info Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-[#0B57D0]/15 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  App + chat connector
                </div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  Use your own {item.name} credentials securely across Selvix AI Builder chat and your deployed apps. Secrets are encrypted AES-256 on the server.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-5">
              {/* Display Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                  Display name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={`${item.name} Connection`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              {/* Environment Selector (PayPal, Stripe, AzamPay, Snippe) */}
              {item.supportsEnvironment && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    Environment
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'sandbox', title: 'Sandbox (testing)', sub: 'Safe test transactions' },
                        { id: 'live', title: 'Live (production)', sub: 'Real customer payments' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEnvironment(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          environment === opt.id
                            ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#070B14]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {opt.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {opt.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Client ID (Public) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Client ID
                    </label>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      Public
                    </span>
                  </div>
                  {credsHref && (
                    <a
                      href={credsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                    >
                      <span>Get credentials</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={publicClientId}
                  onChange={(e) => setPublicClientId(e.target.value)}
                  placeholder="Optional public key / client ID"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              {/* Secret / API Key with visibility toggle */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {item.apiKeyLabel || 'Secret'}
                  </label>
                  {credsHref && (
                    <a
                      href={credsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                    >
                      <span>Get secret</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showSecret ? 'text' : 'password'}
                    required
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder={item.apiKeyPlaceholder || 'Enter secret'}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Who can use it */}
              <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Who can use it
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {accessScopeDraft === 'private'
                        ? 'Only you'
                        : accessScopeDraft === 'restricted'
                        ? 'Restricted to selected members'
                        : 'All workspace members'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSetupScopeEditing((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    {setupScopeEditing ? 'Done' : 'Edit'}
                  </button>
                </div>

                {setupScopeEditing && (
                  <div className="grid sm:grid-cols-2 gap-2 pt-1">
                    {(
                      [
                        { id: 'private', label: 'Only you (private)' },
                        { id: 'workspace', label: 'All workspace members' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAccessScopeDraft(opt.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-medium text-left cursor-pointer ${
                          accessScopeDraft === opt.id
                            ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15 text-[#0B57D0] dark:text-[#60A5FA]'
                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {setupError && (
                <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {setupError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMode(isConnected ? 'connected' : 'unconnected')}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSetup}
                  className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {savingSetup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingSetup ? 'Connecting...' : 'Connect'}</span>
                </button>
              </div>
            </div>

            {item.id === 'snippe' && <SnippeDocsPanel />}
          </form>
        )}

        {/* ==================== MODE 3: CONNECTED MANAGEMENT PAGE ==================== */}
        {mode === 'connected' && (
          <div className="space-y-4">
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 dark:border-white/15 flex items-center justify-center shrink-0 shadow-xs">
                    <BrandMarkSvg
                      id={item.id}
                      name={item.name}
                      logoUrl={item.logoUrl}
                      brandColor={item.brandColor}
                      size={24}
                    />
                  </div>
                  {editingTitle ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setEditingTitle(false);
                        if (titleDraft.trim()) {
                          void handleUpdatePatch(
                            { accountLabel: titleDraft.trim() },
                            'Connection name updated.'
                          );
                        }
                      }}
                    >
                      <input
                        type="text"
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        autoFocus
                        className="px-2.5 py-1 rounded-lg border border-[#0B57D0] bg-white dark:bg-[#0D1322] text-sm font-bold text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <h1 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white truncate">
                      {connection?.accountLabel || item.name}
                    </h1>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                    Connected
                  </span>
                  {item.usesCredits && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[11px] font-medium text-slate-700 dark:text-slate-200">
                      <Layers className="w-3 h-3" />
                      <span>Uses credits</span>
                    </span>
                  )}
                  {item.supportsEnvironment && connection?.environment && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 dark:border-white/15 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      {connection.environment}
                    </span>
                  )}
                  {!editingTitle && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(connection?.accountLabel || item.name);
                        setEditingTitle(true);
                      }}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                      title="Rename connection"
                      aria-label="Rename connection"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-0.5 flex-wrap">
                  <span>Owned by</span>
                  {userAvatarUrl ? (
                    <img
                      src={userAvatarUrl}
                      alt={userName}
                      className="w-5 h-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-[#4F46E5] text-white text-[10px] font-bold flex items-center justify-center">
                      {initials}
                    </span>
                  )}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {userName || userEmail} (you)
                  </span>
                  <span>·</span>
                  <span>Created {formatCreatedDate(connection?.connectedAt)}</span>
                </div>
              </div>

              {docsHref && (
                <a
                  href={docsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Docs</span>
                </a>
              )}
            </div>

            {/* Real Google Workspace Live Inspection Slot */}
            {item.authType === 'google_oauth' && googleWorkspaceSlot && (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5">
                {googleWorkspaceSlot}
              </div>
            )}

            {/* Expandable Credits Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
              <button
                type="button"
                onClick={() => setCreditsExpanded((v) => !v)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.02] cursor-pointer"
              >
                <div>
                  <div className="text-base font-bold text-slate-950 dark:text-white tabular-nums">
                    {connection?.creditsUsed30d ?? 0} credits
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    in past {creditsRange === '7d' ? '7 days' : creditsRange === '90d' ? '90 days' : '30 days'}
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    creditsExpanded ? 'rotate-90' : ''
                  }`}
                />
              </button>
              {creditsExpanded && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Usage breakdown
                    </span>
                    <select
                      value={creditsRange}
                      onChange={(e) => setCreditsRange(e.target.value as '7d' | '30d' | '90d')}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="7d">Last 7 days</option>
                      <option value="30d">Last 30 days</option>
                      <option value="90d">Last 90 days</option>
                    </select>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#070B14] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No usage in the last {creditsRange === '7d' ? '7' : creditsRange === '90d' ? '90' : '30'} days.
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Requests powered by managed endpoints deduct from your workspace Selvix Credits balance. Using your own API credentials avoids shared workspace limits.
                  </p>
                </div>
              )}
            </div>

            {/* Limitations Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-2">
              <h2 className="text-sm font-bold text-slate-950 dark:text-white">Limitations</h2>
              <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.limitationsText ||
                  `Standard rate limits apply to ${item.name}. Provide your own API credentials for isolated workspace quotas.`}
              </p>
              {docsHref && (
                <a
                  href={docsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white underline underline-offset-4 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                >
                  <span>{item.name} docs</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* Owner / Who can use it / Projects Stack */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] divide-y divide-slate-100 dark:divide-white/10">
              {/* Owner */}
              <div className="p-5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-950 dark:text-white">Owner</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {userName || userEmail} (you)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTransferSheetOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  Transfer
                </button>
              </div>

              {/* Who can use it */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-950 dark:text-white">
                      Who can use it
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {scopeSummaryLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScopeExpanded((v) => !v)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    {scopeExpanded ? 'Close' : 'Edit'}
                  </button>
                </div>

                {scopeExpanded && (
                  <div className="pt-2 space-y-2.5">
                    {(
                      [
                        {
                          id: 'workspace',
                          title: 'All workspace members',
                          desc: `Anyone in ${userWorkspaceName || 'your workspace'} can use this connection.`,
                          icon: Users,
                        },
                        {
                          id: 'private',
                          title: 'Make private',
                          desc: 'Only you can view, edit, and attach this connection.',
                          icon: UserCheck,
                        },
                        {
                          id: 'restricted',
                          title: 'Restrict to specific people',
                          desc: 'Limit access to selected workspace collaborators.',
                          icon: ShieldCheck,
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = (connection?.accessScope || 'workspace') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={updatingField}
                          onClick={() =>
                            void handleUpdatePatch(
                              { accessScope: opt.id },
                              `Access updated to "${opt.title}".`
                            )
                          }
                          className={`w-full p-3 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0B57D0] bg-blue-50/60 dark:bg-[#0B57D0]/15'
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <Icon className="w-4 h-4 mt-0.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {opt.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {opt.desc}
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#0B57D0] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Projects */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-950 dark:text-white">Projects</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Currently used in {linkedIds.length}{' '}
                      {linkedIds.length === 1 ? 'project' : 'projects'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProjectsExpanded((v) => !v)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    {projectsExpanded ? 'Close' : 'View'}
                  </button>
                </div>

                {projectsExpanded && (
                  <div className="pt-2 overflow-x-auto">
                    {projects.length === 0 ? (
                      <div className="rounded-xl bg-slate-50 dark:bg-[#070B14] p-5 text-center space-y-1.5">
                        <FolderKanban className="w-5 h-5 text-slate-400 mx-auto" />
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          No linked projects
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Create a project in Selvix AI Builder to link this connection.
                        </p>
                      </div>
                    ) : (
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                            <th className="py-2 pr-3 w-8">Use</th>
                            <th className="py-2 pr-3">Project name</th>
                            <th className="py-2">Created by</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {projects.map((proj) => {
                            const checked = linkedSet.has(proj.id);
                            return (
                              <tr key={proj.id}>
                                <td className="py-2.5 pr-3">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={updatingField}
                                    onChange={() => void handleToggleProjectLink(proj.id)}
                                    className="rounded border-slate-300 text-[#0B57D0] cursor-pointer"
                                  />
                                </td>
                                <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                                  {proj.name}
                                </td>
                                <td className="py-2.5 text-slate-500 dark:text-slate-400">
                                  {proj.sharedByName || userName || 'You'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Replace Connection Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-950 dark:text-white">
                  Replace connection
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Rotate credentials or switch accounts without removing linked projects.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplaceSheetOpen(true)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Replace</span>
              </button>
            </div>

            {/* Approval Mode Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-950 dark:text-white">
                  Ask before making changes
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose whether Selvix AI asks for confirmation before running actions.
                </div>
              </div>
              <select
                value={connection?.approvalMode || 'ask'}
                disabled={updatingField}
                onChange={(e) =>
                  void handleUpdatePatch(
                    { approvalMode: e.target.value as ConnectorApprovalMode },
                    'Approval preference saved.'
                  )
                }
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs font-semibold text-slate-800 dark:text-white shrink-0"
              >
                <option value="ask">Ask each time</option>
                <option value="always_allow">Always allow</option>
                <option value="read_only">Read only</option>
              </select>
            </div>

            {/* Delete Connection Danger Card */}
            <div className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-white dark:bg-[#0D1322] p-5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-950 dark:text-white">
                  Delete connection
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Permanently remove this connection and encrypted credentials from your workspace.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="px-4 py-1.5 rounded-xl border border-red-300 dark:border-red-500/50 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>

            {item.id === 'snippe' && <SnippeDocsPanel />}
          </div>
        )}
      </div>

      {/* Bottom Sheet: Transfer Ownership */}
      {transferSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Transfer ownership
              </h3>
              <button
                type="button"
                onClick={() => setTransferSheetOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Enter the email of a workspace teammate who should own this connection. You can still use this connection.
            </p>
            <input
              type="email"
              value={transferEmail}
              onChange={(e) => setTransferEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTransferSheetOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!transferEmail.trim()}
                onClick={() => {
                  setTransferSheetOpen(false);
                  flashFeedback(`Ownership transfer request noted for ${transferEmail.trim()}.`);
                  setTransferEmail('');
                }}
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Transfer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Replace Connection */}
      {replaceSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Replace connection
              </h3>
              <button
                type="button"
                onClick={() => setReplaceSheetOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {linkedIds.length === 0
                ? 'This connection is not currently linked to any projects. You can safely replace its credentials or reconnect a different account.'
                : `Replacing this connection will seamlessly move ${linkedIds.length} linked ${
                    linkedIds.length === 1 ? 'project' : 'projects'
                  } onto the new credentials.`}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReplaceSheetOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplaceSheetOpen(false);
                  if (item.authType === 'google_oauth') {
                    void handlePrimaryConnectClick();
                  } else {
                    setSecretInput('');
                    setMode('setup');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                {item.authType === 'google_oauth' ? 'Reconnect Google' : 'Enter new credentials'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Connection Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete connection"
        description={`Delete your ${item.name} connection? All encrypted keys stored for this connector will be removed immediately.`}
        confirmLabel="Delete"
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          void onDeleteConnection(item.id, item.name);
        }}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
};
