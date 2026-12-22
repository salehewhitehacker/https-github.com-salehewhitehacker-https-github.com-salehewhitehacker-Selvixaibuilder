import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import {
  assignEnterpriseRoleApi,
  fetchSecurityCenterData,
  resolveSecurityEventApi,
} from '../../services/enterpriseAdminApi.ts';

interface AdminSecurityCenterPanelProps {
  token: string;
  isSuperAdmin: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminSecurityCenterPanel: React.FC<AdminSecurityCenterPanelProps> = ({
  token,
  isSuperAdmin,
  onNotify,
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

  return (
    <div className="max-w-7xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Security Operations &amp; RBAC Center
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Risk-based login monitoring, active sessions, audit accountability, and 5-tier RBAC permissions.
        </p>
      </div>

      {/* Security KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Events Logged', val: data.summary.totalEvents, color: 'text-white' },
          { label: 'Failed Logins', val: data.summary.failedLogins, color: 'text-amber-400' },
          { label: 'High Risk', val: data.summary.highRiskEvents, color: 'text-red-400' },
          { label: 'Rate Limit Hits', val: data.summary.rateLimitAlerts, color: 'text-amber-400' },
          { label: 'Active Sessions', val: data.summary.activeAdminSessions, color: 'text-[#22D3EE]' },
          { label: '2FA Enabled', val: data.summary.twoFactorConfiguredCount, color: 'text-emerald-400' },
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
          <span>Security Event Stream ({data.events.length})</span>
        </div>
        {data.events.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No security events recorded yet. Login, failure, and rate-limit events log here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070E21] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Event</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Device / IP (Masked)</th>
                  <th className="px-4 py-2.5">Risk</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {data.events.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 font-semibold">{e.eventType}</td>
                    <td className="px-4 py-2.5 text-[11px]">{e.email || '—'}</td>
                    <td className="px-4 py-2.5 text-[11px] font-mono">
                      {e.ipMasked} · {e.os || 'Unknown'} / {e.browser || 'Unknown'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`font-bold uppercase text-[10px] ${
                        e.severity === 'critical' || e.severity === 'high'
                          ? 'text-red-400'
                          : e.severity === 'medium'
                          ? 'text-amber-400'
                          : 'text-emerald-500'
                      }`}>
                        {e.severity} ({e.riskScore})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[11px]">{e.status}</td>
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

      {/* RBAC Matrix & Team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
            <span>Enterprise RBAC Role Matrix</span>
          </h2>
          <div className="space-y-2.5 text-xs">
            {Object.entries(data.rbacMatrix).map(([key, info]) => (
              <div key={key} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{info.label}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{info.description}</p>
                <div className="text-[10px] font-mono text-[#22D3EE]">{info.permissions.join(', ')}</div>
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
            {data.adminTeam.map((m) => (
              <div key={m.uid} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{m.fullName}</div>
                  <div className="text-[11px] text-slate-500 truncate">{m.email}</div>
                </div>
                {isSuperAdmin && m.baseRole !== 'super_admin' ? (
                  <select
                    value={m.enterpriseRole}
                    onChange={(e) => void handleRoleAssign(m.uid, e.target.value)}
                    className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] text-[11px]"
                  >
                    {Object.entries(data.rbacMatrix).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[11px] font-semibold text-[#F59E0B]">
                    {m.enterpriseRole.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
