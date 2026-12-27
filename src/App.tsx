import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Bell, Menu, X } from 'lucide-react';
import { auth } from './lib/firebase.ts';
import {
  syncAuthenticatedUserToFirestore,
  syncWorkspaceProjectToFirestore,
} from './lib/firestoreSync.ts';
import {
  preloadGoogleIdentityScript,
  shouldUseGoogleIdentityPopup,
} from './lib/googleIdentity.ts';
import type {
  AdminSessionInfo,
  AppRoute,
  CustomerStoryDTO,
  DatabaseTargetId,
  DomainConfigDTO,
  LandingMarqueeConfigDTO,
  LandingStackConfigDTO,
  LegalDocumentId,
  LegalDocumentsBundleDTO,
  NotificationSoundSettingsDTO,
  PlanConfigDTO,
  PlanTier,
  PlatformTemplateSummary,
  Project,
  ProjectStackId,
  PromptAttachment,
  ReferralSettingsDTO,
  ResourceSlug,
  SolutionPageDTO,
  TemplateDefinition,
  UserNotificationItemDTO,
} from './shared/types/models.ts';
import { getEnvDomainDefaults } from './shared/config/domainConfig.ts';
import { DEFAULT_LANDING_MARQUEE } from './shared/config/landingMarqueeDefaults.ts';
import { DEFAULT_LANDING_STACK } from './shared/config/landingStackDefaults.ts';
import { DEFAULT_LEGAL_DOCUMENTS } from './shared/config/legalDefaults.ts';
import { DEFAULT_SOLUTIONS_PAGES } from './shared/config/solutionsDefaults.ts';
import {
  setClientDomainConfig,
  setClientWatermarkTargetUrl,
} from './client/services/domainRuntime.ts';
import { useTheme } from './client/hooks/useTheme.ts';
import { useSeasonalTheme } from './client/hooks/useSeasonalTheme.tsx';
import { useProjects } from './client/hooks/useProjects.ts';
import { checkServerHealth } from './client/services/apiClient.ts';
import {
  fetchAdminMe,
  fetchPublicCatalog,
  fetchPublicLegalDocuments,
  syncWorkspaceUser,
} from './client/services/adminApi.ts';
import {
  startLiveHeartbeat,
  trackPageView,
} from './client/services/analyticsTracker.ts';
import {
  claimReferralInviteCode,
  deleteUserProjectApi,
  fetchOwnedProjectsApi,
  fetchPublicAuthSession,
  fetchReferralOfferInfo,
  fetchSharedProjectsApi,
  fetchWatermarkEntitlements,
  logoutPublicServerSession,
  syncUserProjectsToServer,
  verifySupabaseOAuthSession,
  type VerifiedPublicUserDTO,
} from './client/services/platformApi.ts';
import { BrandLogo } from './client/components/BrandLogo.tsx';
import { OfflineIndicator, PWAInstallBanner } from './client/components/PWAInstallButton.tsx';
import { isRunningAsInstalledApp } from './client/hooks/usePWAInstall.ts';
import { Sidebar, type ProjectListFilter } from './client/components/Sidebar.tsx';
import { AppWelcomeScreen } from './client/components/AppWelcomeScreen.tsx';
import { LandingPage } from './client/pages/LandingPage.tsx';
import { PlansPage } from './client/pages/PlansPage.tsx';
import { AuthPage, type AuthProviderId } from './client/pages/AuthPage.tsx';
import { AppearanceModal } from './client/components/AppearancePanel.tsx';
import { NotificationCenterModal } from './client/components/NotificationCenterModal.tsx';
import { SearchModal } from './client/components/SearchModal.tsx';
import { InviteBottomSheet } from './client/components/InviteBottomSheet.tsx';
import {
  clearReadNotificationsApi,
  deleteNotificationApi,
  fetchUserNotifications,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from './client/services/notificationsApi.ts';
import {
  getAlertedNotificationIds,
  playNotificationSound,
  rememberAlertedNotificationIds,
} from './client/services/notificationSound.ts';
import { DashboardPage } from './client/pages/DashboardPage.tsx';
import { BuilderWorkspacePage } from './client/pages/BuilderWorkspacePage.tsx';
import { ProjectsPage } from './client/pages/ProjectsPage.tsx';
import { AnalyticsPage } from './client/pages/AnalyticsPage.tsx';
import { TemplatesPage } from './client/pages/TemplatesPage.tsx';
import { UsagePage } from './client/pages/UsagePage.tsx';
import { SettingsPage } from './client/pages/SettingsPage.tsx';
import { HelpSupportPage } from './client/pages/HelpSupportPage.tsx';
import { ProfilePage } from './client/pages/ProfilePage.tsx';
import { DeploymentsPage } from './client/pages/DeploymentsPage.tsx';
import { IntegrationsPage } from './client/pages/IntegrationsPage.tsx';
import { AdminLoginPage } from './client/pages/AdminLoginPage.tsx';
import { AdminDashboardPage } from './client/pages/AdminDashboardPage.tsx';
import { LegalPage } from './client/pages/LegalPage.tsx';
import { SolutionsPage } from './client/pages/SolutionsPage.tsx';
import { CapabilitiesPage } from './client/pages/CapabilitiesPage.tsx';
import { CommunityPage } from './client/pages/CommunityPage.tsx';
import { ResourcesPage } from './client/pages/ResourcesPage.tsx';
import { PricingPage } from './client/pages/PricingPage.tsx';
import { SecurityPage } from './client/pages/SecurityPage.tsx';
import { FounderGuidePage } from './client/pages/FounderGuidePage.tsx';
import { VerifyInvitePage } from './client/pages/VerifyInvitePage.tsx';

const PENDING_INVITE_STORAGE_KEY = 'selvix_pending_invite_code';
const PENDING_SHARE_TOKEN_STORAGE_KEY = 'selvix_pending_share_token';
const PUBLIC_AUTH_STORAGE_KEY = 'selvix_public_auth_v1';

const ADMIN_SECRET_PATH = (() => {
  const raw = (import.meta.env.VITE_ADMIN_PATH || '/svx-dash-3Tn7W.html').trim();
  const normalized = raw.startsWith('/') ? raw : `/${raw}`;
  return normalized.replace(/\/+$/, '') || '/svx-dash-3Tn7W.html';
})();

interface SavedPublicAuthState {
  signedIn: boolean;
  lastUsedProvider: AuthProviderId | null;
  uid?: string;
}

function readSavedPublicAuth(): SavedPublicAuthState {
  if (typeof window === 'undefined') {
    return { signedIn: false, lastUsedProvider: null };
  }
  try {
    const raw = window.localStorage.getItem(PUBLIC_AUTH_STORAGE_KEY);
    if (!raw) return { signedIn: false, lastUsedProvider: null };
    const parsed = JSON.parse(raw) as Partial<SavedPublicAuthState>;
    return {
      signedIn: Boolean(parsed.signedIn),
      lastUsedProvider: parsed.lastUsedProvider ?? null,
      uid: parsed.uid,
    };
  } catch {
    return { signedIn: false, lastUsedProvider: null };
  }
}

function savePublicAuthState(next: SavedPublicAuthState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUBLIC_AUTH_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

function resolveInitialShareInviteToken(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/verify-invite') {
    const token = new URLSearchParams(window.location.search).get('token')?.trim() || null;
    if (token) {
      try {
        window.sessionStorage.setItem(PENDING_SHARE_TOKEN_STORAGE_KEY, token);
      } catch {}
      return token;
    }
  }
  return null;
}

function resolveSolutionSlugFromPath(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/solutions') return 'for-work';
  const match = path.match(/^\/solutions\/([a-z0-9-]+)$/i);
  return match?.[1]?.toLowerCase() ?? null;
}

function resolveResourceSlugFromPath(): ResourceSlug {
  if (typeof window === 'undefined') return 'hosting';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const match = path.match(/^\/resources\/([a-z0-9-]+)$/i);
  const raw = match?.[1]?.toLowerCase();
  if (raw === 'architecture' || raw === 'payments' || raw === 'connectors' || raw === 'hosting') {
    return raw;
  }
  return 'hosting';
}

function resolveInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === ADMIN_SECRET_PATH) return 'admin-login';
  if (path === '/verify-invite') return 'verify-invite';
  if (path === '/deployments') return 'deployments';
  if (path === '/integrations') return 'integrations';
  if (path === '/analytics') return 'analytics';
  if (path === '/help') return 'help';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  if (path === '/capabilities') return 'capabilities';
  if (path === '/community') return 'community';
  if (path === '/resources' || path.startsWith('/resources/')) return 'resources';
  if (path === '/pricing') return 'pricing';
  if (path === '/security') return 'security';
  if (path === '/security/founder-guide' || path === '/founder-guide') return 'founder-guide';
  if (path === '/solutions' || path.startsWith('/solutions/')) return 'solutions';
  const inviteMatch = path.match(/^\/invite\/([A-Za-z0-9_-]{3,32})$/);
  if (inviteMatch?.[1]) {
    try {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, inviteMatch[1].toUpperCase());
    } catch {}
  }
  return 'dashboard';
}

