import React, { useEffect, useState } from 'react';
import {
  Globe,
  Loader2,
  Monitor,
  Search,
  Shield,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import {
  fetchUserIntelligenceDetail,
  fetchUsersIntelligence,
  revokeUserSessionsApi,
  type UserIntelRow,
} from '../../services/enterpriseAdminApi.ts';
import { updateAdminUserStatus } from '../../services/adminApi.ts';

interface AdminUserIntelligencePanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminUserIntelligencePanel: React.FC<AdminUserIntelligencePanelProps> = ({
  token,
  canEdit,
  onNotify,
}) => {
  const [users, setUsers] = useState<UserIntelRow[]>([]);
  const [total, setTotal] = useState(0);
  const [privacyNote, setPrivacyNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchUserIntelligenceDetail>> | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchUsersIntelligence(token, {
        search,
        status: statusFilter,
        provider: providerFilter,
      });
      setUsers(res.users);
      setTotal(res.total);
      setPrivacyNote(res.privacyNote);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load user intelligence.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 200);
    return () => clearTimeout(t);
  }, [token, search, statusFilter, providerFilter]);

  const openDetail = async (uid: string) => {
    setSelectedUid(uid);
    setDetailLoading(true);
    try {
      const res = await fetchUserIntelligenceDetail(token, uid);
      setDetail(res);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to load user profile.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleSuspend = async (uid: string, currentStatus: string) => {
    if (!canEdit) return;
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await updateAdminUserStatus(token, uid, nextStatus);
      onNotify('ok', `Account ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`);
      void load();
      if (selectedUid === uid) void openDetail(uid);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleRevokeSessions = async (uid: string) => {
    if (!canEdit) return;
    try {
      const res = await revokeUserSessionsApi(token, uid);
      onNotify('ok', `Revoked ${res.revokedCount} active session(s).`);
      if (selectedUid === uid) void openDetail(uid);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to revoke sessions.');
    }
  };

  return (
    <div className="max-w-7xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          User Intelligence Center
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Identity, device telemetry, registration method, approximate location, and account activity ({total} accounts).
        </p>
      </div>

      {privacyNote && (
        <div className="rounded-xl border border-[#1D4ED8]/30 bg-[#1D4ED8]/5 px-4 py-2.5 text-[11px] text-slate-700 dark:text-slate-300 flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
          <span>{privacyNote}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, UID, or country..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] text-xs"
        >
          <option value="all">All Providers</option>
          <option value="google_oauth">Google OAuth</option>
          <option value="email_password">Email / Password</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
            <span>Loading intelligence table...</span>
          </div>
        ) : error ? (
          <div className="p-5 flex items-center justify-between gap-4 text-xs text-red-600 dark:text-red-300 bg-red-50/70 dark:bg-red-950/20">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
            >
              Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No users match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070E21] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="px-4 py-3 font-semibold">Identity</th>
                  <th className="px-4 py-3 font-semibold">Auth / Status</th>
                  <th className="px-4 py-3 font-semibold">Device &amp; OS</th>
                  <th className="px-4 py-3 font-semibold">IP (Masked) / Region</th>
                  <th className="px-4 py-3 font-semibold">Activity</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{u.email}</div>
                      <div className="text-[10px] font-mono text-slate-400">{u.uid.slice(0, 14)}...</div>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#22D3EE]" />
                        <span>{u.registrationMethod === 'google_oauth' ? 'Google OAuth' : 'Email / Pass'}</span>
                      </div>
                      <div className="text-[11px]">
                        <span className={u.status === 'active' ? 'text-emerald-500 font-semibold' : 'text-red-400 font-semibold'}>
                          {u.status}
                        </span>
                        {' · '}{u.planTier}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {u.deviceCategory === 'Mobile' ? (
                          <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Monitor className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{u.deviceCategory} · {u.os}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">{u.browser}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px]">{u.lastIpMasked}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Globe className="w-3 h-3" />
                        <span>{u.countryName || u.region || 'Unspecified'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <div>{u.projectsCreated} projects · {u.publishedSites} live</div>
                      <div className="text-[11px] text-slate-500">{u.aiRequests} AI calls · {u.estimatedStorageFiles} files</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openDetail(u.uid)}
                        className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-[11px]"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Detail Drawer */}
      {selectedUid && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl h-full bg-white dark:bg-[#0B132B] border-l border-[#1D4ED8]/30 overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {detail?.identity.fullName || 'User Profile'}
                </h2>
                <p className="text-slate-500 dark:text-slate-400">{detail?.identity.email || selectedUid}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUid(null);
                  setDetail(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-16 flex items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
                <span>Loading user dossier...</span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleSuspend(detail.identity.uid, detail.identity.status)}
                        className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 dark:text-[#F59E0B] font-semibold hover:bg-amber-500/10"
                      >
                        {detail.identity.status === 'suspended' ? 'Reactivate Account' : 'Suspend Account'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRevokeSessions(detail.identity.uid)}
                        className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 font-semibold hover:bg-red-500/10"
                      >
                        Revoke Sessions
                      </button>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3">
                    <div className="text-slate-500">Plan &amp; Credits</div>
                    <div className="font-bold mt-0.5">{detail.identity.planTier} · {detail.identity.creditsBalance} cr</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3">
                    <div className="text-slate-500">Auth Providers</div>
                    <div className="font-bold mt-0.5">{detail.identity.authProviders.join(', ')}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3">
                    <div className="text-slate-500">AI Requests (Est. Cost)</div>
                    <div className="font-bold mt-0.5">{detail.aiUsage.recentRequests} (${detail.aiUsage.estimatedCostUsd})</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3">
                    <div className="text-slate-500">Projects / Live Sites</div>
                    <div className="font-bold mt-0.5">{detail.projects.length} / {detail.deployments.length}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">Device &amp; Security Timeline</h3>
                  {detail.deviceHistory.length === 0 ? (
                    <div className="text-slate-500 py-2">No device events recorded yet for this account.</div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {detail.deviceHistory.map((ev) => (
                        <div key={ev.id} className="rounded-lg border border-slate-200 dark:border-white/10 p-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold">{ev.eventType} · {ev.os} / {ev.browser}</div>
                            <div className="text-[11px] text-slate-500">{ev.ipMasked} {ev.countryName ? `· ${ev.countryName}` : ''}</div>
                          </div>
                          <div className="text-[10px] text-slate-400">{new Date(ev.createdAt).toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">Projects ({detail.projects.length})</h3>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {detail.projects.map((p) => (
                      <div key={p.projectId} className="rounded-lg border border-slate-200 dark:border-white/10 p-2.5 flex items-center justify-between">
                        <span className="font-medium truncate">{p.name}</span>
                        <span className="text-[11px] text-slate-500">{p.filesCount} files</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">Subscription &amp; Payments ({detail.subscriptions.length})</h3>
                  {detail.subscriptions.length === 0 ? (
                    <div className="text-slate-500">No payment records for this user.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.subscriptions.map((s) => (
                        <div key={s.id} className="rounded-lg border border-slate-200 dark:border-white/10 p-2.5 flex items-center justify-between">
                          <span>{s.provider} · {s.currency} {s.amount.toLocaleString()} ({s.planTier})</span>
                          <span className="font-semibold uppercase text-[10px]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-white/10">
                  {detail.privacyNote}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
