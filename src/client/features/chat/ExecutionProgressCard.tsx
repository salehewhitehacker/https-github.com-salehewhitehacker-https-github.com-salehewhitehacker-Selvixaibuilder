import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Cpu,
  Loader2,
  MinusCircle,
  Square,
} from 'lucide-react';
import type {
  AIExecutionMetrics,
  AIExecutionMode,
  AIExecutionStreamEvent,
} from '../../../shared/types/models.ts';

interface ExecutionProgressCardProps {
  isRunning: boolean;
  events: AIExecutionStreamEvent[];
  metrics?: AIExecutionMetrics;
  executionMode?: AIExecutionMode;
  selectedAgents?: string[];
  startedAtMs?: number | null;
  onStop?: () => void;
  defaultExpanded?: boolean;
}

const MODE_LABELS: Record<AIExecutionMode, string> = {
  chat_only: 'Chat Mode',
  fast_build: 'Fast Build',
  assisted: 'Assisted Build',
  multi_agent: 'Multi-Agent',
  parallel_decomposed: 'Parallel Multi-Agent',
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export const ExecutionProgressCard: React.FC<ExecutionProgressCardProps> = ({
  isRunning,
  events,
  metrics,
  executionMode,
  selectedAgents,
  startedAtMs,
  onStop,
  defaultExpanded,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded ?? isRunning);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (isRunning) {
      setExpanded(true);
    }
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || !startedAtMs) {
      return;
    }
    setElapsedMs(Math.max(0, Date.now() - startedAtMs));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAtMs));
    }, 250);
    return () => window.clearInterval(timer);
  }, [isRunning, startedAtMs]);

  if (!isRunning && events.length === 0 && !metrics) {
    return null;
  }

  // Deduplicate by stage keeping the latest event per stage in order
  // (thinking phase is rendered by the dedicated collapsible ThinkingBlock)
  const orderedStageEvents: AIExecutionStreamEvent[] = [];
  const stageIndexMap = new Map<string, number>();
  for (const evt of events) {
    if (evt.stage === 'thinking') continue;
    const existingIdx = stageIndexMap.get(evt.stage);
    if (existingIdx !== undefined) {
      orderedStageEvents[existingIdx] = evt;
    } else {
      stageIndexMap.set(evt.stage, orderedStageEvents.length);
      orderedStageEvents.push(evt);
    }
  }

  const activeEvent =
    [...orderedStageEvents].reverse().find((e) => e.status === 'active') ??
    orderedStageEvents[orderedStageEvents.length - 1];

  const completedCount = orderedStageEvents.filter((e) => e.status === 'done').length;
  const errorCount = orderedStageEvents.filter((e) => e.status === 'error').length;
  const effectiveMode = executionMode ?? activeEvent?.executionMode;
  const totalDuration = isRunning
    ? elapsedMs
    : metrics?.totalDurationMs ?? 0;

  const currentAgent = activeEvent?.agent || 'Main Orchestrator';
  const headline = isRunning
    ? activeEvent?.message || 'Connecting to Selvix AI orchestrator...'
    : errorCount > 0
    ? 'Finished with notices'
    : 'Execution complete';

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden transition-all">
      {/* Summary Header Row */}
      <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 flex items-center gap-2.5 min-w-0 text-left focus:outline-none"
        >
          <span className="shrink-0 flex items-center justify-center w-6 h-6 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[#0B57D0] dark:text-[#60A5FA]">
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : errorCount > 0 ? (
              <AlertCircle className="w-3.5 h-3.5 text-orange-500" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                {isRunning ? currentAgent : headline}
              </span>
              {effectiveMode && (
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                  <span aria-hidden="true">· </span>
                  {MODE_LABELS[effectiveMode] || effectiveMode}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {isRunning
                ? headline
                : `${completedCount} stage${completedCount === 1 ? '' : 's'}${
                    selectedAgents && selectedAgents.length > 0
                      ? ` · ${selectedAgents.length} agent${selectedAgents.length === 1 ? '' : 's'}`
                      : ''
                  }${
                    metrics?.retryCount && metrics.retryCount > 0
                      ? ` · ${metrics.retryCount} retr${metrics.retryCount === 1 ? 'y' : 'ies'}`
                      : ''
                  }`}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {totalDuration > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3" />
              {formatDuration(totalDuration)}
            </span>
          )}

          {isRunning && onStop && (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:bg-red-50 hover:border-red-200 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              title="Stop current generation"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label={expanded ? 'Collapse execution details' : 'Expand execution details'}
          >
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Live Stage Timeline */}
      {expanded && (
        <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-white/10 space-y-2.5 bg-slate-50/70 dark:bg-[#090F1E]">
          {selectedAgents && selectedAgents.length > 0 && (
            <div className="flex items-start gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
              <Cpu className="w-3 h-3 mt-0.5 shrink-0 text-[#0B57D0] dark:text-[#60A5FA]" />
              <span className="leading-relaxed">
                <strong className="font-semibold text-slate-700 dark:text-slate-300">
                  Agents:
                </strong>{' '}
                {selectedAgents.join(' · ')}
              </span>
            </div>
          )}

          {orderedStageEvents.length === 0 && isRunning ? (
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B57D0]" />
              <span>Initializing real-time execution stream...</span>
            </div>
          ) : (
            <ol className="space-y-1.5">
              {orderedStageEvents.map((evt, idx) => (
                <li
                  key={`${evt.stage}-${idx}`}
                  className="flex items-start gap-2 text-[11px]"
                >
                  <span className="mt-0.5 shrink-0">
                    {evt.status === 'active' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B57D0] dark:text-[#60A5FA]" />
                    ) : evt.status === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : evt.status === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-orange-500" />
                    ) : evt.status === 'skipped' ? (
                      <MinusCircle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`font-medium leading-snug ${
                          evt.status === 'skipped'
                            ? 'text-slate-400 dark:text-slate-500'
                            : evt.status === 'error'
                            ? 'text-orange-700 dark:text-orange-300'
                            : evt.status === 'active'
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {evt.agent && evt.status !== 'skipped' ? (
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            {evt.agent}:{' '}
                          </strong>
                        ) : null}
                        {evt.message}
                      </span>
                    </div>
                    {evt.detail && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate mt-0.5">
                        {evt.detail}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {metrics && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{metrics.modelCallCount} call{metrics.modelCallCount === 1 ? '' : 's'}</span>
              {metrics.totalTokens > 0 && <span>{metrics.totalTokens.toLocaleString()} tok</span>}
              {metrics.validationDurationMs > 0 && (
                <span>validate {formatDuration(metrics.validationDurationMs)}</span>
              )}
              {metrics.contextStats && (
                <span>
                  {metrics.contextStats.filesInspected}/{metrics.contextStats.totalProjectFiles} files
                  {metrics.contextStats.analysisCacheHit ? ' (cached)' : ''}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
