import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  DollarSign,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react';
import {
  fetchAiOpsData,
  saveAiBudgetApi,
} from '../../services/enterpriseAdminApi.ts';

interface AdminAIOpsCostPanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminAIOpsCostPanel: React.FC<AdminAIOpsCostPanelProps> = ({
  token,
  canEdit,
  onNotify,
}) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchAiOpsData>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(200);
  const [alertThresholdPct, setAlertThresholdPct] = useState(80);
  const [perUserDailyLimit, setPerUserDailyLimit] = useState(100);
  const [requestTimeoutMs, setRequestTimeoutMs] = useState(60000);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAiOpsData(token);
      setData(res);
      setMonthlyBudgetUsd(res.budget.monthlyBudgetUsd);
      setAlertThresholdPct(res.budget.alertThresholdPct);
      setPerUserDailyLimit(res.budget.perUserDailyLimit);
      setRequestTimeoutMs(res.budget.requestTimeoutMs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load AI operations.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleSaveBudget = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      await saveAiBudgetApi(token, {
        monthlyBudgetUsd,
        alertThresholdPct,
        perUserDailyLimit,
        requestTimeoutMs,
      });
      onNotify('ok', 'AI budget & usage limits saved.');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to save AI budget settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading AI Operations &amp; Cost Intelligence...</span>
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Operations &amp; Cost Intelligence
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Provider health, latency, token usage, cost estimates, and budget controls. API keys remain strictly server-side.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2.5 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{data.costDisclaimer}</span>
      </div>

      {/* Cost KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Daily Spend (est.)</div>
          <div className="text-xl font-bold tabular-nums mt-1">${data.summary.dailySpendUsd.toFixed(4)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Monthly Spend (est.)</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-[#22D3EE]">${data.summary.monthlySpendUsd.toFixed(4)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#F59E0B]/30 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Forecasted Month</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-[#F59E0B]">${data.summary.forecastedMonthlyUsd.toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Budget Used</div>
          <div className="text-xl font-bold tabular-nums mt-1">{data.summary.budgetUsedPct}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Failed Gen Cost (est.)</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-red-400">${data.summary.failedGenerationCostUsd.toFixed(4)}</div>
        </div>
      </div>

      {/* Providers Health */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {data.providers.map((p) => (
          <div key={p.id} className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Cpu className="w-4 h-4 text-[#22D3EE]" />
                <span>{p.name}</span>
              </div>
              <span className={`text-[10px] font-bold uppercase ${p.configured ? 'text-emerald-500' : 'text-slate-400'}`}>
                {p.configured ? 'configured' : 'unset'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Calls: <strong className="text-slate-900 dark:text-white">{p.totalRequests}</strong></span>
              <span>Failed: <strong className="text-red-400">{p.failedRequests}</strong></span>
              <span>Latency: <strong>{p.avgLatencyMs}ms</strong></span>
              <span>Est: <strong className="text-[#F59E0B]">${p.estimatedCostUsd.toFixed(4)}</strong></span>
            </div>
          </div>
        ))}
      </div>

      {/* Budget Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-[#F59E0B]" />
            <span>Monthly Budget &amp; Runtime Guardrails</span>
          </h2>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveBudget()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Controls</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500">Monthly Budget (USD)</span>
            <input
              type="number"
              min={1}
              value={monthlyBudgetUsd}
              onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Alert Threshold (%)</span>
            <input
              type="number"
              min={10}
              max={100}
              value={alertThresholdPct}
              onChange={(e) => setAlertThresholdPct(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Per-User Daily Limit</span>
            <input
              type="number"
              min={1}
              value={perUserDailyLimit}
              onChange={(e) => setPerUserDailyLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Request Timeout (ms)</span>
            <input
              type="number"
              min={5000}
              step={1000}
              value={requestTimeoutMs}
              onChange={(e) => setRequestTimeoutMs(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
            />
          </label>
        </div>
      </div>

      {/* Models Breakdown */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold">
          Cost &amp; Performance per Model ({data.models.length})
        </div>
        {data.models.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No AI calls logged yet. Every new generation is automatically recorded in real time.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070E21] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Provider / Model</th>
                  <th className="px-4 py-2.5">Calls</th>
                  <th className="px-4 py-2.5">Failed</th>
                  <th className="px-4 py-2.5">Avg Latency</th>
                  <th className="px-4 py-2.5">Tokens</th>
                  <th className="px-4 py-2.5 text-right">Est. Cost (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10 tabular-nums">
                {data.models.map((m) => (
                  <tr key={`${m.provider}-${m.model}`}>
                    <td className="px-4 py-2.5 font-semibold">{m.provider} / <span className="font-mono">{m.model}</span></td>
                    <td className="px-4 py-2.5">{m.calls}</td>
                    <td className="px-4 py-2.5 text-red-400">{m.failed}</td>
                    <td className="px-4 py-2.5">{m.avgLatencyMs}ms</td>
                    <td className="px-4 py-2.5">{m.tokens.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right text-[#F59E0B] font-semibold">${m.estimatedCostUsd.toFixed(5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Error Logs */}
      {data.errorLogs.length > 0 && (
        <div className="rounded-xl border border-red-500/30 bg-white dark:bg-[#0B132B] p-5 space-y-2.5">
          <h2 className="text-sm font-bold text-red-500">Recent AI Provider Errors</h2>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {data.errorLogs.map((e) => (
              <div key={e.id} className="rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                <div className="flex items-center justify-between font-semibold">
                  <span>{e.provider} / {e.model}</span>
                  <span className="text-[10px] text-slate-400">{new Date(e.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-[11px] text-red-400 mt-1">{e.errorMessage}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
