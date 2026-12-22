import React, { useEffect, useState } from 'react';
import {
  Database,
  HardDrive,
  Loader2,
  Megaphone,
  Plus,
  Server,
  Trash2,
} from 'lucide-react';
import {
  createAnnouncementApi,
  createBackupSnapshotApi,
  deleteAnnouncementApi,
  fetchSystemHealthData,
  upsertFeatureFlagApi,
} from '../../services/enterpriseAdminApi.ts';

interface AdminSystemHealthBackupPanelProps {
  token: string;
  isSuperAdmin: boolean;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminSystemHealthBackupPanel: React.FC<AdminSystemHealthBackupPanelProps> = ({
  token,
  isSuperAdmin,
  canEdit,
  onNotify,
}) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchSystemHealthData>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [backupNote, setBackupNote] = useState('');
  const [backupConfirm, setBackupConfirm] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [flagKey, setFlagKey] = useState('');
  const [flagLabel, setFlagLabel] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchSystemHealthData(token));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load system health.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleCreateSnapshot = async () => {
    if (!isSuperAdmin || !backupConfirm) return;
    try {
      await createBackupSnapshotApi(token, backupNote);
      onNotify('ok', 'Metadata backup snapshot logged.');
      setBackupNote('');
      setBackupConfirm(false);
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to log backup snapshot.');
    }
  };

  const handleCreateAnnouncement = async () => {
    if (!canEdit || !annTitle.trim() || !annBody.trim()) return;
    try {
      await createAnnouncementApi(token, {
        title: annTitle,
        body: annBody,
        severity: 'info',
        showBanner: true,
      });
      onNotify('ok', 'Announcement published.');
      setAnnTitle('');
      setAnnBody('');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to create announcement.');
    }
  };

  const handleToggleFlag = async (flag: { key: string; label: string; description: string; category: string; enabled: boolean }) => {
    if (!canEdit) return;
    try {
      await upsertFeatureFlagApi(token, { ...flag, enabled: !flag.enabled });
      onNotify('ok', `Feature flag "${flag.key}" updated.`);
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to update flag.');
    }
  };

  const handleAddFlag = async () => {
    if (!canEdit || !flagKey.trim()) return;
    try {
      await upsertFeatureFlagApi(token, {
        key: flagKey.trim(),
        label: flagLabel.trim() || flagKey.trim(),
        description: '',
        category: 'platform',
        enabled: true,
      });
      onNotify('ok', 'Feature flag created.');
      setFlagKey('');
      setFlagLabel('');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to create flag.');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!canEdit) return;
    try {
      await deleteAnnouncementApi(token, id);
      onNotify('ok', 'Announcement deleted.');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to delete announcement.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading Server &amp; Infrastructure Health...</span>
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
          Infrastructure, Backups &amp; Platform Config
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Live Node.js runtime telemetry, PostgreSQL connectivity, backup verification logs, announcements, and feature flags.
        </p>
      </div>

      {/* Live Server & DB Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
          <div className="text-sm font-bold flex items-center gap-2">
            <Server className="w-4 h-4 text-[#22D3EE]" />
            <span>Server Runtime Metrics</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><span className="text-slate-500">Node.js:</span> <strong>{data.server.nodeVersion}</strong></div>
            <div><span className="text-slate-500">CPU Cores:</span> <strong>{data.server.cpuCores}</strong></div>
            <div><span className="text-slate-500">Load Avg (1/5/15m):</span> <strong>{data.server.loadAvg1m} / {data.server.loadAvg5m} / {data.server.loadAvg15m}</strong></div>
            <div><span className="text-slate-500">System RAM:</span> <strong>{data.server.memoryUsedMb} / {data.server.memoryTotalMb} MB ({data.server.memoryUsedPct}%)</strong></div>
            <div><span className="text-slate-500">Process RSS:</span> <strong>{data.server.processRssMb} MB</strong></div>
            <div><span className="text-slate-500">Heap Used:</span> <strong>{data.server.processHeapUsedMb} MB</strong></div>
            <div className="col-span-2 text-slate-500 truncate">Host: {data.server.hostname} · {data.server.platform}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
          <div className="text-sm font-bold flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-500" />
            <span>PostgreSQL Health &amp; Record Counts</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Status: <strong className={data.database.connected ? 'text-emerald-500' : 'text-red-400'}>{data.database.connected ? 'Connected' : 'Error'}</strong></span>
            <span>Query Latency: <strong>{data.database.latencyMs}ms</strong></span>
          </div>
          <div className="grid grid-cols-3 gap-2 tabular-nums">
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">Users</div><div className="font-bold text-sm">{data.database.counts.users}</div></div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">Projects</div><div className="font-bold text-sm">{data.database.counts.projects}</div></div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">Live Sites</div><div className="font-bold text-sm">{data.database.counts.deployments}</div></div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">Payments</div><div className="font-bold text-sm">{data.database.counts.payments}</div></div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">Analytics</div><div className="font-bold text-sm">{data.database.counts.analyticsEvents}</div></div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-2.5"><div className="text-[10px] text-slate-500">AI Logs</div><div className="font-bold text-sm">{data.database.counts.aiUsageLogs}</div></div>
          </div>
        </div>
      </div>

      {/* Backups */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-4 text-xs">
        <div className="text-sm font-bold flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#F59E0B]" />
          <span>Backup &amp; Snapshot Verification History</span>
        </div>
        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-50 dark:bg-[#070E21] border border-slate-200 dark:border-white/10">
            <input
              type="text"
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              placeholder="Optional note (e.g. Before VPS deploy)"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B]"
            />
            <label className="flex items-center gap-1.5 text-[11px]">
              <input type="checkbox" checked={backupConfirm} onChange={(e) => setBackupConfirm(e.target.checked)} />
              <span>Confirm snapshot</span>
            </label>
            <button
              type="button"
              disabled={!backupConfirm}
              onClick={() => void handleCreateSnapshot()}
              className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold disabled:opacity-40"
            >
              Record Snapshot
            </button>
          </div>
        )}
        {data.backups.length === 0 ? (
          <div className="text-slate-500">No backup verification logs recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            {data.backups.map((b) => (
              <div key={b.id} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold">{b.id} · <span className="text-emerald-500">{b.status}</span></div>
                  <div className="text-[11px] text-slate-500">{b.notes}</div>
                </div>
                <div className="text-[10px] text-slate-400 whitespace-nowrap">{new Date(b.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Announcements & Feature Flags */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
          <div className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#22D3EE]" />
            <span>Platform Announcements</span>
          </div>
          {canEdit && (
            <div className="space-y-2">
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement title"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
              />
              <textarea
                rows={2}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Message to platform users..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
              />
              <button
                type="button"
                onClick={() => void handleCreateAnnouncement()}
                className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold"
              >
                Publish Announcement
              </button>
            </div>
          )}
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            {data.announcements.map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{a.title}</div>
                  <div className="text-[11px] text-slate-500">{a.body}</div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAnnouncement(a.id)}
                    className="p-1 text-red-400 hover:bg-red-500/10 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
          <div className="text-sm font-bold">Feature Flags</div>
          {canEdit && (
            <div className="flex gap-2">
              <input
                type="text"
                value={flagKey}
                onChange={(e) => setFlagKey(e.target.value)}
                placeholder="flag_key"
                className="w-1/3 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] font-mono"
              />
              <input
                type="text"
                value={flagLabel}
                onChange={(e) => setFlagLabel(e.target.value)}
                placeholder="Human label"
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
              />
              <button
                type="button"
                onClick={() => void handleAddFlag()}
                className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            {data.featureFlags.length === 0 ? (
              <div className="text-slate-500 py-2">No feature flags configured yet.</div>
            ) : (
              data.featureFlags.map((f) => (
                <div key={f.key} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{f.label}</div>
                    <div className="text-[10px] font-mono text-slate-400">{f.key}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => void handleToggleFlag(f)}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold ${
                      f.enabled ? 'bg-emerald-500/20 text-emerald-500' : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                    }`}
                  >
                    {f.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