export default function App() {
  const {
    theme,
    themePreference,
    setTheme,
    toggleTheme,
    dashboardBackground,
    setDashboardBackground,
  } = useTheme();
  const { isChristmas } = useSeasonalTheme();
  const {
    projects,
    activeProject,
    setActiveProjectId,
    usageRecords,
    userProfile,
    setUserProfile,
    settings,
    setSettings,
    createBlankProject,
    createProjectFromTemplate,
    updateProjectFiles,
    saveSingleFile,
    deleteSingleFile,
    appendMessages,
    updateMessageFeedback,
    updateMessagePlanSpec,
    restoreVersion,
    renameProject,
    toggleStarProject,
    deleteProject,
    updateProjectSharing,
    updateProjectSubdomain,
    updateProjectStack,
    mergeOwnedProjectsFromServer,
    mergeSharedProjects,
    upsertSharedProject,
    logAIUsage,
    clearAllLocalData,
  } = useProjects();

  const [ownedSyncReadyUid, setOwnedSyncReadyUid] = useState<string | null>(null);
  const deletedOwnedIdsRef = useRef<Set<string>>(new Set());

  const [route, setRoute] = useState<AppRoute>(resolveInitialRoute);
  const [pendingShareInviteToken, setPendingShareInviteToken] = useState<string | null>(
    resolveInitialShareInviteToken
  );
  const [projectFilter, setProjectFilter] = useState<ProjectListFilter>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<{
    prompt: string;
    mode: 'build' | 'plan';
    attachments?: PromptAttachment[];
    targetStack?: ProjectStackId;
    targetDatabase?: DatabaseTargetId;
  } | null>(null);

  // Live catalog from Cloud SQL PostgreSQL (templates, pricing plans & legal documents)
  const [templatesCatalog, setTemplatesCatalog] = useState<PlatformTemplateSummary[] | null>(null);
  const [plansCatalog, setPlansCatalog] = useState<PlanConfigDTO[]>([]);
  const [customerStories, setCustomerStories] = useState<CustomerStoryDTO[]>([]);
  const [domainConfig, setDomainConfig] = useState<DomainConfigDTO>(() => getEnvDomainDefaults());
  const [legalDocuments, setLegalDocuments] = useState<LegalDocumentsBundleDTO>(
    DEFAULT_LEGAL_DOCUMENTS
  );
  const [solutionsPages, setSolutionsPages] = useState<SolutionPageDTO[]>(DEFAULT_SOLUTIONS_PAGES);
  const [landingMarquee, setLandingMarquee] = useState<LandingMarqueeConfigDTO>(
    DEFAULT_LANDING_MARQUEE
  );
  const [landingStack, setLandingStack] = useState<LandingStackConfigDTO>(
    DEFAULT_LANDING_STACK
  );
  const [selectedSolutionSlug, setSelectedSolutionSlug] = useState<string>(
    () => resolveSolutionSlugFromPath() ?? 'for-work'
  );
  const [selectedResourceSlug, setSelectedResourceSlug] = useState<ResourceSlug>(
    resolveResourceSlugFromPath
  );
  const [referralOffer, setReferralOffer] = useState<ReferralSettingsDTO>({
    enabled: true,
    referrerRewardCredits: 100,
    inviteeBonusCredits: 100,
    requireFirstAiUse: true,
  });

  // Public authentication & landing page state
  const [savedAuthState, setSavedAuthState] = useState<SavedPublicAuthState>(readSavedPublicAuth);
  const isAuthenticated = savedAuthState.signedIn;
  const [publicAuthScreen, setPublicAuthScreen] = useState<'landing' | 'signup' | 'login'>('landing');
  const [legalReturnTarget, setLegalReturnTarget] = useState<{
    route: AppRoute;
    publicScreen: 'landing' | 'signup' | 'login';
  }>({ route: 'dashboard', publicScreen: 'landing' });
  const [pendingLandingTemplate, setPendingLandingTemplate] = useState<TemplateDefinition | null>(
    null
  );

  // Strict in-memory admin authentication state (NEVER persisted to localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminSession, setAdminSession] = useState<AdminSessionInfo | null>(null);

  // In-app notifications state (unread badge + live sound alert)
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userNotifications, setUserNotifications] = useState<UserNotificationItemDTO[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [notificationSoundSettings, setNotificationSoundSettings] =
    useState<NotificationSoundSettingsDTO>({
      soundEnabled: true,
      ringtoneAssetId: null,
      ringtoneName: null,
      ringtoneMimeType: null,
      ringtoneUrl: null,
    });
  const [incomingNotifToast, setIncomingNotifToast] = useState<UserNotificationItemDTO | null>(
    null
  );

  const applyNotificationFeed = useCallback(
    (
      feed: {
        notifications: UserNotificationItemDTO[];
        unreadCount: number;
        soundSettings: NotificationSoundSettingsDTO;
      } | null,
      allowSoundAlert = false
    ) => {
      if (!feed) return;
      setUserNotifications(feed.notifications);
      setUnreadNotificationsCount(feed.unreadCount);
      setNotificationSoundSettings(feed.soundSettings);

      if (allowSoundAlert && userProfile.id) {
        const alertedIds = getAlertedNotificationIds(userProfile.id);
        const brandNewUnread = feed.notifications.filter((n) => !n.isRead && !alertedIds.has(n.id));
        if (brandNewUnread.length > 0) {
          rememberAlertedNotificationIds(
            userProfile.id,
            brandNewUnread.map((n) => n.id)
          );
          setIncomingNotifToast(brandNewUnread[0]);
          if (feed.soundSettings?.soundEnabled) {
            void playNotificationSound(feed.soundSettings.ringtoneUrl);
          }
        }
      }
    },
    [userProfile.id]
  );

  const refreshUserNotifications = useCallback(
    async (allowSoundAlert = true) => {
      if (!isAuthenticated) return;
      const feed = await fetchUserNotifications();
      applyNotificationFeed(feed, allowSoundAlert);
    },
    [isAuthenticated, applyNotificationFeed]
  );

  useEffect(() => {
    if (!isAuthenticated || !userProfile.id) {
      setUserNotifications([]);
      setUnreadNotificationsCount(0);
      setIncomingNotifToast(null);
      return;
    }

    void refreshUserNotifications(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshUserNotifications(true);
      }
    }, 25000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshUserNotifications(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAuthenticated, userProfile.id, refreshUserNotifications]);

  useEffect(() => {
    if (!incomingNotifToast) return;
    const t = window.setTimeout(() => setIncomingNotifToast(null), 7000);
    return () => window.clearTimeout(t);
  }, [incomingNotifToast]);

  const handleMarkNotificationRead = useCallback(
    async (id: string) => {
      const feed = await markNotificationReadApi(id);
      applyNotificationFeed(feed, false);
    },
    [applyNotificationFeed]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    const feed = await markAllNotificationsReadApi();
    applyNotificationFeed(feed, false);
  }, [applyNotificationFeed]);

  const handleDeleteNotification = useCallback(
    async (id: string) => {
      const feed = await deleteNotificationApi(id);
      applyNotificationFeed(feed, false);
    },
    [applyNotificationFeed]
  );

  const handleClearReadNotifications = useCallback(async () => {
    const feed = await clearReadNotificationsApi();
    applyNotificationFeed(feed, false);
  }, [applyNotificationFeed]);

  const refreshCatalog = useCallback(() => {
    const uid = isAuthenticated ? userProfile.id : undefined;
    fetchPublicCatalog(uid)
      .then((catalog) => {
        setTemplatesCatalog(catalog.templates ?? []);
        setPlansCatalog(catalog.plans ?? []);
        if (Array.isArray(catalog.customerStories)) {
          setCustomerStories(catalog.customerStories);
        }
        if (typeof catalog.templatesEnabledForUser === 'boolean') {
          setUserProfile((prev) =>
            prev.templatesEnabled === catalog.templatesEnabledForUser
              ? prev
              : { ...prev, templatesEnabled: catalog.templatesEnabledForUser }
          );
        }
        if (catalog.domains) {
          setDomainConfig(catalog.domains);
          setClientDomainConfig(catalog.domains);
        }
        if (typeof catalog.watermarkTargetUrl === 'string') {
          setClientWatermarkTargetUrl(catalog.watermarkTargetUrl);
        }
        if (catalog.legalDocuments) {
          setLegalDocuments(catalog.legalDocuments);
        }
        if (Array.isArray(catalog.solutionsPages) && catalog.solutionsPages.length > 0) {
          setSolutionsPages(catalog.solutionsPages);
        }
        if (catalog.landingMarquee && Array.isArray(catalog.landingMarquee.brands)) {
          setLandingMarquee(catalog.landingMarquee);
        }
        if (catalog.landingStack && Array.isArray(catalog.landingStack.items)) {
          setLandingStack(catalog.landingStack);
        }
      })
      .catch(() => {});
    fetchReferralOfferInfo()
      .then((cfg) => setReferralOffer(cfg))
      .catch(() => {});
  }, [isAuthenticated, userProfile.id, setUserProfile]);

  useEffect(() => {
    checkServerHealth()
      .then((res) => setAiConfigured(res.aiConfigured))
      .catch(() => setAiConfigured(false));

    refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    if (shouldUseGoogleIdentityPopup()) {
      void preloadGoogleIdentityScript().catch(() => {});
    }
  }, []);

  // Complete Supabase GitHub OAuth if Supabase redirected to site root (#access_token=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash || !rawHash.includes('access_token=')) return;
    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token')?.trim() || '';
    if (!accessToken) return;

    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);

    verifySupabaseOAuthSession(accessToken)
      .then(({ token, user }) => {
        if (window.opener) {
          try {
            window.opener.postMessage(
              { type: 'SELVIX_GITHUB_AUTH_SUCCESS', token, user },
              window.location.origin
            );
            window.close();
            return;
          } catch {
            // Fall through to authenticate current window
          }
        }
        setUserProfile((prev) => ({
          ...prev,
          id: user.uid,
          email: user.email,
          fullName: user.fullName || prev.fullName,
          workspaceName: user.workspaceName || prev.workspaceName,
          region: user.region || prev.region,
          planTier: (user.planTier as PlanTier) || prev.planTier,
          monthlyCreditsLimit: user.monthlyCreditsLimit ?? prev.monthlyCreditsLimit,
          topUpCredits: user.topUpCredits ?? prev.topUpCredits,
          creditsBalance: user.creditsBalance ?? prev.creditsBalance,
          templatesEnabled: Boolean(user.templatesEnabled),
          role: user.role || prev.role,
          avatarUrl: user.avatarUrl !== undefined ? user.avatarUrl : prev.avatarUrl,
          authProviders: user.authProviders ?? prev.authProviders,
          hasPassword: user.hasPassword ?? prev.hasPassword,
          emailVerified: user.emailVerified ?? prev.emailVerified,
          githubUsername:
            user.githubUsername !== undefined ? user.githubUsername : prev.githubUsername,
          status: user.status || prev.status,
          createdAt: user.createdAt || prev.createdAt,
        }));
        const nextAuth: SavedPublicAuthState = {
          signedIn: true,
          lastUsedProvider: 'github',
          uid: user.uid,
        };
        savePublicAuthState(nextAuth);
        setSavedAuthState(nextAuth);
      })
      .catch(() => {});
  }, [setUserProfile]);

  // Refresh latest legal documents from Cloud SQL whenever opening /privacy or /terms
  useEffect(() => {
    if (route !== 'privacy' && route !== 'terms') return;
    fetchPublicLegalDocuments()
      .then((res) => {
        if (res.documents) setLegalDocuments(res.documents);
        if (res.domains) {
          setDomainConfig(res.domains);
          setClientDomainConfig(res.domains);
        }
      })
      .catch(() => {});
  }, [route]);

  // Real live heartbeat telemetry
  useEffect(() => {
    return startLiveHeartbeat({
      projectId: 'platform',
      ownerUid: isAuthenticated && userProfile.id ? userProfile.id : 'landing-visitor',
      pagePath: typeof window !== 'undefined' ? window.location.pathname : '/',
    });
  }, [isAuthenticated, userProfile.id]);

  // Track real page views on route transitions
  useEffect(() => {
    if (route === 'admin' || route === 'admin-login') return;
    trackPageView({
      projectId:
        isAuthenticated && route === 'builder' && activeProject ? activeProject.id : 'platform',
      ownerUid: isAuthenticated && userProfile.id ? userProfile.id : 'landing-visitor',
      pagePath: !isAuthenticated
        ? publicAuthScreen === 'landing'
          ? '/'
          : `/${publicAuthScreen}`
        : route === 'dashboard'
        ? '/'
        : `/${route}`,
    });
  }, [isAuthenticated, publicAuthScreen, route, activeProject?.id, userProfile.id]);

  // Sync current workspace user record to PostgreSQL & claim any pending /invite/:code
  useEffect(() => {
    if (!isAuthenticated || !userProfile.id || !userProfile.email) return;
    syncWorkspaceUser({
      uid: userProfile.id,
      email: userProfile.email,
      fullName: userProfile.fullName,
      workspaceName: userProfile.workspaceName,
      region: userProfile.region,
    })
      .then(() => {
        try {
          const pendingCode = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
          if (pendingCode) {
            claimReferralInviteCode({
              code: pendingCode,
              uid: userProfile.id,
              email: userProfile.email,
            })
              .then(() => {
                window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
              })
              .catch(() => {});
          }
        } catch {}
      })
      .catch(() => {});
  }, [
    isAuthenticated,
    userProfile.id,
    userProfile.email,
    userProfile.fullName,
    userProfile.workspaceName,
    userProfile.region,
  ]);

  // Restore in-memory public session token from HttpOnly cookie on reload
  useEffect(() => {
    let cancelled = false;
    fetchPublicAuthSession()
      .then((session) => {
        if (cancelled || !session?.user) return;
        const verified = session.user;
        setUserProfile((prev) => ({
          ...prev,
          id: verified.uid,
          email: verified.email,
          fullName: verified.fullName || prev.fullName,
          workspaceName: verified.workspaceName || prev.workspaceName,
          region: verified.region || prev.region,
          planTier: (verified.planTier as PlanTier) || prev.planTier,
          monthlyCreditsLimit: verified.monthlyCreditsLimit ?? prev.monthlyCreditsLimit,
          topUpCredits: verified.topUpCredits ?? prev.topUpCredits,
          creditsBalance: verified.creditsBalance ?? prev.creditsBalance,
          templatesEnabled: Boolean(verified.templatesEnabled),
          role: verified.role || prev.role,
          avatarUrl: verified.avatarUrl !== undefined ? verified.avatarUrl : prev.avatarUrl,
          authProviders: verified.authProviders ?? prev.authProviders,
          hasPassword: verified.hasPassword ?? prev.hasPassword,
          emailVerified: verified.emailVerified ?? prev.emailVerified,
          githubUsername:
            verified.githubUsername !== undefined ? verified.githubUsername : prev.githubUsername,
          status: verified.status || prev.status,
          createdAt: verified.createdAt || prev.createdAt,
        }));
        setSavedAuthState((prev) => {
          if (prev.signedIn && prev.uid === verified.uid) return prev;
          const next: SavedPublicAuthState = {
            signedIn: true,
            lastUsedProvider: prev.lastUsedProvider,
            uid: verified.uid,
          };
          savePublicAuthState(next);
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [setUserProfile]);

  // Load verified shared projects belonging to the signed-in collaborator
  useEffect(() => {
    if (!isAuthenticated || !userProfile.id) return;
    if (
      route !== 'dashboard' &&
      route !== 'projects' &&
      route !== 'builder' &&
      route !== 'verify-invite'
    ) {
      return;
    }
    let cancelled = false;
    fetchSharedProjectsApi()
      .then((shared) => {
        if (!cancelled) mergeSharedProjects(shared);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userProfile.id, route, mergeSharedProjects]);

  // Load signed-in user's saved projects, AI chats, and snapshots from PostgreSQL on login / reload / domain switch
  useEffect(() => {
    if (!isAuthenticated || !userProfile.id || userProfile.id === 'user-selvix-local') {
      return;
    }
    let cancelled = false;
    const uid = userProfile.id;
    fetchOwnedProjectsApi()
      .then((serverProjects) => {
        if (cancelled) return;
        mergeOwnedProjectsFromServer(serverProjects, uid, deletedOwnedIdsRef.current);
        setOwnedSyncReadyUid(uid);
      })
      .catch(() => {
        if (!cancelled) setOwnedSyncReadyUid(uid);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userProfile.id, mergeOwnedProjectsFromServer]);

  // Keep user's PostgreSQL owned projects, AI chat messages & snapshots synced (with retry + tab-close flush)
  const latestSyncPayloadRef = useRef<{
    ownerUid: string;
    ownerEmail: string;
    projects: Project[];
  } | null>(null);

  useEffect(() => {
    const ownedProjects = projects.filter((p) => !p.isShared);
    if (
      !isAuthenticated ||
      !userProfile.id ||
      userProfile.id === 'user-selvix-local' ||
      ownedSyncReadyUid !== userProfile.id ||
      ownedProjects.length === 0
    ) {
      latestSyncPayloadRef.current = null;
      return;
    }

    const payload = {
      ownerUid: userProfile.id,
      ownerEmail: userProfile.email,
      projects: ownedProjects,
    };
    latestSyncPayloadRef.current = payload;

    let cancelled = false;
    let retryTimer: number | undefined;
    const timer = window.setTimeout(() => {
      syncUserProjectsToServer(payload).catch((err) => {
        if (cancelled) return;
        console.warn('[Selvix Sync] Retrying project sync after error:', err instanceof Error ? err.message : err);
        retryTimer = window.setTimeout(() => {
          if (!cancelled && latestSyncPayloadRef.current) {
            syncUserProjectsToServer(latestSyncPayloadRef.current).catch(() => {});
          }
        }, 2000);
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [isAuthenticated, ownedSyncReadyUid, userProfile.id, userProfile.email, projects]);

  useEffect(() => {
    const flushPendingSync = () => {
      const payload = latestSyncPayloadRef.current;
      if (!payload || payload.projects.length === 0) return;
      void syncUserProjectsToServer({ ...payload, keepalive: true }).catch(() => {});
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSync();
    };
    window.addEventListener('pagehide', flushPendingSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPendingSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Firebase Auth readiness gate + quota-safe Firestore mirror sync (only when signed into Firebase with verified email)
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseAuthUid, setFirebaseAuthUid] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseAuthUid(fbUser && fbUser.emailVerified ? fbUser.uid : null);
      setFirebaseAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseAuthUid || !isAuthenticated) return;
    void syncAuthenticatedUserToFirestore({
      displayName: userProfile.fullName,
      workspaceName: userProfile.workspaceName,
      marketRegion: userProfile.region,
    }).catch((err) => {
      console.error('Firestore profile sync skipped:', err);
    });
  }, [
    firebaseAuthReady,
    firebaseAuthUid,
    isAuthenticated,
    userProfile.fullName,
    userProfile.workspaceName,
    userProfile.region,
  ]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseAuthUid || !isAuthenticated) return;
    const ownedProjects = projects.filter((p) => !p.isShared).slice(0, 10);
    if (ownedProjects.length === 0) return;

    const timer = window.setTimeout(() => {
      for (const proj of ownedProjects) {
        void syncWorkspaceProjectToFirestore({
          id: proj.id,
          name: proj.name,
          description: proj.description,
          status: 'ready',
        }).catch((err) => {
          console.error('Firestore project sync skipped:', err);
        });
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [firebaseAuthReady, firebaseAuthUid, isAuthenticated, projects]);

  // Sync authoritative plan tier & per-user templatesEnabled from PostgreSQL on initial boot / route return
  useEffect(() => {
    if (!isAuthenticated || !userProfile.id) return;
    fetchWatermarkEntitlements(userProfile.id)
      .then((ent) => {
        setUserProfile((prev) => {
          const nextPlan = (ent.planTier as typeof prev.planTier) || prev.planTier;
          const nextTplEnabled = Boolean(ent.templatesEnabled);
          if (nextPlan === prev.planTier && nextTplEnabled === Boolean(prev.templatesEnabled)) {
            return prev;
          }
          return {
            ...prev,
            planTier: nextPlan,
            templatesEnabled: nextTplEnabled,
          };
        });
      })
      .catch(() => {});
  }, [isAuthenticated, userProfile.id, setUserProfile]);

  // Keep browser URL synced with routes and support back/forward
  useEffect(() => {
    const onPopState = () => {
      const nextRoute = resolveInitialRoute();
      if (nextRoute === 'verify-invite') {
        const tok = resolveInitialShareInviteToken();
        if (tok) setPendingShareInviteToken(tok);
      }
      if (nextRoute === 'solutions') {
        const slug = resolveSolutionSlugFromPath();
        if (slug) setSelectedSolutionSlug(slug);
      }
      if (nextRoute === 'resources') {
        setSelectedResourceSlug(resolveResourceSlugFromPath());
      }
      setRoute(nextRoute);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncUrlForRoute = useCallback(
    (nextRoute: AppRoute, explicitSlug?: string) => {
      if (typeof window === 'undefined') return;
      const targetUrl =
        nextRoute === 'admin-login' || nextRoute === 'admin'
          ? ADMIN_SECRET_PATH
          : nextRoute === 'verify-invite' && pendingShareInviteToken
          ? `/verify-invite?token=${encodeURIComponent(pendingShareInviteToken)}`
          : nextRoute === 'deployments'
          ? '/deployments'
          : nextRoute === 'integrations'
          ? '/integrations'
          : nextRoute === 'privacy'
          ? '/privacy'
          : nextRoute === 'terms'
          ? '/terms'
          : nextRoute === 'capabilities'
          ? '/capabilities'
          : nextRoute === 'community'
          ? '/community'
          : nextRoute === 'resources'
          ? `/resources/${encodeURIComponent(explicitSlug || selectedResourceSlug || 'hosting')}`
          : nextRoute === 'pricing'
          ? '/pricing'
          : nextRoute === 'security'
          ? '/security'
          : nextRoute === 'founder-guide'
          ? '/security/founder-guide'
          : nextRoute === 'solutions'
          ? `/solutions/${encodeURIComponent(explicitSlug || selectedSolutionSlug || 'for-work')}`
          : '/';
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    },
    [pendingShareInviteToken, selectedResourceSlug, selectedSolutionSlug]
  );

  // Enforce backend session verification whenever entering hidden Admin route
  useEffect(() => {
    if (route !== 'admin') return;
    if (!adminToken || !adminSession) {
      setRoute('admin-login');
      syncUrlForRoute('admin-login');
      return;
    }

    let cancelled = false;
    fetchAdminMe(adminToken)
      .then(({ user }) => {
        if (!cancelled) setAdminSession(user);
      })
      .catch(() => {
        if (!cancelled) {
          setAdminToken(null);
          setAdminSession(null);
          setRoute('admin-login');
          syncUrlForRoute('admin-login');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route, adminToken, adminSession, syncUrlForRoute]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const totalTokensUsed = usageRecords.reduce((sum, r) => sum + r.totalTokens, 0);
  const totalCreditsUsed = usageRecords.reduce((sum, r) => sum + r.creditsUsed, 0);

  const templatesAvailableForUser =
    Boolean(userProfile.templatesEnabled) && (templatesCatalog?.length ?? 0) > 0;

  const openLegalPage = useCallback(
    (doc: LegalDocumentId, explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'privacy' || route === 'terms' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute(doc);
      syncUrlForRoute(doc);
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openSolutionPage = useCallback(
    (slug: string, explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      const normalized = slug.trim().toLowerCase() || 'for-work';
      setLegalReturnTarget((prev) => ({
        route: route === 'solutions' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setSelectedSolutionSlug(normalized);
      setRoute('solutions');
      syncUrlForRoute('solutions', normalized);
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openPricingPage = useCallback(
    (explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'pricing' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute('pricing');
      syncUrlForRoute('pricing');
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openSecurityPage = useCallback(
    (explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'security' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute('security');
      syncUrlForRoute('security');
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openFounderGuidePage = useCallback(
    (explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'founder-guide' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute('founder-guide');
      syncUrlForRoute('founder-guide');
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openCapabilitiesPage = useCallback(
    (explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'capabilities' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute('capabilities');
      syncUrlForRoute('capabilities');
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openCommunityPage = useCallback(
    (explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'community' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setRoute('community');
      syncUrlForRoute('community');
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const openResourcePage = useCallback(
    (slug: ResourceSlug, explicitPublicScreen?: 'landing' | 'signup' | 'login') => {
      setLegalReturnTarget((prev) => ({
        route: route === 'resources' ? prev.route : route,
        publicScreen: explicitPublicScreen ?? publicAuthScreen,
      }));
      setSelectedResourceSlug(slug);
      setRoute('resources');
      syncUrlForRoute('resources', slug);
    },
    [publicAuthScreen, route, syncUrlForRoute]
  );

  const handleCloseLegalPage = useCallback(() => {
    const returnRoute =
      legalReturnTarget.route === 'privacy' ||
      legalReturnTarget.route === 'terms' ||
      legalReturnTarget.route === 'solutions' ||
      legalReturnTarget.route === 'capabilities' ||
      legalReturnTarget.route === 'community' ||
      legalReturnTarget.route === 'resources' ||
      legalReturnTarget.route === 'pricing' ||
      legalReturnTarget.route === 'security' ||
      legalReturnTarget.route === 'founder-guide'
        ? 'dashboard'
        : legalReturnTarget.route;
    if (!isAuthenticated) {
      setPublicAuthScreen(legalReturnTarget.publicScreen);
      setRoute('dashboard');
      syncUrlForRoute('dashboard');
      return;
    }
    if (returnRoute === 'admin' && (!adminToken || !adminSession)) {
      setRoute('dashboard');
      syncUrlForRoute('dashboard');
      return;
    }
    setRoute(returnRoute);
    syncUrlForRoute(returnRoute);
  }, [adminSession, adminToken, isAuthenticated, legalReturnTarget, syncUrlForRoute]);

  const handleNavigate = useCallback(
    (nextRoute: AppRoute, filter?: ProjectListFilter) => {
      if (filter) setProjectFilter(filter);
      if (nextRoute === 'privacy' || nextRoute === 'terms') {
        openLegalPage(nextRoute);
        return;
      }
      if (nextRoute === 'templates' && !templatesAvailableForUser) {
        setRoute('dashboard');
        syncUrlForRoute('dashboard');
        return;
      }
      if (nextRoute === 'admin' || nextRoute === 'admin-login') {
        return;
      }
      setRoute(nextRoute);
      syncUrlForRoute(nextRoute);
    },
    [openLegalPage, syncUrlForRoute, templatesAvailableForUser]
  );

  const handleStartFromPrompt = useCallback(
    (
      prompt: string,
      mode: 'build' | 'plan',
      attachments?: PromptAttachment[],
      targetStack?: ProjectStackId,
      targetDatabase?: DatabaseTargetId
    ) => {
      const created = createBlankProject('Untitled App', prompt.slice(0, 120));
      if (targetStack || targetDatabase) {
        updateProjectStack(created.id, targetStack, targetDatabase);
      }
      setPendingPrompt({ prompt, mode, attachments, targetStack, targetDatabase });
      setRoute('builder');
      syncUrlForRoute('builder');
    },
    [createBlankProject, syncUrlForRoute, updateProjectStack]
  );

  const handleNewProject = useCallback(() => {
    createBlankProject(`Project ${projects.length + 1}`, 'Multi-language software workspace');
    setRoute('builder');
    syncUrlForRoute('builder');
  }, [createBlankProject, projects.length, syncUrlForRoute]);

  const handleOpenProject = useCallback(
    (projectId: string) => {
      setActiveProjectId(projectId);
      setRoute('builder');
      syncUrlForRoute('builder');
    },
    [setActiveProjectId, syncUrlForRoute]
  );

  const handleUseTemplate = useCallback(
    (template: TemplateDefinition) => {
      createProjectFromTemplate(template);
      setRoute('builder');
      syncUrlForRoute('builder');
    },
    [createProjectFromTemplate, syncUrlForRoute]
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      deletedOwnedIdsRef.current.add(projectId);
      deleteProject(projectId);
      if (isAuthenticated && userProfile.id && userProfile.id !== 'user-selvix-local') {
        deleteUserProjectApi(projectId).catch(() => {});
      }
    },
    [deleteProject, isAuthenticated, userProfile.id]
  );

  const handlePublicAuthenticated = useCallback(
    (verified: VerifiedPublicUserDTO, provider: AuthProviderId) => {
      setUserProfile((prev) => ({
        ...prev,
        id: verified.uid,
        email: verified.email,
        fullName: verified.fullName || prev.fullName,
        workspaceName: verified.workspaceName || prev.workspaceName,
        region: verified.region || prev.region,
        planTier: (verified.planTier as PlanTier) || prev.planTier,
        monthlyCreditsLimit: verified.monthlyCreditsLimit ?? prev.monthlyCreditsLimit,
        topUpCredits: verified.topUpCredits ?? prev.topUpCredits,
        creditsBalance: verified.creditsBalance ?? prev.creditsBalance,
        templatesEnabled: Boolean(verified.templatesEnabled),
        role: verified.role || prev.role,
        avatarUrl: verified.avatarUrl !== undefined ? verified.avatarUrl : prev.avatarUrl,
        authProviders: verified.authProviders ?? prev.authProviders,
        hasPassword: verified.hasPassword ?? prev.hasPassword,
        emailVerified: verified.emailVerified ?? prev.emailVerified,
        githubUsername:
          verified.githubUsername !== undefined ? verified.githubUsername : prev.githubUsername,
        status: verified.status || prev.status,
        createdAt: verified.createdAt || prev.createdAt,
      }));

      const nextAuth: SavedPublicAuthState = {
        signedIn: true,
        lastUsedProvider: provider,
        uid: verified.uid,
      };
      savePublicAuthState(nextAuth);
      setSavedAuthState(nextAuth);
      setPublicAuthScreen('landing');

      fetchSharedProjectsApi()
        .then(mergeSharedProjects)
        .catch(() => {});

      if (pendingShareInviteToken) {
        setPendingLandingTemplate(null);
        setRoute('verify-invite');
        syncUrlForRoute('verify-invite');
      } else if (pendingLandingTemplate && verified.templatesEnabled) {
        const tpl = pendingLandingTemplate;
        setPendingLandingTemplate(null);
        createProjectFromTemplate(tpl);
        setRoute('builder');
        syncUrlForRoute('builder');
      } else if (pendingPrompt) {
        setPendingLandingTemplate(null);
        createBlankProject('Untitled App', pendingPrompt.prompt.slice(0, 120));
        setRoute('builder');
        syncUrlForRoute('builder');
      } else {
        setPendingLandingTemplate(null);
        setRoute('dashboard');
        syncUrlForRoute('dashboard');
      }
    },
    [
      createBlankProject,
      createProjectFromTemplate,
      mergeSharedProjects,
      pendingLandingTemplate,
      pendingPrompt,
      pendingShareInviteToken,
      setUserProfile,
      syncUrlForRoute,
    ]
  );

  const handlePublicLogout = useCallback(() => {
    signOut(auth).catch(() => {});
    logoutPublicServerSession().catch(() => {});
    const nextAuth: SavedPublicAuthState = {
      signedIn: false,
      lastUsedProvider: savedAuthState.lastUsedProvider,
    };
    savePublicAuthState(nextAuth);
    setSavedAuthState(nextAuth);
    setPublicAuthScreen('landing');
    setPendingLandingTemplate(null);
    setPendingPrompt(null);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setInviteOpen(false);
    setAppearanceOpen(false);
    setRoute('dashboard');
    syncUrlForRoute('dashboard');
  }, [savedAuthState.lastUsedProvider, syncUrlForRoute]);

  // Full-screen dedicated hidden Admin Authentication route
  if (route === 'admin-login' || (route === 'admin' && (!adminToken || !adminSession))) {
    return (
      <AdminLoginPage
        onAuthenticated={(token, user) => {
          setAdminToken(token);
          setAdminSession(user);
          setRoute('admin');
          syncUrlForRoute('admin');
        }}
        onBackToApp={() => handleNavigate('dashboard')}
      />
    );
  }

  // Protected Admin Dashboard route
  if (route === 'admin' && adminToken && adminSession) {
    return (
      <AdminDashboardPage
        token={adminToken}
        initialUser={adminSession}
        onUnauthorized={() => {
          setAdminToken(null);
          setAdminSession(null);
          setRoute('admin-login');
          syncUrlForRoute('admin-login');
        }}
        onBackToApp={() => handleNavigate('dashboard')}
        onCatalogUpdated={refreshCatalog}
        onPreviewLegal={(doc) => openLegalPage(doc)}
        onPreviewSolution={(slug) => openSolutionPage(slug)}
      />
    );
  }

  // Dedicated Solutions Showcase Pages (/solutions/:slug)
  if (route === 'solutions') {
    return (
      <SolutionsPage
        slug={selectedSolutionSlug}
        solutionsPages={solutionsPages}
        domainConfig={domainConfig}
        isAuthenticated={isAuthenticated}
        onSelectSolution={(slug) => openSolutionPage(slug)}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
        onOpenIntegrations={() => {
          setRoute('integrations');
          syncUrlForRoute('integrations');
        }}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSecurity={() => openSecurityPage('landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
      />
    );
  }

  // Dedicated Capabilities Page (/capabilities)
  if (route === 'capabilities') {
    return (
      <CapabilitiesPage
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSecurity={() => openSecurityPage('landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
      />
    );
  }

  // Dedicated Community Hub Page (/community)
  if (route === 'community') {
    return (
      <CommunityPage
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        customerStories={customerStories}
        templatesCatalog={templatesCatalog ?? []}
        referralOffer={referralOffer}
        isAuthenticated={isAuthenticated}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithTemplate={(tpl) => {
          if (isAuthenticated) {
            handleUseTemplate(tpl);
          } else {
            setPendingLandingTemplate(tpl);
            setPendingPrompt(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSecurity={() => openSecurityPage('landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
      />
    );
  }

  // Dedicated Resource Guides (/resources/:slug)
  if (route === 'resources') {
    return (
      <ResourcesPage
        slug={selectedResourceSlug}
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onSelectResource={(slug) => openResourcePage(slug, 'landing')}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSecurity={() => openSecurityPage('landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
      />
    );
  }

  // Dedicated Light-Mode Pricing Page (/pricing)
  if (route === 'pricing') {
    return (
      <PricingPage
        domainConfig={domainConfig}
        plansCatalog={plansCatalog}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onSelectPlanCheckout={() => {
          if (isAuthenticated) {
            setRoute('plans');
            syncUrlForRoute('plans');
          } else {
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
        onOpenSecurity={() => openSecurityPage('landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
      />
    );
  }

  // Dedicated Security Showcase Page (/security)
  if (route === 'security') {
    return (
      <SecurityPage
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
        onOpenFounderGuide={() => openFounderGuidePage('landing')}
      />
    );
  }

  // Dedicated Full-Page Founder Security Guide (/security/founder-guide)
  if (route === 'founder-guide') {
    return (
      <FounderGuidePage
        domainConfig={domainConfig}
        solutionsPages={solutionsPages}
        isAuthenticated={isAuthenticated}
        onBackHome={handleCloseLegalPage}
        onBackToSecurity={() => openSecurityPage('landing')}
        onOpenAuth={(mode) => {
          if (isAuthenticated) {
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          } else {
            setPublicAuthScreen(mode);
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onStartWithPrompt={(prompt, mode) => {
          if (isAuthenticated) {
            handleStartFromPrompt(prompt, mode);
          } else {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
            setRoute('dashboard');
            syncUrlForRoute('dashboard');
          }
        }}
        onOpenPricing={() => openPricingPage('landing')}
        onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
        onOpenCapabilities={() => openCapabilitiesPage('landing')}
        onOpenCommunity={() => openCommunityPage('landing')}
        onOpenResource={(slug) => openResourcePage(slug, 'landing')}
        onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
      />
    );
  }

  // Dedicated Full-Page Legal Documentation (/privacy & /terms)
  if (route === 'privacy' || route === 'terms') {
    return (
      <LegalPage
        docType={route}
        legalDocuments={legalDocuments}
        domainConfig={domainConfig}
        isAuthenticated={isAuthenticated}
        onSwitchDoc={(nextDoc) => {
          setRoute(nextDoc);
          syncUrlForRoute(nextDoc);
        }}
        onBack={handleCloseLegalPage}
        onOpenAuth={(mode) => {
          setPublicAuthScreen(mode);
          setRoute('dashboard');
          syncUrlForRoute('dashboard');
        }}
      />
    );
  }

  // Project Collaborator Invite Verification Route (/verify-invite?token=...)
  if (
    route === 'verify-invite' &&
    pendingShareInviteToken &&
    (isAuthenticated || publicAuthScreen === 'landing')
  ) {
    return (
      <VerifyInvitePage
        token={pendingShareInviteToken}
        isAuthenticated={isAuthenticated}
        currentUserEmail={userProfile.email}
        onOpenAuth={(mode) => {
          setPublicAuthScreen(mode);
        }}
        onVerified={(sharedProject) => {
          setPendingShareInviteToken(null);
          try {
            window.sessionStorage.removeItem(PENDING_SHARE_TOKEN_STORAGE_KEY);
          } catch {}
          if (sharedProject) {
            upsertSharedProject(sharedProject);
            setRoute('builder');
            syncUrlForRoute('builder');
          } else {
            fetchSharedProjectsApi()
              .then(mergeSharedProjects)
              .catch(() => {});
            setRoute('projects');
            syncUrlForRoute('projects');
          }
        }}
        onSwitchAccount={() => {
          signOut(auth).catch(() => {});
          logoutPublicServerSession().catch(() => {});
          const nextAuth: SavedPublicAuthState = {
            signedIn: false,
            lastUsedProvider: savedAuthState.lastUsedProvider,
          };
          savePublicAuthState(nextAuth);
          setSavedAuthState(nextAuth);
          setPublicAuthScreen('login');
        }}
        onBackHome={() => {
          setPendingShareInviteToken(null);
          try {
            window.sessionStorage.removeItem(PENDING_SHARE_TOKEN_STORAGE_KEY);
          } catch {}
          setRoute('dashboard');
          syncUrlForRoute('dashboard');
        }}
      />
    );
  }

  // Public Unauthenticated Experience (Landing Page & Sign Up / Log In)
  if (!isAuthenticated) {
    if (publicAuthScreen === 'signup' || publicAuthScreen === 'login') {
      return (
        <AuthPage
          initialMode={publicAuthScreen}
          lastUsedProvider={savedAuthState.lastUsedProvider}
          pendingPromptPreview={pendingPrompt?.prompt ?? pendingLandingTemplate?.name ?? null}
          supportEmail={domainConfig.supportEmail}
          studioDomain={domainConfig.studioDomain}
          onBack={() => setPublicAuthScreen('landing')}
          onOpenLegal={(doc) => openLegalPage(doc, publicAuthScreen)}
          onAuthenticated={handlePublicAuthenticated}
        />
      );
    }

    if (isRunningAsInstalledApp()) {
      return (
        <AppWelcomeScreen
          onGetStarted={() => setPublicAuthScreen('signup')}
          onLogin={() => setPublicAuthScreen('login')}
          onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
        />
      );
    }

    return (
      <>
        <PWAInstallBanner />
        <LandingPage
          domainConfig={domainConfig}
          templatesCatalog={templatesCatalog}
          plansCatalog={plansCatalog}
          customerStories={customerStories}
          solutionsPages={solutionsPages}
          landingMarquee={landingMarquee}
          landingStack={landingStack}
          onOpenAuth={(mode) => setPublicAuthScreen(mode)}
          onStartWithPrompt={(prompt, mode) => {
            setPendingPrompt({ prompt, mode });
            setPendingLandingTemplate(null);
            setPublicAuthScreen('signup');
          }}
          onStartWithTemplate={(template) => {
            setPendingLandingTemplate(template);
            setPendingPrompt(null);
            setPublicAuthScreen('signup');
          }}
          onOpenLegal={(doc) => openLegalPage(doc, 'landing')}
          onOpenSolution={(slug) => openSolutionPage(slug, 'landing')}
          onOpenCapabilities={() => openCapabilitiesPage('landing')}
          onOpenCommunity={() => openCommunityPage('landing')}
          onOpenResource={(slug) => openResourcePage(slug, 'landing')}
          onOpenPricing={() => openPricingPage('landing')}
          onOpenSecurity={() => openSecurityPage('landing')}
          onOpenFounderGuide={() => openFounderGuidePage('landing')}
        />
      </>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-slate-100 dark:bg-[#05070D] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeRoute={route}
        projectFilter={projectFilter}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenNotifications={() => {
          setNotificationsOpen(true);
          void refreshUserNotifications(false);
        }}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenInvite={() => setInviteOpen(true)}
        referralOfferCredits={referralOffer.referrerRewardCredits}
        referralOfferEnabled={referralOffer.enabled}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenAppearance={() => setAppearanceOpen(true)}
        onLogout={handlePublicLogout}
        userProfile={userProfile}
        totalProjects={projects.length}
        totalTokensUsed={totalTokensUsed}
        templatesAvailable={templatesAvailableForUser}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {route === 'dashboard' && (
          <div
            className={`lg:hidden flex items-center justify-between px-4 shrink-0 ${
              isChristmas
                ? 'h-14 bg-white text-[#071B49] border-b border-slate-100 shadow-[0_1px_6px_rgba(7,27,73,0.06)]'
                : 'h-12 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14]'
            }`}
          >
            <button
              onClick={() => setMobileMenuOpen(true)}
              className={`p-1.5 rounded-lg cursor-pointer ${
                isChristmas ? 'text-[#071B49] hover:bg-slate-100' : 'text-slate-700 dark:text-slate-200'
              }`}
              aria-label="Open navigation"
            >
              <Menu className={isChristmas ? 'w-6 h-6 stroke-[2.2]' : 'w-5 h-5'} />
            </button>
            <div className="flex items-center gap-2">
              <BrandLogo size={isChristmas ? 28 : 22} className="shrink-0" />
              <span
                className={`font-display tracking-wider ${
                  isChristmas
                    ? 'text-[15px] font-extrabold text-[#071B49]'
                    : 'text-xs font-bold'
                }`}
              >
                SELVIX AI BUILDER
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(true);
                void refreshUserNotifications(false);
              }}
              className={`relative p-1.5 rounded-lg cursor-pointer ${
                isChristmas
                  ? 'text-[#071B49] hover:bg-slate-100'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              aria-label="Open notifications"
            >
              <Bell className={isChristmas ? 'w-6 h-6 stroke-[2]' : 'w-5 h-5'} />
              {unreadNotificationsCount > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 rounded-full bg-[#DC2626] text-white font-bold flex items-center justify-center tabular-nums ring-2 ring-white ${
                    isChristmas ? 'min-w-[18px] h-[18px] px-1 text-[10px]' : 'min-w-[16px] h-4 px-1 text-[9px]'
                  }`}
                >
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        )}

        {(route === 'dashboard' || (route === 'templates' && !templatesAvailableForUser)) && (
          <DashboardPage
            userId={userProfile.id}
            userName={userProfile.fullName}
            projects={projects}
            templatesCatalog={templatesCatalog}
            templatesAvailable={templatesAvailableForUser}
            dashboardBackground={dashboardBackground}
            onOpenAppearance={() => setAppearanceOpen(true)}
            onOpenNotifications={() => {
              setNotificationsOpen(true);
              void refreshUserNotifications(false);
            }}
            unreadNotificationsCount={unreadNotificationsCount}
            onStartFromPrompt={handleStartFromPrompt}
            onOpenProject={handleOpenProject}
            onUseTemplate={handleUseTemplate}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'builder' && (
          <BuilderWorkspacePage
            project={activeProject}
            projects={projects}
            userProfile={userProfile}
            domainConfig={domainConfig}
            pendingPrompt={pendingPrompt}
            onConsumePendingPrompt={() => setPendingPrompt(null)}
            aiConfigured={aiConfigured}
            theme={theme}
            settings={settings}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onSwitchProject={setActiveProjectId}
            onNewProject={handleNewProject}
            onRenameProject={renameProject}
            onToggleStar={toggleStarProject}
            onDeleteProject={(id) => {
              handleDeleteProject(id);
              setRoute('projects');
            }}
            onUpdateSharing={updateProjectSharing}
            onUpdateSubdomain={updateProjectSubdomain}
            onUpdateProjectStack={updateProjectStack}
            onUpdateFiles={updateProjectFiles}
            onSaveSingleFile={saveSingleFile}
            onDeleteSingleFile={deleteSingleFile}
            onAppendMessages={appendMessages}
            onSetMessageFeedback={updateMessageFeedback}
            onUpdateMessagePlanSpec={updateMessagePlanSpec}
            onRestoreVersion={restoreVersion}
            onLogAIUsage={logAIUsage}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'deployments' && (
          <DeploymentsPage
            projects={projects}
            activeProject={activeProject}
            userProfile={userProfile}
            onSelectProject={setActiveProjectId}
            onUpdateSubdomain={updateProjectSubdomain}
            onNavigate={handleNavigate}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}

        {route === 'integrations' && (
          <IntegrationsPage
            userId={userProfile.id}
            userEmail={userProfile.email}
            userName={userProfile.fullName}
            userAvatarUrl={userProfile.avatarUrl}
            userWorkspaceName={userProfile.workspaceName}
            projects={projects}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}

        {route === 'projects' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <ProjectsPage
              projects={projects}
              templatesCatalog={templatesCatalog}
              initialFilter={projectFilter}
              onOpenProject={handleOpenProject}
              onNewProject={handleNewProject}
              onRenameProject={renameProject}
              onToggleStar={toggleStarProject}
              onDeleteProject={handleDeleteProject}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'templates' && templatesAvailableForUser && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <TemplatesPage
              templatesCatalog={templatesCatalog}
              onUseTemplate={handleUseTemplate}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'usage' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <UsagePage
              usageRecords={usageRecords}
              userProfile={userProfile}
              aiConfigured={aiConfigured}
              onOpenPlans={() => handleNavigate('plans')}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'plans' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <PlansPage
              userProfile={userProfile}
              creditsUsedThisMonth={totalCreditsUsed}
              plansCatalog={plansCatalog}
              publishDomain={domainConfig.publishDomain}
              onUpdateProfile={setUserProfile}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'settings' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <SettingsPage
              theme={theme}
              themePreference={themePreference}
              onSetTheme={setTheme}
              dashboardBackground={dashboardBackground}
              onSetDashboardBackground={setDashboardBackground}
              onBack={() => handleNavigate('dashboard')}
              settings={settings}
              onUpdateSettings={setSettings}
              onResetLocalData={clearAllLocalData}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'analytics' && (
          <AnalyticsPage
            userProfile={userProfile}
            projects={projects}
            onNavigate={handleNavigate}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenInvite={() => setInviteOpen(true)}
          />
        )}

        {route === 'help' && (
          <HelpSupportPage
            onNavigate={handleNavigate}
            onOpenInvite={() => setInviteOpen(true)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}

        {route === 'profile' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <ProfilePage
              profile={userProfile}
              totalProjects={projects.length}
              totalTokensUsed={totalTokensUsed}
              onSaveProfile={setUserProfile}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}
      </div>
        {searchOpen && (
          <SearchModal
            open={searchOpen}
            projects={projects}
            templatesCatalog={templatesCatalog}
            templatesAvailable={templatesAvailableForUser}
            onSelectProject={handleOpenProject}
            onSelectTemplate={handleUseTemplate}
            onClose={() => setSearchOpen(false)}
          />
        )}

        {inviteOpen && (
          <InviteBottomSheet
            open={inviteOpen}
            userId={userProfile.id}
            userEmail={userProfile.email}
            onClose={() => setInviteOpen(false)}
          />
        )}

        {appearanceOpen && (
          <AppearanceModal
            open={appearanceOpen}
            onClose={() => setAppearanceOpen(false)}
            themePreference={themePreference}
            resolvedTheme={theme}
            onSelectTheme={setTheme}
            dashboardBackground={dashboardBackground}
            onSelectDashboardBackground={setDashboardBackground}
          />
        )}
        <NotificationCenterModal
          open={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
          notifications={userNotifications}
          unreadCount={unreadNotificationsCount}
          soundSettings={notificationSoundSettings}
          onMarkRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onDelete={handleDeleteNotification}
          onClearRead={handleClearReadNotifications}
          onNavigatePath={(targetPath) => {
            const clean = targetPath.replace(/^\/+/, '').split('/')[0] as AppRoute;
            const validRoutes: AppRoute[] = [
              'dashboard',
              'builder',
              'projects',
              'analytics',
              'templates',
              'usage',
              'settings',
              'help',
              'profile',
              'plans',
              'deployments',
              'integrations',
            ];
            if (validRoutes.includes(clean)) {
              handleNavigate(clean);
            }
          }}
        />

        {incomingNotifToast && !notificationsOpen && (
          <div className="fixed bottom-5 right-5 z-[110] max-w-sm w-[calc(100vw-2.5rem)] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] shadow-2xl overflow-hidden">
            <div className="flex items-start gap-3 p-3.5">
              {incomingNotifToast.imageUrl ? (
                <img
                  src={incomingNotifToast.imageUrl}
                  alt=""
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-white/10"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setIncomingNotifToast(null);
                  setNotificationsOpen(true);
                }}
                className="flex-1 min-w-0 text-left"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
                  New Notification ({unreadNotificationsCount})
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {incomingNotifToast.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                  {incomingNotifToast.message}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIncomingNotifToast(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
                aria-label="Close notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      <OfflineIndicator />
    </div>
  );
}
