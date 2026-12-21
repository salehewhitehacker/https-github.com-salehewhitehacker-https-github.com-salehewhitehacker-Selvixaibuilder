import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  KeyRound,
  Loader2,
  Mail,
  Menu,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_WORKSPACE_INTEGRATIONS } from '../../shared/config/integrationsDefaults.ts';
import type {
  GoogleWorkspaceServiceType,
  UserIntegrationConnectionDTO,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../shared/types/models.ts';
import {
  clearInMemoryWorkspaceToken,
  connectGoogleWorkspacePopup,
  fetchCalendarUpcomingEvents,
  fetchDriveRecentFiles,
  fetchGmailRecentMessages,
  fetchSpreadsheetPreview,
  getInMemoryWorkspaceEmail,
  getInMemoryWorkspaceToken,
  sendGmailMessage,
  type CalendarEventPreview,
  type DriveFilePreview,
  type GmailThreadPreview,
  type SheetPreviewData,
} from '../../lib/workspaceAuth.ts';
import {
  preloadGoogleIdentityScript,
  shouldUseGoogleIdentityPopup,
} from '../../lib/googleIdentity.ts';
import {
  connectUserIntegrationApi,
  deleteUserCustomIntegrationApi,
  disconnectUserIntegrationApi,
  fetchUserIntegrations,
} from '../services/platformApi.ts';
import { BrandMarkSvg } from '../components/BrandMarkSvg.tsx';
import { SnippeDocsPanel } from '../components/SnippeDocsPanel.tsx';

interface IntegrationsPageProps {
  userId: string;
  userEmail: string;
  onOpenMobileMenu: () => void;
}

type IntegrationTab =
  | 'Home'
  | 'All integrations'
  | 'Connected'
  | 'Google Workspace'
  | 'Developer'
  | 'Payments'
  | 'Marketing'
  | 'Microsoft'
  | 'Custom';

const INTEGRATION_TABS: IntegrationTab[] = [
  'Home',
  'All integrations',
  'Connected',
  'Google Workspace',
  'Developer',
  'Payments',
  'Marketing',
  'Microsoft',
  'Custom',
];

export const IntegrationsPage: React.FC<IntegrationsPageProps> = ({
  userId,
  userEmail,
  onOpenMobileMenu,
}) => {
  const [catalog, setCatalog] = useState<WorkspaceIntegrationCatalogItemDTO[]>(
    DEFAULT_WORKSPACE_INTEGRATIONS
  );
  const [connections, setConnections] = useState<UserIntegrationConnectionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<IntegrationTab>('Home');
  const [searchQuery, setSearchQuery] = useState('');

  // In-memory Google Workspace OAuth session state (never stored in localStorage/DB)
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(() =>
    getInMemoryWorkspaceToken()
  );
  const [googleEmail, setGoogleEmail] = useState<string | null>(() =>
    getInMemoryWorkspaceEmail()
  );
  const [googleConnectingId, setGoogleConnectingId] = useState<string | null>(null);

  // API key modal state
  const [apiModalItem, setApiModalItem] = useState<WorkspaceIntegrationCatalogItemDTO | null>(null);
  const [apiSecretInput, setApiSecretInput] = useState('');
  const [apiLabelInput, setApiLabelInput] = useState('');
  const [apiSaving, setApiSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Add Custom modal state
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState('Custom');
  const [customDescription, setCustomDescription] = useState('');
  const [customEndpointUrl, setCustomEndpointUrl] = useState('');
  const [customLogoUrl, setCustomLogoUrl] = useState('');
  const [customApiKey, setCustomApiKey] = useState('');
  const [customSaving, setCustomSaving] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  // Google Workspace live inspection drawer
  const [activeGoogleDrawer, setActiveGoogleDrawer] = useState<WorkspaceIntegrationCatalogItemDTO | null>(
    null
  );
  const [googleLoadingData, setGoogleLoadingData] = useState(false);
  const [googleDataError, setGoogleDataError] = useState<string | null>(null);
  const [gmailThreads, setGmailThreads] = useState<GmailThreadPreview[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveFilePreview[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventPreview[]>([]);
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [sheetPreview, setSheetPreview] = useState<SheetPreviewData | null>(null);

  // Gmail compose & mandatory confirmation dialog state
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [sendingMail, setSendingMail] = useState(false);

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const data = await fetchUserIntegrations();
      if (data.catalog.length > 0) {
        setCatalog(data.catalog);
      }
      setConnections(data.connections);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load integrations.';
      setStatusError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (shouldUseGoogleIdentityPopup()) {
      void preloadGoogleIdentityScript().catch(() => {});
    }
    if (!userId) return;
    loadIntegrations();
  }, [loadIntegrations, userId]);

  const connectionsByIntegrationId = useMemo(() => {
    const map = new Map<string, UserIntegrationConnectionDTO>();
    for (const c of connections) {
      map.set(c.integrationId, c);
    }
    return map;
  }, [connections]);

  const customConnections = useMemo(
    () => connections.filter((c) => c.integrationId.startsWith('custom-')),
    [connections]
  );

  const featuredConnector = useMemo(() => {
    return (
      catalog.find((i) => i.isFeatured) ??
      catalog.find((i) => i.id === 'resend') ??
      catalog[0]
    );
  }, [catalog]);

  const handleLoadGoogleServicePreview = useCallback(
    async (service: GoogleWorkspaceServiceType, tokenOverride?: string) => {
      const token = tokenOverride || googleAccessToken || getInMemoryWorkspaceToken();
      if (!token) return;
      setGoogleLoadingData(true);
      setGoogleDataError(null);
      try {
        if (service === 'gmail') {
          const threads = await fetchGmailRecentMessages(token, 5);
          setGmailThreads(threads);
        } else if (service === 'drive') {
          const files = await fetchDriveRecentFiles(token, 6);
          setDriveFiles(files);
        } else if (service === 'calendar') {
          const events = await fetchCalendarUpcomingEvents(token, 6);
          setCalendarEvents(events);
        } else if (service === 'sheets') {
          const files = await fetchDriveRecentFiles(token, 12);
          const sheetsOnly = files.filter((f) =>
            f.mimeType.includes('spreadsheet')
          );
          setDriveFiles(sheetsOnly);
          if (sheetsOnly[0] && !sheetIdInput) {
            setSheetIdInput(sheetsOnly[0].id);
            const preview = await fetchSpreadsheetPreview(token, sheetsOnly[0].id);
            setSheetPreview(preview);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch Google Workspace data.';
        setGoogleDataError(msg);
      } finally {
        setGoogleLoadingData(false);
      }
    },
    [googleAccessToken, sheetIdInput]
  );

  const handleConnectGoogleOAuth = async (item: WorkspaceIntegrationCatalogItemDTO) => {
    setGoogleConnectingId(item.id);
    setStatusError(null);
    setStatusNotice(null);
    try {
      const { accessToken, email, idToken } = await connectGoogleWorkspacePopup();
      setGoogleAccessToken(accessToken);
      setGoogleEmail(email);

      const saved = await connectUserIntegrationApi(
        {
          integrationId: item.id,
          accountLabel: email,
        },
        idToken
      );

      setConnections((prev) => {
        const filtered = prev.filter((c) => c.integrationId !== saved.integrationId);
        return [saved, ...filtered];
      });
      setStatusNotice(`${item.name} connected automatically for ${email}.`);
      setActiveGoogleDrawer(item);
      if (item.googleService) {
        await handleLoadGoogleServicePreview(item.googleService, accessToken);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Workspace sign-in cancelled or failed.';
      setStatusError(msg);
    } finally {
      setGoogleConnectingId(null);
    }
  };

  const handleOpenOrConnectItem = (item: WorkspaceIntegrationCatalogItemDTO) => {
    const existing = connectionsByIntegrationId.get(item.id);
    if (item.authType === 'google_oauth') {
      if (existing?.status === 'connected') {
        setActiveGoogleDrawer(item);
        const token = googleAccessToken || getInMemoryWorkspaceToken();
        if (token && item.googleService) {
          void handleLoadGoogleServicePreview(item.googleService, token);
        }
      } else {
        void handleConnectGoogleOAuth(item);
      }
      return;
    }
    setApiModalItem(item);
    setApiSecretInput('');
    setApiLabelInput(existing?.accountLabel || '');
    setApiError(null);
  };

  const handleSaveApiKeyIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiModalItem) return;
    setApiSaving(true);
    setApiError(null);
    try {
      const saved = await connectUserIntegrationApi({
        integrationId: apiModalItem.id,
        accountLabel: apiLabelInput.trim() || `${apiModalItem.name} Workspace`,
        apiKey: apiSecretInput.trim(),
      });
      setConnections((prev) => {
        const filtered = prev.filter((c) => c.integrationId !== saved.integrationId);
        return [saved, ...filtered];
      });
      setStatusNotice(`${apiModalItem.name} API credentials encrypted and saved.`);
      setApiModalItem(null);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to save API credentials.');
    } finally {
      setApiSaving(false);
    }
  };

  const handleDisconnect = async (integrationId: string, displayName: string) => {
    try {
      await disconnectUserIntegrationApi(integrationId);
      if (integrationId.includes('google') || integrationId === 'gmail') {
        clearInMemoryWorkspaceToken();
        setGoogleAccessToken(null);
        setGoogleEmail(null);
      }
      setConnections((prev) =>
        prev.map((c) =>
          c.integrationId === integrationId
            ? { ...c, status: 'disconnected', maskedSecret: '' }
            : c
        )
      );
      setStatusNotice(`${displayName} disconnected.`);
      setApiModalItem(null);
      setActiveGoogleDrawer(null);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to disconnect integration.');
    }
  };

  const handleSaveCustomIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomSaving(true);
    setCustomError(null);
    try {
      const saved = await connectUserIntegrationApi({
        isCustom: true,
        customName: customName.trim(),
        customCategory: customCategory.trim() || 'Custom',
        customDescription: customDescription.trim(),
        customEndpointUrl: customEndpointUrl.trim(),
        customLogoUrl: customLogoUrl.trim(),
        apiKey: customApiKey.trim(),
      });
      setConnections((prev) => [saved, ...prev]);
      setStatusNotice(`${saved.customName || 'Custom connector'} added to your workspace.`);
      setCustomModalOpen(false);
      setCustomName('');
      setCustomCategory('Custom');
      setCustomDescription('');
      setCustomEndpointUrl('');
      setCustomLogoUrl('');
      setCustomApiKey('');
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Failed to add custom integration.');
    } finally {
      setCustomSaving(false);
    }
  };

  const handleDeleteCustom = async (conn: UserIntegrationConnectionDTO) => {
    try {
      await deleteUserCustomIntegrationApi(conn.integrationId);
      setConnections((prev) => prev.filter((c) => c.id !== conn.id));
      setStatusNotice(`${conn.customName || 'Custom connector'} removed.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to remove custom integration.');
    }
  };

  const handleUploadCustomLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSendGmail = async () => {
    const token = googleAccessToken || getInMemoryWorkspaceToken();
    if (!token) {
      setConfirmSendOpen(false);
      setGoogleDataError('Sign in with Google first to authorize Gmail sending.');
      return;
    }
    setSendingMail(true);
    setGoogleDataError(null);
    try {
      await sendGmailMessage(token, {
        to: mailTo,
        subject: mailSubject,
        body: mailBody,
      });
      setConfirmSendOpen(false);
      setMailTo('');
      setMailSubject('');
      setMailBody('');
      setStatusNotice(`Email sent cleanly via Gmail to ${mailTo}.`);
      await handleLoadGoogleServicePreview('gmail', token);
    } catch (err) {
      setGoogleDataError(err instanceof Error ? err.message : 'Failed to send email.');
      setConfirmSendOpen(false);
    } finally {
      setSendingMail(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      const conn = connectionsByIntegrationId.get(item.id);
      const isConnected = conn?.status === 'connected';

      if (activeTab === 'Connected' && !isConnected) return false;
      if (activeTab === 'Custom') return false;
      if (
        activeTab !== 'Home' &&
        activeTab !== 'All integrations' &&
        activeTab !== 'Connected' &&
        item.category.toLowerCase() !== activeTab.toLowerCase()
      ) {
        return false;
      }

      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeTab, catalog, connectionsByIntegrationId, normalizedQuery]);

  const filteredCustom = useMemo(() => {
    if (
      activeTab !== 'Home' &&
      activeTab !== 'All integrations' &&
      activeTab !== 'Connected' &&
      activeTab !== 'Custom'
    ) {
      return [];
    }
    return customConnections.filter((conn) => {
      if (activeTab === 'Connected' && conn.status !== 'connected') return false;
      if (!normalizedQuery) return true;
      return (
        (conn.customName ?? '').toLowerCase().includes(normalizedQuery) ||
        (conn.customDescription ?? '').toLowerCase().includes(normalizedQuery) ||
        (conn.customEndpointUrl ?? '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeTab, customConnections, normalizedQuery]);

  const recommendedItems = useMemo(
    () => filteredCatalog.filter((i) => i.isRecommended),
    [filteredCatalog]
  );

  const groupedCategories = useMemo(() => {
    const groups = new Map<string, WorkspaceIntegrationCatalogItemDTO[]>();
    for (const item of filteredCatalog) {
      if (activeTab === 'Home' && !normalizedQuery && item.isRecommended) continue;
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [activeTab, filteredCatalog, normalizedQuery]);

  const connectedCount = useMemo(
    () => connections.filter((c) => c.status === 'connected').length,
    [connections]
  );

  const renderConnectorRow = (item: WorkspaceIntegrationCatalogItemDTO) => {
    const conn = connectionsByIntegrationId.get(item.id);
    const isConnected = conn?.status === 'connected';
    const isGoogle = item.authType === 'google_oauth';
    const isConnecting = googleConnectingId === item.id;

    return (
      <div
        key={item.id}
        className="group rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-[#0B57D0]/45 dark:hover:border-[#60A5FA]/45 px-4 py-3.5 flex items-center justify-between gap-3.5 transition-colors"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-white border border-slate-200/70 dark:border-white/15 flex items-center justify-center shrink-0 shadow-2xs">
            <BrandMarkSvg
              id={item.id}
              name={item.name}
              logoUrl={item.logoUrl}
              brandColor={item.brandColor}
              size={24}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                {item.name}
              </span>
              {isGoogle && (
                <span className="text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA] shrink-0">
                  · Auto OAuth
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {item.description}
            </p>
            {isConnected && conn && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Connected
                </span>
                {conn.accountLabel && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                      {conn.accountLabel}
                    </span>
                  </>
                )}
                {conn.maskedSecret && !isGoogle && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {conn.maskedSecret}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isConnecting}
          onClick={() => handleOpenOrConnectItem(item)}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
            isConnected
              ? 'border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.1]'
              : isGoogle
              ? 'bg-[#0B57D0] hover:bg-blue-600 text-white shadow-xs'
              : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 hover:border-[#0B57D0] hover:text-[#0B57D0] dark:hover:text-[#60A5FA]'
          }`}
        >
          {isConnecting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Connecting...</span>
            </>
          ) : isConnected ? (
            <span>{isGoogle ? 'Open' : 'Manage'}</span>
          ) : (
            <span>Connect</span>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#FAF9F6] dark:bg-[#05070D]">
      {/* Mobile Header Bar */}
      <div className="lg:hidden flex items-center justify-between px-4 h-12 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] sticky top-0 z-20">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-display text-xs font-bold tracking-wider">INTEGRATIONS</span>
        <button
          type="button"
          onClick={() => setCustomModalOpen(true)}
          className="p-1.5 rounded-lg text-[#0B57D0] dark:text-[#60A5FA]"
          aria-label="Add custom integration"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Top Integrations Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0B1F4A] via-[#0B57D0] to-[#EC4899] text-white flex items-center justify-center shadow-xs">
              <Plug className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                Integrations
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span>One-click Google Workspace OAuth &amp; encrypted API keys</span>
                <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                  {connectedCount} active
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#0B57D0]/50 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
              <span>Add custom</span>
            </button>
            <button
              type="button"
              onClick={() => void loadIntegrations()}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              title="Refresh integrations"
              aria-label="Refresh integrations"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Status Feedback */}
        {statusError && (
          <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {statusNotice && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {statusNotice}
            </span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Send welcome emails when someone signs up, connect Gmail, Stripe, AzamPay, Snippe..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0B57D0]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {INTEGRATION_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Featured Spotlight Banner (Distinctive Selvix Horizon Prism Ribbon) */}
        {activeTab === 'Home' && !normalizedQuery && featuredConnector && (
          <div className="rounded-3xl border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#0D1322] overflow-hidden shadow-xs">
            <div
              className="h-3 w-full"
              style={{
                background:
                  'linear-gradient(90deg, #0B1F4A 0%, #2589FF 32%, #EC4899 68%, #F97316 100%)',
              }}
            />
            <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Featured Workflow Connector</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Say welcome to every sign-up
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {featuredConnector.description}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleOpenOrConnectItem(featuredConnector)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <BrandMarkSvg
                      id={featuredConnector.id}
                      name={featuredConnector.name}
                      logoUrl={featuredConnector.logoUrl}
                      size={16}
                    />
                    <span>
                      {connectionsByIntegrationId.get(featuredConnector.id)?.status === 'connected'
                        ? `Manage ${featuredConnector.name}`
                        : `Connect ${featuredConnector.name}`}
                    </span>
                  </button>

                  {catalog.find((i) => i.id === 'gmail') && (
                    <button
                      type="button"
                      onClick={() => {
                        const gmailItem = catalog.find((i) => i.id === 'gmail');
                        if (gmailItem) handleOpenOrConnectItem(gmailItem);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] hover:border-[#0B57D0] text-xs font-semibold text-slate-800 dark:text-white transition-colors cursor-pointer"
                    >
                      <BrandMarkSvg id="gmail" name="Gmail" size={16} />
                      <span>
                        {connectionsByIntegrationId.get('gmail')?.status === 'connected'
                          ? 'Open Gmail'
                          : 'Sign in with Google for Gmail'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="hidden md:flex flex-col items-end justify-center gap-2 shrink-0 text-right">
                <div className="flex items-center -space-x-2">
                  {['gmail', 'google_drive', 'google_sheets', 'stripe', 'azampay', 'snippe'].map((iconId) => {
                    const matched = catalog.find((i) => i.id === iconId);
                    return (
                      <div
                        key={iconId}
                        className="w-10 h-10 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/15 flex items-center justify-center shadow-xs"
                      >
                        <BrandMarkSvg
                          id={iconId}
                          name={matched?.name || iconId}
                          logoUrl={matched?.logoUrl}
                          size={20}
                        />
                      </div>
                    );
                  })}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Automatic Google OAuth + API Keys
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Recommended Section on Home */}
        {activeTab === 'Home' && recommendedItems.length > 0 && (
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Recommended
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Based on your active apps and workspace workflows
              </p>
            </div>
            <div className="space-y-2.5">{recommendedItems.map(renderConnectorRow)}</div>
          </section>
        )}

        {/* Custom User Connectors */}
        {filteredCustom.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Custom Connectors
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredCustom.length} custom
              </span>
            </div>
            <div className="space-y-2.5">
              {filteredCustom.map((conn) => (
                <div
                  key={conn.id}
                  className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] px-4 py-3.5 flex items-center justify-between gap-3.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-white border border-slate-200/70 dark:border-white/15 flex items-center justify-center shrink-0">
                      <BrandMarkSvg
                        id={conn.integrationId}
                        name={conn.customName || 'Custom'}
                        logoUrl={conn.customLogoUrl}
                        size={24}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                        {conn.customName || 'Custom Connector'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conn.customDescription || conn.customEndpointUrl}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                        <span className="font-semibold">Connected</span>
                        {conn.maskedSecret && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              {conn.maskedSecret}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustom(conn)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-500 hover:text-red-600 hover:border-red-200 dark:hover:text-red-400 transition-colors cursor-pointer"
                    title="Delete custom connector"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Categorized Sections */}
        {groupedCategories.map(([category, items]) => (
          <section key={category} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                {category}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {items.length}
              </span>
            </div>
            <div className="space-y-2.5">{items.map(renderConnectorRow)}</div>
          </section>
        ))}

        {!loading && filteredCatalog.length === 0 && filteredCustom.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No matching integrations found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try a different filter or add your own custom API / webhook integration.
            </p>
          </div>
        )}
      </div>

      {/* Modal 1: API Key / Webhook Connection Modal */}
      {apiModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`w-full ${
              apiModalItem.id === 'snippe' ? 'max-w-xl' : 'max-w-md'
            } max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-5 shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-white border border-slate-200 dark:border-white/15 flex items-center justify-center shrink-0">
                  <BrandMarkSvg
                    id={apiModalItem.id}
                    name={apiModalItem.name}
                    logoUrl={apiModalItem.logoUrl}
                    brandColor={apiModalItem.brandColor}
                    size={26}
                  />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {apiModalItem.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {apiModalItem.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApiModalItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {apiModalItem.description}
            </p>

            {connectionsByIntegrationId.get(apiModalItem.id)?.status === 'connected' && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Currently Connected
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    {connectionsByIntegrationId.get(apiModalItem.id)?.maskedSecret}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDisconnect(apiModalItem.id, apiModalItem.name)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-300 font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            )}

            <form onSubmit={handleSaveApiKeyIntegration} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  {apiModalItem.apiKeyLabel || 'API Key'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={apiSecretInput}
                    onChange={(e) => setApiSecretInput(e.target.value)}
                    placeholder={apiModalItem.apiKeyPlaceholder || 'Paste your API key...'}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  Account Label (optional)
                </label>
                <input
                  type="text"
                  value={apiLabelInput}
                  onChange={(e) => setApiLabelInput(e.target.value)}
                  placeholder={`e.g. Production ${apiModalItem.name}`}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              {apiError && (
                <div className="text-xs text-red-600 dark:text-red-400">{apiError}</div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0B57D0]" />
                  AES-256 encrypted server-side
                </span>
                <button
                  type="submit"
                  disabled={apiSaving}
                  className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {apiSaving ? 'Saving...' : 'Save & Connect'}
                </button>
              </div>
            </form>

            {apiModalItem.id === 'snippe' && <SnippeDocsPanel />}
          </div>
        </div>
      )}

      {/* Modal 2: Add Custom Integration */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Add Custom Integration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Connect any external REST API, webhook, or payment provider
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomIntegration} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                    Connector Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Selcom Gateway"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                    Category
                  </label>
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Custom / Payments / CRM"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  API / Webhook Endpoint URL
                </label>
                <input
                  type="url"
                  value={customEndpointUrl}
                  onChange={(e) => setCustomEndpointUrl(e.target.value)}
                  placeholder="https://api.example.com/v1/webhook"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  API Key / Secret Token (optional)
                </label>
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="Paste API key or bearer secret..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  Logo URL or Upload
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customLogoUrl}
                    onChange={(e) => setCustomLogoUrl(e.target.value)}
                    placeholder="https://... or upload PNG/SVG"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] text-xs font-semibold cursor-pointer hover:bg-slate-100">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadCustomLogo(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="What does this integration sync or automate?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              {customError && (
                <div className="text-xs text-red-600 dark:text-red-400">{customError}</div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={customSaving}
                  className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {customSaving ? 'Adding...' : 'Add Integration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Google Workspace Live Connector Drawer (Gmail, Drive, Sheets, Calendar) */}
      {activeGoogleDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-white border border-slate-200 dark:border-white/15 flex items-center justify-center shrink-0">
                  <BrandMarkSvg
                    id={activeGoogleDrawer.id}
                    name={activeGoogleDrawer.name}
                    logoUrl={activeGoogleDrawer.logoUrl}
                    size={26}
                  />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    {activeGoogleDrawer.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {googleEmail ||
                      connectionsByIntegrationId.get(activeGoogleDrawer.id)?.accountLabel ||
                      userEmail ||
                      'Google Workspace'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDisconnect(activeGoogleDrawer.id, activeGoogleDrawer.name)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  Disconnect
                </button>
                <button
                  type="button"
                  onClick={() => setActiveGoogleDrawer(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!googleAccessToken ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] p-6 text-center space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                  For your security, Google OAuth access tokens stay strictly in memory for the current session. Click below to authorize Google access now.
                </p>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleOAuth(activeGoogleDrawer)}
                  disabled={googleConnectingId === activeGoogleDrawer.id}
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-white dark:bg-white text-slate-900 border border-slate-300 shadow-xs hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  <BrandMarkSvg id="google" name="Google" size={16} />
                  <span>
                    {googleConnectingId === activeGoogleDrawer.id
                      ? 'Authorizing Google...'
                      : 'Sign in with Google'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {googleDataError && (
                  <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                    {googleDataError}
                  </div>
                )}

                {googleLoadingData && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-4">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
                    <span>Loading live {activeGoogleDrawer.name} data...</span>
                  </div>
                )}

                {/* GMAIL LIVE INBOX & COMPOSE */}
                {activeGoogleDrawer.googleService === 'gmail' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-red-500" />
                          Recent Inbox Threads
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleLoadGoogleServicePreview('gmail')}
                          className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] cursor-pointer"
                        >
                          Refresh
                        </button>
                      </div>
                      {gmailThreads.length === 0 && !googleLoadingData ? (
                        <p className="text-xs text-slate-500">No recent emails loaded.</p>
                      ) : (
                        <div className="space-y-2">
                          {gmailThreads.map((msg) => (
                            <div
                              key={msg.id}
                              className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-[#070B14] text-xs space-y-0.5"
                            >
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {msg.subject}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">{msg.from}</div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1">
                                {msg.snippet}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 space-y-3 bg-slate-50/60 dark:bg-[#070B14]">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Send Email via Gmail
                      </div>
                      <input
                        type="email"
                        value={mailTo}
                        onChange={(e) => setMailTo(e.target.value)}
                        placeholder="Recipient email (e.g. client@company.com)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                      />
                      <input
                        type="text"
                        value={mailSubject}
                        onChange={(e) => setMailSubject(e.target.value)}
                        placeholder="Subject"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                      />
                      <textarea
                        rows={3}
                        value={mailBody}
                        onChange={(e) => setMailBody(e.target.value)}
                        placeholder="Write your email message..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!mailTo.trim() || !mailBody.trim()}
                          onClick={() => setConfirmSendOpen(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Review &amp; Send</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* GOOGLE DRIVE LIVE FILES */}
                {activeGoogleDrawer.googleService === 'drive' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                        Recent Drive Files
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleLoadGoogleServicePreview('drive')}
                        className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] cursor-pointer"
                      >
                        Refresh
                      </button>
                    </div>
                    <div className="space-y-2">
                      {driveFiles.map((file) => (
                        <div
                          key={file.id}
                          className="rounded-xl border border-slate-200 dark:border-white/10 px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#070B14] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {file.mimeType}
                            </div>
                          </div>
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#0B57D0] dark:text-[#60A5FA] font-semibold shrink-0"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* GOOGLE SHEETS LIVE PREVIEW */}
                {activeGoogleDrawer.googleService === 'sheets' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sheetIdInput}
                        onChange={(e) => setSheetIdInput(e.target.value)}
                        placeholder="Paste Google Spreadsheet ID..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0B57D0]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!googleAccessToken || !sheetIdInput.trim()) return;
                          setGoogleLoadingData(true);
                          setGoogleDataError(null);
                          try {
                            const data = await fetchSpreadsheetPreview(
                              googleAccessToken,
                              sheetIdInput
                            );
                            setSheetPreview(data);
                          } catch (err) {
                            setGoogleDataError(
                              err instanceof Error ? err.message : 'Unable to read spreadsheet.'
                            );
                          } finally {
                            setGoogleLoadingData(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#0B57D0] text-white text-xs font-semibold cursor-pointer"
                      >
                        Load Sheet
                      </button>
                    </div>

                    {sheetPreview && (
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2 bg-slate-50/70 dark:bg-[#070B14]">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{sheetPreview.title}</span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] text-left">
                            <tbody>
                              {sheetPreview.rows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className="border-b border-slate-200/70 dark:border-white/10"
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="py-1.5 pr-3 text-slate-700 dark:text-slate-300 whitespace-nowrap"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* GOOGLE CALENDAR LIVE UPCOMING EVENTS */}
                {activeGoogleDrawer.googleService === 'calendar' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#0B57D0]" />
                        Upcoming Events
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleLoadGoogleServicePreview('calendar')}
                        className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] cursor-pointer"
                      >
                        Refresh
                      </button>
                    </div>
                    {calendarEvents.length === 0 && !googleLoadingData ? (
                      <p className="text-xs text-slate-500">No upcoming events scheduled.</p>
                    ) : (
                      <div className="space-y-2">
                        {calendarEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-[#070B14] text-xs space-y-0.5"
                          >
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {ev.summary}
                            </div>
                            <div className="text-[11px] text-slate-500">{ev.start}</div>
                            {ev.location && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                {ev.location}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal Before Sending Email via Gmail */}
      {confirmSendOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Confirm Sending Email via Gmail
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              You are about to send a real email from your connected Google account (
              <span className="font-semibold">{googleEmail || userEmail}</span>). Please verify the details before proceeding:
            </p>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] p-3.5 text-xs space-y-1.5">
              <div>
                <span className="text-slate-500">To:</span>{' '}
                <span className="font-semibold text-slate-900 dark:text-white">{mailTo}</span>
              </div>
              <div>
                <span className="text-slate-500">Subject:</span>{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {mailSubject || 'Message from Selvix AI Builder'}
                </span>
              </div>
              <div className="pt-1 border-t border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-28 overflow-y-auto">
                {mailBody}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSendOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingMail}
                onClick={() => void handleConfirmSendGmail()}
                className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {sendingMail ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
