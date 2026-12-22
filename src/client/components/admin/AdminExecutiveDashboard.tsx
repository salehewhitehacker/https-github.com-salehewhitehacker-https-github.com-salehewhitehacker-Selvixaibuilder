import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  CreditCard,
  Globe,
  Loader2,
  RefreshCw,
  Rocket,
  Server,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  acknowledgeEnterpriseAlert,
  type ExecutiveDashboardDTO,
  type ExecutiveTimeframe,
  fetchExecutiveDashboard,
} from '../../services/enterpriseAdminApi.ts';

interface AdminExecutiveDashboardProps {
  token: string;
  onNavigateTab: (tab: string) => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export const AdminExecutiveDashboard: React.FC<AdminExecutiveDashboardProps> = ({
  token,
  onNavigateTab,
  onNotify,
}) => {
  const [timeframe, setTimeframe] = useState<ExecutiveTimeframe>('monthly');
  const [data, setData] = useState<ExecutiveDashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (tf: ExecutiveTimeframe) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchExecutiveDashboard(token, tf);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load executive metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(timeframe);
  }, [token, timeframe]);

  const handleAck = async (alertId: string) => {
    try {
      await acknowledgeEnterpriseAlert(token, alertId);
      onNotify('ok', 'Alert acknowledged.');
      void load(timeframe);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to acknowledge alert.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading Executive Intelligence...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-5 text-xs text-red-300 flex items-center justify-between gap-4">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void load(timeframe)}
          className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 font-semibold hover:bg-red-500/30"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;
  const { kpis, serverHealth, series, alerts, recentActivities } = data;
  const currencySummary = Object.entries(kpis.revenueByCurrency)
    .map(([cur, amt]) => `${cur} ${amt.toLocaleString()}`)
    .join(' · ');

  return (
    <div className="max-w-7xl space-y-6">
      {/* Executive Header */}
      <div className="rounded-2xl border border-[#1D4ED8]/30 bg-gradient-to-br from-[#0B132B] via-[#0F1D40] to-[#0B132B] p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#22D3EE]">
              SELVIX TECHNOLOGY · Enterprise Command Center
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Executive Operations Dashboard
            </h1>
            <p className="text-xs text-slate-300">
              Live PostgreSQL telemetry · Role: <span className="text-[#F59E0B] font-semibold">{data.enterpriseRole.replace(/_/g, ' ')}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['daily', 'weekly', 'monthly', 'yearly'] as ExecutiveTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  timeframe === tf
                    ? 'bg-[#1D4ED8] text-white border border-[#22D3EE]/50'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                }`}
              >
                {tf}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void load(timeframe)}
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10"
              aria-label="Refresh executive dashboard"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {kpis.totalUsers.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
            {kpis.activeToday} today · {kpis.weeklyActive} WAU · {kpis.monthlyActive} MAU
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Signups ({timeframe})</span>
            <Activity className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {kpis.newRegistrations.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Google: {kpis.googleRegistrations} · Email: {kpis.emailRegistrations}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Projects &amp; Sites</span>
            <Rocket className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {kpis.totalProjects.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.publishedProjects} published · {kpis.totalWebsites} web / {kpis.totalApplications} app
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#F59E0B]/30 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>MRR &amp; Payments</span>
            <CreditCard className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#F59E0B]">
            ${kpis.mrrUsd.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={currencySummary || 'No completed transactions'}>
            {kpis.activeSubscriptions} paid subs · {currencySummary || '0 settled txs'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>AI API Requests</span>
            <Bot className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {kpis.aiTotalCalls.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.aiTotalTokens.toLocaleString()} tokens · {kpis.aiFailedCalls} failed
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Est. AI Operating Cost</span>
            <CreditCard className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            ${kpis.aiEstimatedCostUsd.toFixed(4)}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400">
            Estimate from recorded tokens
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Server Health</span>
            <Server className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold capitalize text-emerald-600 dark:text-emerald-400">
            {serverHealth.status}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            RAM {serverHealth.memoryUsedPct}% · Load {serverHealth.loadAvg1m} ({serverHealth.cpuCount}c)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>System Uptime</span>
            <Globe className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatUptime(serverHealth.uptimeSec)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            DB: {serverHealth.databaseConnected ? 'Connected' : 'Unavailable'}
          </div>
        </div>
      </div>

      {/* Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Registrations &amp; Project Creation
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">{timeframe}</span>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{ background: '#0B132B', border: '1px solid rgba(29,78,216,0.4)', borderRadius: 8, fontSize: 12, color: '#fff' }}
                />
                <Area type="monotone" dataKey="newUsers" name="New Users" stroke="#1D4ED8" fill="rgba(29,78,216,0.28)" strokeWidth={2} />
                <Area type="monotone" dataKey="newProjects" name="New Projects" stroke="#F59E0B" fill="rgba(245,158,11,0.2)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              AI API Consumption
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Recorded calls</span>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{ background: '#0B132B', border: '1px solid rgba(34,211,238,0.4)', borderRadius: 8, fontSize: 12, color: '#fff' }}
                />
                <Bar dataKey="aiCalls" name="AI Calls" fill="#22D3EE" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'User Intelligence', tab: 'user-intel', color: 'border-[#1D4ED8]/40 text-[#1D4ED8] dark:text-[#60A5FA]' },
          { label: 'AI Ops & Costs', tab: 'ai-ops', color: 'border-cyan-500/40 text-cyan-700 dark:text-[#22D3EE]' },
          { label: 'Security Center', tab: 'security-ops', color: 'border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B]' },
          { label: 'AI Admin Assistant', tab: 'ai-assistant', color: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400' },
        ].map((action) => (
          <button
            key={action.tab}
            type="button"
            onClick={() => onNavigateTab(action.tab)}
            className={`rounded-xl border bg-white dark:bg-[#0B132B] px-4 py-3 flex items-center justify-between text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#132044] transition-colors ${action.color}`}
          >
            <span>{action.label}</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        ))}
      </div>

      {/* Alerts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
              <span>Important System Alerts</span>
            </h2>
            <span className="text-[11px] text-slate-500">{alerts.length} active</span>
          </div>
          {alerts.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>All monitored systems nominal. No active alerts.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-lg border p-3 flex items-start justify-between gap-3 ${
                    al.severity === 'critical'
                      ? 'border-red-500/40 bg-red-500/10'
                      : al.severity === 'warning'
                      ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10'
                      : 'border-[#1D4ED8]/30 bg-[#1D4ED8]/5'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
                      <span className="truncate">{al.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{al.description}</p>
                  </div>
                  {!al.acknowledged && (
                    <button
                      type="button"
                      onClick={() => void handleAck(al.id)}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-300 dark:border-white/20 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
                    >
                      Ack
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Admin Activities</h2>
          {recentActivities.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No audit entries recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-72 overflow-y-auto">
              {recentActivities.map((act) => (
                <div key={act.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{act.action}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {act.actorEmail} · {act.targetType}:{act.targetId}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
