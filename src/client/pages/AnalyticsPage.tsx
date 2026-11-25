import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Calendar,
  ChevronDown,
  Clock,
  Crown,
  Eye,
  FolderKanban,
  Globe,
  Info,
  Laptop,
  Menu,
  MousePointerClick,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AnalyticsDateRange,
  AnalyticsOverviewDTO,
  AppRoute,
  Project,
  UserProfile,
} from '../../shared/types/models.ts';
import { fetchWorkspaceAnalytics } from '../services/platformApi.ts';
import { trackPageView } from '../services/analyticsTracker.ts';

interface AnalyticsPageProps {
  userProfile: UserProfile;
  projects: Project[];
  onNavigate: (route: AppRoute) => void;
  onOpenMobileMenu: () => void;
  onOpenInvite: () => void;
}

const SAMPLE_PREVIEW_OVERVIEW: AnalyticsOverviewDTO = {
  dataMode: 'demo_preview',
  range: '30d',
  projectId: 'all',
  totalVisits: 24780,
  uniqueVisitors: 18432,
  pageViews: 67210,
  avgDurationSec: 168,
  bounceRatePct: 42.5,
  deltas: {
    visitsPct: 24,
    uniquePct: 20,
    pageViewsPct: 32,
    durationPct: 18,
    bouncePct: -6,
  },
  series: {
    daily: [
      { label: 'Oct 25', visits: 4200, unique: 3100 },
      { label: 'Oct 29', visits: 5400, unique: 4100 },
      { label: 'Nov 02', visits: 6800, unique: 5150 },
      { label: 'Nov 06', visits: 7450, unique: 5600 },
      { label: 'Nov 10', visits: 10900, unique: 8200 },
      { label: 'Nov 14', visits: 13200, unique: 9850 },
      { label: 'Nov 18', visits: 16850, unique: 12400 },
      { label: 'Nov 24', visits: 18120, unique: 13540 },
    ],
    weekly: [
      { label: 'Wk 1', visits: 4800, unique: 3600 },
      { label: 'Wk 2', visits: 7100, unique: 5300 },
      { label: 'Wk 3', visits: 12100, unique: 9100 },
      { label: 'Wk 4', visits: 17480, unique: 13100 },
    ],
    monthly: [
      { label: 'Sep', visits: 14200, unique: 10800 },
      { label: 'Oct', visits: 19400, unique: 14500 },
      { label: 'Nov', visits: 24780, unique: 18432 },
    ],
  },
  sources: [
    { name: 'Direct', visitors: 9960, percentage: 40.2, color: '#155EEF' },
    { name: 'Google / SEO', visitors: 7954, percentage: 32.1, color: '#10B981' },
    { name: 'Social Media', visitors: 4163, percentage: 16.8, color: '#FF9500' },
    { name: 'Referral', visitors: 1859, percentage: 7.5, color: '#7C3AED' },
    { name: 'Paid Ads', visitors: 844, percentage: 3.4, color: '#94A3B8' },
  ],
  topPages: [
    { url: '/', views: 21843, percentage: 32.5 },
    { url: '/ai-website-builder', views: 18886, percentage: 28.1 },
    { url: '/pricing', views: 12568, percentage: 18.7 },
    { url: '/dashboard', views: 8334, percentage: 12.4 },
    { url: '/about', views: 5579, percentage: 8.3 },
  ],
  devices: [
    { name: 'Desktop', count: 15388, percentage: 62.1, color: '#155EEF' },
    { name: 'Mobile', count: 8598, percentage: 34.7, color: '#10B981' },
    { name: 'Tablet', count: 794, percentage: 3.2, color: '#FF9500' },
  ],
  countries: [
    { code: 'TZ', name: 'Tanzania', flag: '🇹🇿', visitors: 12960, percentage: 52.3 },
    { code: 'KE', name: 'Kenya', flag: '🇰🇪', visitors: 4634, percentage: 18.7 },
    { code: 'US', name: 'United States', flag: '🇺🇸', visitors: 2998, percentage: 12.1 },
    { code: 'OTH', name: 'Others', flag: '🌍', visitors: 4188, percentage: 16.9 },
  ],
  liveVisitors: {
    onlineNow: 247,
    activitySeries: [
      { label: '8m', active: 185 },
      { label: '7m', active: 204 },
      { label: '6m', active: 198 },
      { label: '5m', active: 220 },
      { label: '4m', active: 215 },
      { label: '3m', active: 232 },
      { label: '2m', active: 241 },
      { label: '1m', active: 247 },
    ],
  },
  platformSummary: {
    totalRegisteredUsers: 12860,
    totalPublishedProjects: 8742,
    platformVisits: 642000,
    estimatedMrrUsd: 12450,
  },
};

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

