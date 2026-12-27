import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Loader2, RefreshCw, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import {
  assignEnterpriseRoleApi,
  fetchSecurityCenterData,
  resolveSecurityEventApi,
} from '../../services/enterpriseAdminApi.ts';

interface AdminSecurityCenterPanelProps {
  token: string;
  isSuperAdmin: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  onOpenAuditLogs?: () => void;
}

function formatSafeTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
}

export const AdminSecurityCenterPanel: React.FC<AdminSecurityCenterPanelProps> = ({
  token,
  isSuperAdmin,
  onNotify,
  onOpenAuditLogs,
}) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchSecurityCenterData>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchSecurityCenterData(token));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load security center.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleResolve = async (id: number) => {
    try {
      await resolveSecurityEventApi(token, id);
      onNotify('ok', 'Security event marked resolved.');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to resolve event.');
    }
  };

  const handleRoleAssign = async (uid: string, enterpriseRole: string) => {
    try {
      await assignEnterpriseRoleApi(token, uid, enterpriseRole);
      onNotify('ok', 'Enterprise RBAC role updated.');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading Security Operations Center...</span>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 p-5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  const events = Array.isArray(data.events) ? data.events : [];
  const auditTimeline = Array.isArray(data.auditTimeline) ? data.auditTimeline : [];
  const adminTeam = Array.isArray(data.adminTeam) ? data.adminTeam : [];
  const rbacMatrix = data.rbacMatrix && typeof data.rbacMatrix === 'object' ? data.rbacMatrix : {};

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Security Operations &amp; RBAC Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Risk-based login monitoring, active sessions, audit accountability, and 5-tier RBAC permissions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenAuditLogs && (
            <button
              type="button"
              onClick={onOpenAuditLogs}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span>Security &amp; Audit Logs</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-2.5 py-1 rounded-md bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Security KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Events Logged', val: data.summary?.totalEvents ?? 0, color: 'text-white' },
          { label: 'Failed Logins', val: data.summary?.failedLogins ?? 0, color: 'text-amber-400' },
          { label: 'High Risk', val: data.summary?.highRiskEvents ?? 0, color: 'text-red-400' },
          { label: 'Rate Limit Hits', val: data.summary?.rateLimitAlerts ?? 0, color: 'text-amber-400' },
          { label: 'Active Sessions', val: data.summary?.activeAdminSessions ?? 0, color: 'text-[#22D3EE]' },
          { label: '2FA Enabled', val: data.summary?.twoFactorConfiguredCount ?? 0, color: 'text-emerald-400' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
            <div className="text-[11px] text-slate-500">{k.label}</div>
            <div className={`text-xl font-bold tabular-nums mt-1 ${k.color === 'text-white' ? 'text-slate-900 dark:text-white' : k.color}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Security Events Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
          <span>Security Event Stream ({events.length})</span>
        </div>
        {events.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No security events recorded yet. Login, failure, and rate-limit events log here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070E21] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Event</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Device / IP (Masked)</th>
                  <th className="px-4 py-2.5">Risk</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {formatSafeTimestamp(e.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{e.eventType || 'event'}</td>
                    <td className="px-4 py-2.5 text-[11px]">{e.email || '—'}</td>
                    <td className="px-4 py-2.5 text-[11px] font-mono">
                      {e.ipMasked || '—'} · {e.os || 'Unknown'} / {e.browser || 'Unknown'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`font-bold uppercase text-[10px] ${
                        e.severity === 'critical' || e.severity === 'high'
                          ? 'text-red-400'
                          : e.severity === 'medium'
                          ? 'text-amber-400'
                          : 'text-emerald-500'
                      }`}>
                        {e.severity || 'low'} ({e.riskScore ?? 0})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[11px]">{e.status || 'open'}</td>
                    <td className="px-4 py-2.5 text-right">
                      {e.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => void handleResolve(e.id)}
                          className="text-[11px] font-semibold text-[#22D3EE] hover:underline"
                        >
                          Resolve
                        </button>
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Audit Timeline */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#22D3EE]" />
            <span>Recent Audit Timeline ({auditTimeline.length})</span>
          </div>
          {onOpenAuditLogs && (
            <button
              type="button"
              onClick={onOpenAuditLogs}
              className="text-[11px] font-semibold text-[#22D3EE] hover:underline"
            >
              Open Full Audit Logs
            </button>
          )}
        </div>
        {auditTimeline.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No audit log entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070E21] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Target</th>
                  <th className="px-4 py-2.5">IP (Masked)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {auditTimeline.slice(0, 15).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {formatSafeTimestamp(entry.createdAt)}
                    </td>
                    <td className="px-4 py-2">
                      <div className="font-medium text-[11px]">{entry.actorEmail || '—'}</div>
                      <div className="text-[10px] text-slate-400">{entry.actorRole || 'unknown'}</div>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-orange-600 dark:text-orange-400">
                      {entry.action || '—'}
                    </td>
                    <td className="px-4 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {entry.targetType || 'system'}: {entry.targetId || '—'}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-400">
                      {entry.ipMasked || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RBAC Matrix & Team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
            <span>Enterprise RBAC Role Matrix</span>
          </h2>
          <div className="space-y-2.5 text-xs">
            {Object.entries(rbacMatrix).map(([key, info]) => (
              <div key={key} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{info.label}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{info.description}</p>
                <div className="text-[10px] font-mono text-[#22D3EE]">
                  {(Array.isArray(info.permissions) ? info.permissions : []).join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Users className="w-4 h-4 text-[#F59E0B]" />
            <span>Admin Team Assignments</span>
          </h2>
          <div className="space-y-2.5 text-xs">
            {adminTeam.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No admin team accounts assigned yet.
              </div>
            ) : (
              adminTeam.map((m) => (
                <div key={m.uid} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{m.fullName || 'Admin User'}</div>
                    <div className="text-[11px] text-slate-500 truncate">{m.email || '—'}</div>
                  </div>
                  {isSuperAdmin && m.baseRole !== 'super_admin' ? (
                    <select
                      value={m.enterpriseRole || 'support_admin'}
                      onChange={(e) => void handleRoleAssign(m.uid, e.target.value)}
                      className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] text-[11px]"
                    >
                      {Object.entries(rbacMatrix).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#F59E0B]">
                      {String(m.enterpriseRole || m.baseRole || 'admin').replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
