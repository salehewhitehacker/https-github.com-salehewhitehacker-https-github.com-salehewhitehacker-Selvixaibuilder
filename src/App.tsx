import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import type {
  AdminSessionInfo,
  AppRoute,
  PlanConfigDTO,
  PlatformTemplateSummary,
  PromptAttachment,
  ReferralSettingsDTO,
  TemplateDefinition,
} from './shared/types/models.ts';
import { useTheme } from './client/hooks/useTheme.ts';
import { useProjects } from './client/hooks/useProjects.ts';
import { checkServerHealth } from './client/services/apiClient.ts';
import {
  fetchAdminMe,
  fetchPublicCatalog,
  syncWorkspaceUser,
} from './client/services/adminApi.ts';
import {
  startLiveHeartbeat,
  trackPageView,
} from './client/services/analyticsTracker.ts';
import {
  claimReferralInviteCode,
  fetchReferralOfferInfo,
  fetchWatermarkEntitlements,
  syncUserProjectsToServer,
} from './client/services/platformApi.ts';
import { Sidebar, type ProjectListFilter } from './client/components/Sidebar.tsx';
import { AppearanceModal } from './client/components/AppearancePanel.tsx';
import { SearchModal } from './client/components/SearchModal.tsx';
import { InviteBottomSheet } from './client/components/InviteBottomSheet.tsx';
import { DashboardPage } from './client/pages/DashboardPage.tsx';
import { BuilderWorkspacePage } from './client/pages/BuilderWorkspacePage.tsx';
import { ProjectsPage } from './client/pages/ProjectsPage.tsx';
import { AnalyticsPage } from './client/pages/AnalyticsPage.tsx';
import { TemplatesPage } from './client/pages/TemplatesPage.tsx';
import { UsagePage } from './client/pages/UsagePage.tsx';
import { PlansPage } from './client/pages/PlansPage.tsx';
import { SettingsPage } from './client/pages/SettingsPage.tsx';
import { HelpSupportPage } from './client/pages/HelpSupportPage.tsx';
import { ProfilePage } from './client/pages/ProfilePage.tsx';
import { AdminLoginPage } from './client/pages/AdminLoginPage.tsx';
import { AdminDashboardPage } from './client/pages/AdminDashboardPage.tsx';

const PENDING_INVITE_STORAGE_KEY = 'selvix_pending_invite_code';

function resolveInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin/login') return 'admin-login';
  if (path === '/admin') return 'admin';
  if (path === '/analytics') return 'analytics';
  if (path === '/help') return 'help';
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
    restoreVersion,
    renameProject,
    toggleStarProject,
    deleteProject,
    updateProjectSharing,
    updateProjectSubdomain,
    logAIUsage,
    clearAllLocalData,
  } = useProjects();

  const [route, setRoute] = useState<AppRoute>(resolveInitialRoute);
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
  } | null>(null);

  // Live catalog from Cloud SQL PostgreSQL (templates & pricing plans)
  const [templatesCatalog, setTemplatesCatalog] = useState<PlatformTemplateSummary[] | null>(null);
  const [plansCatalog, setPlansCatalog] = useState<PlanConfigDTO[]>([]);
  const [referralOffer, setReferralOffer] = useState<ReferralSettingsDTO>({
    enabled: true,
    referrerRewardCredits: 100,
    inviteeBonusCredits: 100,
    requireFirstAiUse: true,
  });

  // Strict in-memory admin authentication state (NEVER persisted to localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminSession, setAdminSession] = useState<AdminSessionInfo | null>(null);

  const refreshCatalog = useCallback(() => {
    fetchPublicCatalog()
      .then((catalog) => {
        setTemplatesCatalog(catalog.templates ?? []);
        setPlansCatalog(catalog.plans ?? []);
      })
      .catch(() => {});
    fetchReferralOfferInfo()
      .then((cfg) => setReferralOffer(cfg))
      .catch(() => {});
  }, []);

  useEffect(() => {
    checkServerHealth()
      .then((res) => setAiConfigured(res.aiConfigured))
      .catch(() => setAiConfigured(false));

    refreshCatalog();
  }, [refreshCatalog]);

  // Real live heartbeat telemetry
  useEffect(() => {
    return startLiveHeartbeat({
      projectId: 'platform',
      ownerUid: userProfile.id || 'platform',
      pagePath: typeof window !== 'undefined' ? window.location.pathname : '/',
    });
  }, [userProfile.id]);

  // Track real page views on route transitions
  useEffect(() => {
    if (route === 'admin' || route === 'admin-login') return;
    trackPageView({
      projectId: route === 'builder' && activeProject ? activeProject.id : 'platform',
      ownerUid: userProfile.id || 'platform',
      pagePath: route === 'dashboard' ? '/' : `/${route}`,
    });
  }, [route, activeProject?.id, userProfile.id]);

  // Sync current workspace user record to PostgreSQL & claim any pending /invite/:code
  useEffect(() => {
    if (!userProfile.id || !userProfile.email) return;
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
    userProfile.id,
    userProfile.email,
    userProfile.fullName,
    userProfile.workspaceName,
    userProfile.region,
  ]);

  // Keep user's PostgreSQL projects directory synced so Admin sees all projects & can toggle watermark per project
  useEffect(() => {
    if (!userProfile.id || projects.length === 0) return;
    const timer = window.setTimeout(() => {
      syncUserProjectsToServer({
        ownerUid: userProfile.id,
        ownerEmail: userProfile.email,
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          subdomainSlug: p.subdomainSlug,
          filesCount: Object.keys(p.files).length,
        })),
      }).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [userProfile.id, userProfile.email, projects]);

  // Sync authoritative plan tier from PostgreSQL on initial boot / route return
  useEffect(() => {
    if (!userProfile.id) return;
    fetchWatermarkEntitlements(userProfile.id)
      .then((ent) => {
        if (ent.planTier && ent.planTier !== userProfile.planTier) {
          setUserProfile((prev) => ({
            ...prev,
            planTier: ent.planTier as typeof prev.planTier,
          }));
        }
      })
      .catch(() => {});
  }, [userProfile.id]);

  // Keep browser URL synced with /admin and /admin/login and support back/forward
  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncUrlForRoute = useCallback((nextRoute: AppRoute) => {
    if (typeof window === 'undefined') return;
    const targetPath =
      nextRoute === 'admin-login' ? '/admin/login' : nextRoute === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  // Enforce backend session verification whenever entering /admin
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

  const handleNavigate = useCallback(
    (nextRoute: AppRoute, filter?: ProjectListFilter) => {
      if (filter) setProjectFilter(filter);
      if (nextRoute === 'admin' && (!adminToken || !adminSession)) {
        setRoute('admin-login');
        syncUrlForRoute('admin-login');
        return;
      }
      setRoute(nextRoute);
      syncUrlForRoute(nextRoute);
    },
    [adminToken, adminSession, syncUrlForRoute]
  );

  const handleStartFromPrompt = useCallback(
    (prompt: string, mode: 'build' | 'plan', attachments?: PromptAttachment[]) => {
      createBlankProject('Untitled App', prompt.slice(0, 120));
      setPendingPrompt({ prompt, mode, attachments });
      setRoute('builder');
      syncUrlForRoute('builder');
    },
    [createBlankProject, syncUrlForRoute]
  );

  const handleNewProject = useCallback(() => {
    createBlankProject(`Project ${projects.length + 1}`, 'Custom React & TypeScript workspace');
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

  // Full-screen dedicated Admin Authentication route (/admin/login)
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

  // Protected Admin Dashboard route (/admin)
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
      />
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-slate-100 dark:bg-[#05070D] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeRoute={route}
        projectFilter={projectFilter}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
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
        userProfile={userProfile}
        totalProjects={projects.length}
        totalTokensUsed={totalTokensUsed}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {route === 'dashboard' && (
          <div className="lg:hidden flex items-center justify-between px-4 h-12 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] shrink-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-xs font-bold tracking-wider">
              SELVIX AI BUILDER
            </span>
            <div className="w-8" />
          </div>
        )}

        {route === 'dashboard' && (
          <DashboardPage
            userId={userProfile.id}
            userName={userProfile.fullName}
            projects={projects}
            templatesCatalog={templatesCatalog}
            dashboardBackground={dashboardBackground}
            onOpenAppearance={() => setAppearanceOpen(true)}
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
              deleteProject(id);
              setRoute('projects');
            }}
            onUpdateSharing={updateProjectSharing}
            onUpdateSubdomain={updateProjectSubdomain}
            onUpdateFiles={updateProjectFiles}
            onSaveSingleFile={saveSingleFile}
            onDeleteSingleFile={deleteSingleFile}
            onAppendMessages={appendMessages}
            onSetMessageFeedback={updateMessageFeedback}
            onRestoreVersion={restoreVersion}
            onLogAIUsage={logAIUsage}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'projects' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            <ProjectsPage
              projects={projects}
              initialFilter={projectFilter}
              onOpenProject={handleOpenProject}
              onNewProject={handleNewProject}
              onRenameProject={renameProject}
              onToggleStar={toggleStarProject}
              onDeleteProject={deleteProject}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}

        {route === 'templates' && (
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
              onSaveProfile={setUserProfile}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />
          </div>
        )}
      </div>

      <SearchModal
        open={searchOpen}
        projects={projects}
        templatesCatalog={templatesCatalog}
        onSelectProject={handleOpenProject}
        onSelectTemplate={handleUseTemplate}
        onClose={() => setSearchOpen(false)}
      />

      <InviteBottomSheet
        open={inviteOpen}
        userId={userProfile.id}
        userEmail={userProfile.email}
        onClose={() => setInviteOpen(false)}
      />

      <AppearanceModal
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        themePreference={themePreference}
        resolvedTheme={theme}
        onSelectTheme={setTheme}
        dashboardBackground={dashboardBackground}
        onSelectDashboardBackground={setDashboardBackground}
      />
    </div>
  );
}
