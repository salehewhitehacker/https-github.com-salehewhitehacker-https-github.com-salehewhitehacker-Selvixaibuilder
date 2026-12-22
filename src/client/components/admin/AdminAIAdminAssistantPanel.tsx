import React, { useState } from 'react';
import { Bot, Database, Loader2, Send, ShieldCheck } from 'lucide-react';
import { askAiAdminAssistantApi } from '../../services/enterpriseAdminApi.ts';

interface AdminAIAdminAssistantPanelProps {
  token: string;
}

interface ChatEntry {
  id: string;
  role: 'admin' | 'assistant';
  text: string;
  citations?: Array<{ label: string; value: string }>;
  timestamp: string;
}

const SUGGESTED_QUESTIONS = [
  'How many users registered today?',
  'Which AI model is currently most expensive?',
  'Which country has the most active users?',
  'How many websites were published this month?',
  'Show latest deployment failures.',
  'What is our estimated monthly AI spend?',
  'Which AI provider has the highest failure rate?',
];

export const AdminAIAdminAssistantPanel: React.FC<AdminAIAdminAssistantPanelProps> = ({ token }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<ChatEntry[]>([
    {
      id: 'intro',
      role: 'assistant',
      text: 'Ask me about live users, registrations, AI costs, model failure rates, top countries, published websites, or recent deployment errors. All answers come strictly from real PostgreSQL production records.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setQuestion('');
    setHistory((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'admin', text: trimmed, timestamp: new Date().toISOString() },
    ]);
    setLoading(true);
    try {
      const res = await askAiAdminAssistantApi(token, trimmed);
      setHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          citations: res.citations,
          timestamp: res.generatedAt,
        },
      ]);
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to answer right now.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <Bot className="w-6 h-6 text-[#22D3EE]" />
          <span>AI Admin Assistant</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Read-only live PostgreSQL intelligence · Never invents stats · Destructive commands require explicit confirmation.</span>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void ask(q)}
            className="text-[11px] font-medium px-3 py-1.5 rounded-lg border border-[#1D4ED8]/30 bg-white dark:bg-[#0B132B] hover:bg-[#1D4ED8]/10 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[#1D4ED8]/30 bg-white dark:bg-[#0B132B] p-5 flex flex-col gap-4 min-h-[380px]">
        <div className="flex-1 space-y-3 overflow-y-auto max-h-[420px]">
          {history.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-3.5 text-xs space-y-2 ${
                m.role === 'admin'
                  ? 'ml-auto max-w-lg bg-[#1D4ED8] text-white'
                  : 'mr-auto max-w-2xl bg-slate-50 dark:bg-[#070E21] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-slate-100'
              }`}
            >
              <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
              {m.citations && m.citations.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                  {m.citations.map((c, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-[#22D3EE]/10 text-cyan-700 dark:text-[#22D3EE]">
                      <Database className="w-2.5 h-2.5" />
                      {c.label}: <strong>{c.value}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" />
              <span>Querying live PostgreSQL telemetry...</span>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void ask(question);
            }}
            placeholder="Ask an operational question..."
            className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] text-xs"
          />
          <button
            type="button"
            disabled={loading || !question.trim()}
            onClick={() => void ask(question)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </div>
      </div>
    </div>
  );
};
