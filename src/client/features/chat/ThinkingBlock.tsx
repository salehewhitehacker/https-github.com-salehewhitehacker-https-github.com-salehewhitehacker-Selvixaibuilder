import React, { useEffect, useRef, useState } from 'react';
import { Brain, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';

interface ThinkingBlockProps {
  thoughtText: string;
  isThinking: boolean;
  durationMs?: number;
  startedAtMs?: number | null;
  defaultExpanded?: boolean;
}

function formatSeconds(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  return `${secs}s`;
}

export const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
  thoughtText,
  isThinking,
  durationMs,
  startedAtMs,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(isThinking || defaultExpanded);
  const [elapsedMs, setElapsedMs] = useState(0);
  const prevThinkingRef = useRef(isThinking);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-expand while actively thinking, auto-collapse cleanly when done (Lovable-style)
    if (isThinking && !prevThinkingRef.current) {
      setExpanded(true);
    } else if (!isThinking && prevThinkingRef.current) {
      setExpanded(false);
    }
    prevThinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    if (!isThinking || !startedAtMs) return;
    setElapsedMs(Math.max(0, Date.now() - startedAtMs));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAtMs));
    }, 250);
    return () => window.clearInterval(timer);
  }, [isThinking, startedAtMs]);

  useEffect(() => {
    if (isThinking && expanded && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thoughtText, isThinking, expanded]);

  if (!isThinking && !thoughtText.trim()) {
    return null;
  }

  const displayDuration = isThinking
    ? elapsedMs > 0
      ? formatSeconds(elapsedMs)
      : ''
    : durationMs && durationMs > 0
    ? formatSeconds(durationMs)
    : '';

  const label = isThinking
    ? displayDuration
      ? `Thinking... ${displayDuration}`
      : 'Thinking...'
    : displayDuration
    ? `Thought for ${displayDuration}`
    : 'Thought process';

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] overflow-hidden transition-all">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
        aria-expanded={expanded}
      >
        <span className="flex items-center gap-2 min-w-0">
          {isThinking ? (
            <Sparkles className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 animate-pulse" />
          ) : (
            <Brain className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
          )}
          <span
            className={`text-[11px] font-medium truncate ${
              isThinking
                ? 'text-slate-800 dark:text-slate-100 animate-pulse'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {label}
          </span>
        </span>
        <span className="text-slate-400 shrink-0">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div
          ref={scrollRef}
          className="px-3 pb-2.5 pt-1 max-h-48 overflow-y-auto border-t border-slate-200/60 dark:border-white/[0.06]"
        >
          <div className="pl-2.5 border-l-2 border-[#0B57D0]/40 dark:border-[#60A5FA]/40 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap select-text">
            {thoughtText.trim() || 'Analyzing your request and planning the best approach...'}
            {isThinking && (
              <span className="inline-block w-1.5 h-3 bg-[#0B57D0] dark:bg-[#60A5FA] rounded-sm align-middle ml-1 animate-pulse" />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
