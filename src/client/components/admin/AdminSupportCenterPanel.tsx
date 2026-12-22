import React, { useEffect, useState } from 'react';
import { LifeBuoy, Loader2, MessageSquare, Send, Star } from 'lucide-react';
import {
  fetchSupportTicketsApi,
  replySupportTicketApi,
  updateSupportTicketApi,
} from '../../services/enterpriseAdminApi.ts';

interface AdminSupportCenterPanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminSupportCenterPanel: React.FC<AdminSupportCenterPanelProps> = ({
  token,
  canEdit,
  onNotify,
}) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchSupportTicketsApi>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchSupportTicketsApi(token);
      setData(res);
      if (!selectedId && res.tickets[0]) setSelectedId(res.tickets[0].id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load support tickets.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const selected = data?.tickets.find((t) => t.id === selectedId) ?? null;

  const handleReply = async () => {
    if (!canEdit || !selected || !replyText.trim()) return;
    setSending(true);
    try {
      await replySupportTicketApi(token, selected.id, replyText.trim());
      setReplyText('');
      onNotify('ok', 'Reply sent to ticket.');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  const handleStatus = async (status: string) => {
    if (!canEdit || !selected) return;
    try {
      await updateSupportTicketApi(token, selected.id, { status });
      onNotify('ok', `Ticket marked ${status.replace('_', ' ')}.`);
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading Customer Support Center...</span>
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
          Customer Support Center
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Tickets, bug reports, feature requests, billing inquiries, and CSAT satisfaction tracking.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Total Tickets</div>
          <div className="text-xl font-bold tabular-nums mt-1">{data.stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Open</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-[#F59E0B]">{data.stats.open}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">In Progress</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-[#22D3EE]">{data.stats.inProgress}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500">Resolved</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-emerald-500">{data.stats.resolved}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#F59E0B]/30 bg-white dark:bg-[#0B132B] p-4">
          <div className="text-[11px] text-slate-500 flex items-center gap-1"><Star className="w-3 h-3 text-[#F59E0B]" />Avg CSAT</div>
          <div className="text-xl font-bold tabular-nums mt-1 text-[#F59E0B]">
            {data.stats.avgCsat !== null ? `${data.stats.avgCsat} / 5` : '—'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Queue */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] divide-y divide-slate-200 dark:divide-white/10 max-h-[500px] overflow-y-auto">
          {data.tickets.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-slate-500">
              <LifeBuoy className="w-6 h-6 mx-auto mb-2 opacity-50" />
              No customer tickets submitted yet.
            </div>
          ) : (
            data.tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left p-4 space-y-1 hover:bg-slate-50 dark:hover:bg-white/[0.04] ${
                  selectedId === t.id ? 'bg-[#1D4ED8]/10 border-l-2 border-[#22D3EE]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="truncate">{t.subject}</span>
                  <span className="text-[10px] uppercase text-[#F59E0B]">{t.status.replace('_', ' ')}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{t.userEmail} · {t.category} · {t.priority}</div>
              </button>
            ))
          )}
        </div>

        {/* Thread */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 flex flex-col justify-between gap-4 min-h-[380px]">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              <MessageSquare className="w-4 h-4 mr-2" /> Select a ticket to inspect conversation history.
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
                  <div>
                    <h2 className="text-sm font-bold">{selected.subject}</h2>
                    <div className="text-[11px] text-slate-500">{selected.userName} ({selected.userEmail}) · {selected.category}</div>
                  </div>
                  {canEdit && (
                    <select
                      value={selected.status}
                      onChange={(e) => void handleStatus(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] text-xs"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  )}
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-[#070E21] p-3 text-xs whitespace-pre-wrap">
                  {selected.description}
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {selected.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg p-3 text-xs ${
                        m.senderRole === 'user'
                          ? 'bg-slate-100 dark:bg-white/5'
                          : 'bg-[#1D4ED8]/15 border border-[#1D4ED8]/30'
                      }`}
                    >
                      <div className="text-[10px] text-slate-400 mb-1">
                        {m.senderEmail} ({m.senderRole}) · {new Date(m.createdAt).toLocaleString()}
                      </div>
                      <div className="whitespace-pre-wrap">{m.message}</div>
                    </div>
                  ))}
                </div>
              </div>

              {canEdit && (
                <div className="flex gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleReply();
                    }}
                    placeholder="Write an official support reply..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] text-xs"
                  />
                  <button
                    type="button"
                    disabled={sending || !replyText.trim()}
                    onClick={() => void handleReply()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