const KPI_SPARKS = [
  [3, 5, 4, 7, 6, 9, 11],
  [4, 4, 6, 5, 8, 9, 10],
  [2, 5, 7, 6, 9, 10, 12],
  [5, 6, 5, 7, 8, 8, 10],
  [8, 7, 7, 6, 6, 5, 5],
];

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  userProfile,
  projects,
  onNavigate,
  onOpenMobileMenu,
  onOpenInvite,
}) => {
  const [range, setRange] = useState<AnalyticsDateRange>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [chartCadence, setChartCadence] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [searchQuery, setSearchQuery] = useState('');
  const [lang, setLang] = useState<'EN' | 'SW'>('EN');
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [liveData, setLiveData] = useState<AnalyticsOverviewDTO | null>(null);
  const [previewSampleMode, setPreviewSampleMode] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const firstName = userProfile.fullName.split(' ')[0] || 'Selvix';

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await fetchWorkspaceAnalytics({
        ownerUid: userProfile.id,
        projectId: selectedProjectId,
        range,
        from: range === 'custom' ? customFrom : undefined,
        to: range === 'custom' ? customTo : undefined,
      });
      setLiveData(overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live analytics.');
    } finally {
      setLoading(false);
    }
  }, [userProfile.id, selectedProjectId, range, customFrom, customTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const effectiveData: AnalyticsOverviewDTO = useMemo(() => {
    if (previewSampleMode) return SAMPLE_PREVIEW_OVERVIEW;
    if (liveData) return liveData;
    return {
      ...SAMPLE_PREVIEW_OVERVIEW,
      dataMode: 'demo_preview',
      totalVisits: 0,
      uniqueVisitors: 0,
      pageViews: 0,
      avgDurationSec: 0,
      bounceRatePct: 0,
      series: { daily: [], weekly: [], monthly: [] },
      topPages: [],
      countries: [],
    };
  }, [liveData, previewSampleMode]);

  const isLive = effectiveData.dataMode === 'live' && !previewSampleMode;

  const filteredTopPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return effectiveData.topPages;
    return effectiveData.topPages.filter((p) => p.url.toLowerCase().includes(q));
  }, [effectiveData.topPages, searchQuery]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.subdomainSlug || '').toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const chartSeries = effectiveData.series[chartCadence];
  const totalSourceVisitors = effectiveData.sources.reduce((s, x) => s + x.visitors, 0);
  const desktopPct = effectiveData.devices.find((d) => d.name === 'Desktop')?.percentage ?? 0;

  const copy = useMemo(
    () =>
      lang === 'SW'
        ? {
            welcome: `Karibu tena, ${firstName}!`,
            subtitle: 'Hivi ndivyo mfumo na miradi yako inavyofanya kazi leo.',
            totalVisits: 'Jumla ya Matembezi',
            uniqueVisitors: 'Wageni Wapya',
            pageViews: 'Mitazamo ya Kurasa',
            avgDuration: 'Muda wa Wastani',
            bounceRate: 'Kiwango cha Kuondoka',
            trafficOverview: 'Mwenendo wa Matembezi',
            trafficSources: 'Vyanzo vya Trafiki',
            topPages: 'Kurasa Bora',
            devices: 'Vifaa',
            countries: 'Nchi',
            liveVisitors: 'Wageni Waliopo Sasa',
          }
        : {
            welcome: `Welcome back, ${firstName}!`,
            subtitle: "Here's how your platform is performing today.",
            totalVisits: 'Total Visits',
            uniqueVisitors: 'Unique Visitors',
            pageViews: 'Page Views',
            avgDuration: 'Avg. Duration',
            bounceRate: 'Bounce Rate',
            trafficOverview: 'Traffic Overview',
            trafficSources: 'Traffic Sources',
            topPages: 'Top Pages',
            devices: 'Devices',
            countries: 'Countries',
            liveVisitors: 'Live Visitors',
          },
    [lang, firstName]
  );

  const kpiCards = [
    {
      label: copy.totalVisits,
      value: effectiveData.totalVisits.toLocaleString(),
      delta: effectiveData.deltas.visitsPct,
      icon: Users,
      iconBg: 'bg-[#155EEF]/10 text-[#155EEF]',
      barColor: '#155EEF',
      spark: KPI_SPARKS[0],
    },
    {
      label: copy.uniqueVisitors,
      value: effectiveData.uniqueVisitors.toLocaleString(),
      delta: effectiveData.deltas.uniquePct,
      icon: UserCheck,
      iconBg: 'bg-emerald-500/10 text-emerald-600',
      barColor: '#10B981',
      spark: KPI_SPARKS[1],
    },
    {
      label: copy.pageViews,
      value: effectiveData.pageViews.toLocaleString(),
      delta: effectiveData.deltas.pageViewsPct,
      icon: Eye,
      iconBg: 'bg-violet-500/10 text-violet-600',
      barColor: '#7C3AED',
      spark: KPI_SPARKS[2],
    },
    {
      label: copy.avgDuration,
      value: formatDuration(effectiveData.avgDurationSec),
      delta: effectiveData.deltas.durationPct,
      icon: Clock,
      iconBg: 'bg-orange-500/10 text-[#FF9500]',
      barColor: '#FF9500',
      spark: KPI_SPARKS[3],
    },
    {
      label: copy.bounceRate,
      value: `${effectiveData.bounceRatePct}%`,
      delta: effectiveData.deltas.bouncePct,
      icon: MousePointerClick,
      iconBg: 'bg-teal-500/10 text-teal-600',
      barColor: '#14B8A6',
      spark: KPI_SPARKS[4],
      invertDeltaGood: true,
    },
  ];

  const handleRecordSampleRealVisit = async () => {
    await trackPageView({
      projectId: selectedProjectId === 'all' ? 'platform' : selectedProjectId,
      ownerUid: userProfile.id,
      pagePath:
        selectedProjectId === 'all'
          ? '/analytics'
          : `/app/${
              projects.find((p) => p.id === selectedProjectId)?.subdomainSlug || selectedProjectId
            }`,
      source: 'Direct',
      durationSec: 112,
    });
    setPreviewSampleMode(false);
    await loadAnalytics();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F8FF] dark:bg-[#050812] text-slate-900 dark:text-slate-100">
      {/* Top SaaS Analytics Navigation */}
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#070B14] backdrop-blur flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects, pages, and .selvix.app domains..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#155EEF]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Date Range Quick Selector */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] px-2 py-1 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as AnalyticsDateRange)}
              aria-label="Analytics date range"
              className="bg-transparent font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Language Selector */}
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'EN' ? 'SW' : 'EN'))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#155EEF]"
            title="Switch language"
          >
            <Globe className="w-3.5 h-3.5 text-[#155EEF]" />
            <span>{lang}</span>
          </button>

          {/* Notifications Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              className="p-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:border-[#155EEF] relative"
              aria-label="Analytics notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-[#FF9500] absolute top-1.5 right-1.5" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] shadow-xl p-3 z-30 space-y-2 text-xs">
                <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Platform Alerts</span>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-[11px] text-[#155EEF]"
                  >
                    Close
                  </button>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B14] text-slate-600 dark:text-slate-300">
                  Privacy mode active: all visitor hashes rotate daily with SHA-256.
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B14] text-slate-600 dark:text-slate-300">
                  Invite friends &amp; earn 100 credits once they build with AI.
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={loadAnalytics}
            className="p-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:border-[#155EEF]"
            title="Refresh metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Profile chip */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="hidden sm:flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-[#155EEF]"
          >
            <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#155EEF] to-[#06142E] text-white text-[10px] font-bold flex items-center justify-center">
              {firstName.charAt(0).toUpperCase()}
            </span>
            <span className="text-xs font-semibold truncate max-w-[90px]">{firstName}</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Analytics Workspace */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* LEFT / MAIN COLUMN (9 cols on xl) */}
          <div className="xl:col-span-9 space-y-5 min-w-0">
            {/* Welcome Banner Card */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-white via-[#F4F8FF] to-[#E6F0FF] dark:from-[#0B1221] dark:via-[#0E182D] dark:to-[#0A1429] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
              <div className="space-y-3 min-w-0">
                <div>
                  <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
                    {copy.welcome}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {copy.subtitle}
                  </p>
                </div>

                {/* Filters & Data Mode Transparency Strip */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="appearance-none pl-3 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-100 focus:outline-none focus:border-[#155EEF]"
                    >
                      <option value="all">All Workspace Traffic</option>
                      {filteredProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                  </div>

                  {/* Mobile date selector */}
                  <div className="flex md:hidden items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] px-2.5 py-1.5 text-xs">
                    <select
                      value={range}
                      onChange={(e) => setRange(e.target.value as AnalyticsDateRange)}
                      className="bg-transparent font-semibold focus:outline-none"
                    >
                      <option value="7d">7 Days</option>
                      <option value="30d">30 Days</option>
                      <option value="90d">90 Days</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>

                  {/* Strict Data Honesty Pill: Live vs Sample Preview */}
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      isLive
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isLive
                        ? 'Live Tracked Database Events'
                        : previewSampleMode
                        ? 'Interactive Demo Preview Data'
                        : 'Live Tracking Active (0 External Hits Yet)'}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => setPreviewSampleMode((v) => !v)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-[11px] font-semibold text-[#155EEF] dark:text-[#60A5FA] hover:border-[#155EEF]"
                  >
                    {previewSampleMode ? 'Show Real DB Data' : 'Preview Sample Dashboard'}
                  </button>
                </div>

                {range === 'custom' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <input
                      type="date"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="date"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                    />
                  </div>
                )}
              </div>

              {/* Clean Crisp SVG Analytics Illustration (Zero Broken Images) */}
              <div className="hidden md:flex items-center justify-end shrink-0">
                <svg
                  width="178"
                  height="104"
                  viewBox="0 0 178 104"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <rect
                    x="10"
                    y="12"
                    width="118"
                    height="76"
                    rx="10"
                    fill="#06142E"
                    stroke="#155EEF"
                    strokeOpacity="0.45"
                  />
                  <rect x="20" y="22" width="98" height="54" rx="6" fill="#FFFFFF" />
                  <rect x="30" y="54" width="12" height="16" rx="3" fill="#93C5FD" />
                  <rect x="48" y="46" width="12" height="24" rx="3" fill="#60A5FA" />
                  <rect x="66" y="38" width="12" height="32" rx="3" fill="#155EEF" />
                  <rect x="84" y="30" width="12" height="40" rx="3" fill="#FF9500" />
                  <path
                    d="M32 45L54 37L72 31L94 24"
                    stroke="#155EEF"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="144" cy="50" r="24" fill="#155EEF" fillOpacity="0.14" stroke="#155EEF" />
                  <ellipse cx="144" cy="50" rx="11" ry="24" stroke="#155EEF" strokeOpacity="0.7" />
                  <path d="M120 50H168" stroke="#FF9500" strokeWidth="1.8" />
                </svg>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={loadAnalytics}
                  className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold"
                >
                  Retry
                </button>
              </div>
            )}

            {/* 5 Overview KPI Cards */}
            {loading && !liveData && !previewSampleMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {kpiCards.map((card) => {
                  const Icon = card.icon;
                  const isPositive = card.invertDeltaGood ? card.delta <= 0 : card.delta >= 0;
                  const sparkData = card.spark.map((v, i) => ({ idx: i, v }));

                  return (
                    <div
                      key={card.label}
                      className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 flex flex-col justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                          {card.label}
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div>
                          <div className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                            {card.value}
                          </div>
                          <div
                            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold mt-0.5 tabular-nums ${
                              isPositive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {card.delta >= 0 ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : (
                              <ArrowDownRight className="w-3 h-3" />
                            )}
                            <span>{Math.abs(card.delta)}%</span>
                            <span className="text-slate-400 font-normal ml-1">vs prev</span>
                          </div>
                        </div>

                        <div className="w-14 h-9 shrink-0">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={sparkData}>
                              <Bar dataKey="v" fill={card.barColor} radius={[2, 2, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty Live State Callout (if live DB has 0 events and sample preview is off) */}
            {!loading && !isLive && !previewSampleMode && (
              <div className="rounded-2xl border border-dashed border-[#155EEF]/40 bg-white dark:bg-[#0D1322] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    No External Page Views Recorded Yet
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                    Real analytics automatically populate whenever users visit SELVIX or any of your published <span className="font-mono">/app/:slug</span> sites. Record a real event now or toggle Sample Preview above.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRecordSampleRealVisit}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#155EEF] hover:bg-blue-600 text-white text-xs font-semibold"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Log Real Visit Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSampleMode(true)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-[#155EEF]"
                  >
                    View Sample Layout
                  </button>
                </div>
              </div>
            )}

            {/* Traffic Overview (AreaChart) + Traffic Sources (Donut) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#155EEF]" />
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {copy.trafficOverview}
                    </h2>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#070B14] border border-slate-200 dark:border-white/10 text-[11px] font-semibold">
                    {(['daily', 'weekly', 'monthly'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setChartCadence(tab)}
                        className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                          chartCadence === tab
                            ? 'bg-[#155EEF] text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="selvixVisitsFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#155EEF" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#155EEF" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#06142E',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="visits"
                        name="Visits"
                        stroke="#155EEF"
                        strokeWidth={2.5}
                        fill="url(#selvixVisitsFill)"
                        activeDot={{ r: 5, fill: '#FF9500', stroke: '#fff', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Traffic Sources Donut */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#155EEF]" />
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {copy.trafficSources}
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {totalSourceVisitors.toLocaleString()} total
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
                  <div className="h-48 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={effectiveData.sources}
                          dataKey="visitors"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={76}
                          paddingAngle={2}
                        >
                          {effectiveData.sources.map((s) => (
                            <Cell key={s.name} fill={s.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                        {totalSourceVisitors >= 1000
                          ? `${(totalSourceVisitors / 1000).toFixed(1)}K`
                          : totalSourceVisitors}
                      </span>
                      <span className="text-[10px] text-slate-400">Visitors</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {effectiveData.sources.map((s) => (
                      <div key={s.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="text-slate-700 dark:text-slate-200 truncate">
                            {s.name}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                          {s.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 3 Sections: Top Pages, Devices, Countries */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Top Pages */}
              <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FolderKanban className="w-4 h-4 text-[#FF9500]" />
                    <h3 className="font-display text-sm font-bold">{copy.topPages}</h3>
                  </div>
                  <span className="text-[11px] font-semibold text-[#155EEF]">Views %</span>
                </div>

                <div className="space-y-3">
                  {filteredTopPages.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No matching page paths recorded.
                    </div>
                  ) : (
                    filteredTopPages.map((pg, idx) => (
                      <div key={pg.url} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                            {idx + 1}. {pg.url}
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                            {pg.percentage}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#155EEF]"
                            style={{ width: `${Math.min(100, pg.percentage)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Devices */}
              <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#155EEF]" />
                    <h3 className="font-display text-sm font-bold">{copy.devices}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400">Share</span>
                </div>

                <div className="grid grid-cols-2 items-center gap-2">
                  <div className="h-36 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={effectiveData.devices}
                          dataKey="count"
                          nameKey="name"
                          innerRadius={38}
                          outerRadius={56}
                          paddingAngle={2}
                        >
                          {effectiveData.devices.map((d) => (
                            <Cell key={d.name} fill={d.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <span className="pointer-events-none absolute text-xs font-bold tabular-nums">
                      {desktopPct}%
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {effectiveData.devices.map((d) => (
                      <div key={d.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: d.color }}
                          />
                          <span className="text-slate-700 dark:text-slate-200">{d.name}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{d.percentage}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Countries */}
              <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#155EEF]" />
                    <h3 className="font-display text-sm font-bold">{copy.countries}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400">Traffic %</span>
                </div>

                <div className="space-y-3">
                  {effectiveData.countries.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No regional traffic data yet.
                    </div>
                  ) : (
                    effectiveData.countries.map((c) => (
                      <div key={c.code} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="flex items-center gap-2 truncate">
                            <span>{c.flag}</span>
                            <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                              {c.name}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums shrink-0">
                            {c.percentage}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#155EEF]"
                            style={{ width: `${Math.min(100, c.percentage)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR WIDGETS (3 cols on xl) */}
          <aside className="xl:col-span-3 space-y-5">
            {/* Deep Navy Admin Analytics Summary Card */}
            <div className="rounded-2xl bg-[#06142E] text-white p-5 space-y-4 border border-white/10 shadow-md">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#FF9500]/15 text-[#FF9500] flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-bold tracking-wide">SELVIX AI</div>
                  <div className="text-[11px] text-slate-300">Admin Analytics</div>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Total Users</span>
                  <span className="font-bold text-sm tabular-nums">
                    {effectiveData.platformSummary.totalRegisteredUsers.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Published Projects</span>
                  <span className="font-bold text-sm tabular-nums">
                    {effectiveData.platformSummary.totalPublishedProjects.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Platform Visits</span>
                  <span className="font-bold text-sm tabular-nums">
                    {effectiveData.platformSummary.platformVisits.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Monthly Revenue</span>
                  <span className="font-bold text-sm tabular-nums text-emerald-400">
                    ${effectiveData.platformSummary.estimatedMrrUsd.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-[#155EEF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>View Admin Report</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Live Visitors Card */}
            <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="font-display text-sm font-bold">{copy.liveVisitors}</h3>
                </div>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Online Now
                </span>
              </div>

              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {effectiveData.liveVisitors.onlineNow}
              </div>

              <div className="h-16 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={effectiveData.liveVisitors.activitySeries}>
                    <Area
                      type="monotone"
                      dataKey="active"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="#10B981"
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <button
                type="button"
                onClick={onOpenInvite}
                className="w-full py-2 rounded-xl border border-[#155EEF]/30 bg-[#155EEF]/5 hover:bg-[#155EEF]/10 text-[#155EEF] dark:text-[#60A5FA] text-xs font-semibold transition-colors"
              >
                Invite Friends · +100 Credits
              </button>
            </div>

            {/* Security Status Card */}
            <div className="rounded-2xl bg-[#06142E] text-white p-5 space-y-3 border border-white/10 shadow-md text-center">
              <div className="w-10 h-10 rounded-xl bg-[#155EEF]/25 border border-[#155EEF]/40 flex items-center justify-center mx-auto text-[#60A5FA]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold">Your Data is Safe</div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Enterprise-grade security for your analytics. Visitor IPs are never stored; project metrics stay isolated via PostgreSQL RLS.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('help')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF9500] hover:underline"
              >
                <span>Learn More</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
