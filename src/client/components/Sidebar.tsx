import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronDown,
  Clock,
  Code2,
  CreditCard,
  Gift,
  HelpCircle,
  Home,
  LayoutGrid,
  LayoutTemplate,
  LogOut,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Rocket,
  Search,
  Settings,
  Star,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type { AppRoute, UserProfile } from '../../shared/types/models.ts';
import type { ThemeMode } from '../hooks/useTheme.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export type ProjectListFilter = 'all' | 'recent' | 'starred';

interface SidebarProps {
  activeRoute: AppRoute;
  projectFilter: ProjectListFilter;
  onNavigate: (route: AppRoute, filter?: ProjectListFilter) => void;
  onOpenSearch: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  onOpenInvite: () => void;
  referralOfferCredits?: number;
  referralOfferEnabled?: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenAppearance?: () => void;
  onLogout?: () => void;
  userProfile: UserProfile;
  totalProjects: number;
  totalTokensUsed: number;
  templatesAvailable?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  projectFilter,
  onNavigate,
  onOpenSearch,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  onOpenInvite,
  referralOfferCredits = 100,
  referralOfferEnabled = true,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
  onOpenAppearance,
  onLogout,
  userProfile,
  totalProjects,
  totalTokensUsed,
  templatesAvailable = false,
}) => {
  const firstName = userProfile.fullName.split(' ')[0] || 'Selvix';

  const handleNav = (route: AppRoute, filter?: ProjectListFilter) => {
    onNavigate(route, filter);
    onCloseMobile();
  };

  const navLinkClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-[#0B57D0] text-white shadow-sm'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
    } ${collapsed ? 'justify-center px-0' : ''}`;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#05070D] text-slate-700 dark:text-slate-300 select-none">
      {/* Top Logo & Sidebar Collapse Row */}
      <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2.5 shrink-0">
        <button
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2 min-w-0 focus:outline-none"
          title="Selvix AI Builder Home"
        >
          <BrandLogo size={28} className="shrink-0" />
          {!collapsed && (
            <div className="flex flex-col leading-none min-w-0">
              <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                SELVIX
              </span>
              <span className="text-[9px] font-semibold tracking-[0.16em] text-[#0B57D0] dark:text-[#60A5FA] whitespace-nowrap">
                AI BUILDER
              </span>
            </div>
          )}
        </button>

        <button
          onClick={onToggleCollapse}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Selector Pill */}
      {!collapsed && (
        <div className="px-3 pb-3 shrink-0">
          <button
            onClick={() => handleNav('profile')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111623] hover:border-slate-300 dark:hover:border-white/20 transition-colors text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-md bg-gradient-to-br from-orange-500 to-amber-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {firstName.charAt(0).toUpperCase()}
              </span>
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {userProfile.workspaceName}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        </div>
      )}

      {/* Main Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 space-y-5">
        {/* Primary Group: Home & Search */}
        <div className="space-y-1">
          <button
            onClick={() => handleNav('dashboard')}
            title={collapsed ? 'Home' : undefined}
            className={navLinkClass(activeRoute === 'dashboard')}
          >
            <span className="flex items-center gap-2.5">
              <Home className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Home</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('analytics')}
            title={collapsed ? 'Analytics' : undefined}
            className={navLinkClass(activeRoute === 'analytics')}
          >
            <span className="flex items-center gap-2.5">
              <Activity className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Analytics</span>}
            </span>
          </button>

          <button
            onClick={() => {
              onOpenSearch();
              onCloseMobile();
            }}
            title={collapsed ? 'Search (Cmd+K)' : undefined}
            className={navLinkClass(false)}
          >
            <span className="flex items-center gap-2.5">
              <Search className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Search</span>}
            </span>
            {!collapsed && (
              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">⌘K</span>
            )}
          </button>
          {onOpenNotifications && (
            <button
              onClick={() => {
                onOpenNotifications();
                onCloseMobile();
              }}
              title={collapsed ? `Notifications (${unreadNotificationsCount})` : undefined}
              className={navLinkClass(false)}
            >
              <span className="flex items-center gap-2.5">
                <span className="relative inline-flex">
                  <Bell className="w-4 h-4 shrink-0" />
                  {collapsed && unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                    </span>
                  )}
                </span>
                {!collapsed && <span>Notifications</span>}
              </span>
              {!collapsed && unreadNotificationsCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Projects Group */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Projects
            </div>
          )}

          <button
            onClick={() => handleNav('projects', 'recent')}
            title={collapsed ? 'Recent' : undefined}
            className={navLinkClass(activeRoute === 'projects' && projectFilter === 'recent')}
          >
            <span className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Recent</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('projects', 'all')}
            title={collapsed ? 'All projects' : undefined}
            className={navLinkClass(activeRoute === 'projects' && projectFilter === 'all')}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="w-4 h-4 shrink-0" />
              {!collapsed && <span>All projects</span>}
            </span>
            {!collapsed && (
              <span className="text-[11px] tabular-nums opacity-75">{totalProjects}</span>
            )}
          </button>

          <button
            onClick={() => handleNav('projects', 'starred')}
            title={collapsed ? 'Starred' : undefined}
            className={navLinkClass(activeRoute === 'projects' && projectFilter === 'starred')}
          >
            <span className="flex items-center gap-2.5">
              <Star className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Starred</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('builder')}
            title={collapsed ? 'AI Builder' : undefined}
            className={navLinkClass(activeRoute === 'builder')}
          >
            <span className="flex items-center gap-2.5">
              <Code2 className="w-4 h-4 shrink-0" />
              {!collapsed && <span>AI Builder</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('deployments')}
            title={collapsed ? 'Deployments' : undefined}
            className={navLinkClass(activeRoute === 'deployments')}
          >
            <span className="flex items-center gap-2.5">
              <Rocket className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Deployments</span>}
            </span>
          </button>
        </div>

        {/* Resources Group */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Resources
            </div>
          )}

          {templatesAvailable && (
            <button
              onClick={() => handleNav('templates')}
              title={collapsed ? 'Templates' : undefined}
              className={navLinkClass(activeRoute === 'templates')}
            >
              <span className="flex items-center gap-2.5">
                <LayoutTemplate className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Templates</span>}
              </span>
            </button>
          )}

          <button
            onClick={() => handleNav('integrations')}
            title={collapsed ? 'Integrations' : undefined}
            className={navLinkClass(activeRoute === 'integrations')}
          >
            <span className="flex items-center gap-2.5">
              <Plug className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Integrations</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('usage')}
            title={collapsed ? 'Usage & Credits' : undefined}
            className={navLinkClass(activeRoute === 'usage')}
          >
            <span className="flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Usage &amp; Credits</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('plans')}
            title={collapsed ? 'Plans & Pricing' : undefined}
            className={navLinkClass(activeRoute === 'plans')}
          >
            <span className="flex items-center gap-2.5">
              <CreditCard className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Plans &amp; Pricing</span>}
            </span>
          </button>

          <button
            onClick={() => handleNav('settings')}
            title={collapsed ? 'Settings' : undefined}
            className={navLinkClass(activeRoute === 'settings')}
          >
            <span className="flex items-center gap-2.5">
              <Settings className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Settings</span>}
            </span>
          </button>

          {onOpenAppearance && (
            <button
              type="button"
              onClick={() => {
                onOpenAppearance();
                onCloseMobile();
              }}
              title={collapsed ? 'Appearance' : undefined}
              className={navLinkClass(false)}
            >
              <span className="flex items-center gap-2.5">
                <Palette className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Appearance</span>}
              </span>
            </button>
          )}

          <button
            onClick={() => handleNav('help')}
            title={collapsed ? 'Help & Support' : undefined}
            className={navLinkClass(activeRoute === 'help')}
          >
            <span className="flex items-center gap-2.5">
              <HelpCircle className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Help &amp; Support</span>}
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Cards & Profile (Matching Reference Layout) */}
      <div className="p-3 space-y-2 shrink-0">
        <PWAInstallButton variant="sidebar" collapsed={collapsed} />
        {!collapsed && (
          <>
            <button
              onClick={() => {
                onOpenInvite();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] hover:border-[#155EEF]/50 transition-colors text-left"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  Share Invite
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {referralOfferEnabled
                    ? `Earn ${referralOfferCredits} free credits`
                    : 'Invite friends to Selvix'}
                </div>
              </div>
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#155EEF] to-[#0B1F4A] text-white flex items-center justify-center shrink-0">
                <Gift className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              onClick={() => handleNav('plans')}
              className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] hover:border-orange-500/40 transition-colors text-left"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  Upgrade to Pro
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {userProfile.planTier} · {totalTokensUsed.toLocaleString()} tokens
                </div>
              </div>
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0">
                <Zap className="w-3.5 h-3.5" />
              </span>
            </button>
          </>
        )}

        <div
          className={`flex items-center pt-1 ${
            collapsed ? 'flex-col gap-2' : 'justify-between gap-2'
          }`}
        >
          <button
            onClick={() => handleNav('profile')}
            className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition-opacity"
            title={userProfile.fullName}
          >
            <UserAvatar
              name={userProfile.fullName}
              avatarUrl={userProfile.avatarUrl}
              sizeClass="w-8 h-8"
              textClass="text-xs"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {userProfile.fullName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {userProfile.region}
                </div>
              </div>
            )}
          </button>

          <div className={`flex items-center gap-1.5 shrink-0 ${collapsed ? 'flex-col' : ''}`}>
            <LanguageSelector variant="icon" />
            {onOpenAppearance && (
              <button
                type="button"
                onClick={() => {
                  onOpenAppearance();
                  onCloseMobile();
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
                title="Appearance & theme"
                aria-label="Open Appearance settings"
              >
                <Palette className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-orange-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {onLogout && (
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onLogout();
            }}
            title={collapsed ? 'Log out' : undefined}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-0' : 'justify-center gap-2 px-3'
            } py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 dark:hover:bg-red-950/30 dark:hover:text-red-300 dark:hover:border-red-900/50 transition-colors cursor-pointer`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Log out</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {sidebarContent}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-[256px] max-w-[85vw] h-full z-10 shadow-2xl"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
