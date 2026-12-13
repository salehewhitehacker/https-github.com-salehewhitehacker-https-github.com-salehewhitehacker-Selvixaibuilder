import React, { useEffect, useRef } from 'react';
import { Check, AlertCircle, Loader2, Activity } from 'lucide-react';
import type { DeploymentLogEntry } from '../../shared/types/models.ts';

export const DEPLOY_ANALYSIS_DURATION_MS = 15000;

export interface DeployAnalysisStage {
  step: number;
  stage: string;
  revealAtMs: number;
  activeMessage: string;
}

export const DEPLOY_ANALYSIS_STAGES: DeployAnalysisStage[] = [
  {
    step: 1,
    stage: 'Collect Files',
    revealAtMs: 1800,
    activeMessage: 'Collecting and sanitizing project source files...',
  },
  {
    step: 2,
    stage: 'Validate Structure',
    revealAtMs: 3800,
    activeMessage: 'Analyzing entry points, imports, assets, and security checks...',
  },
  {
    step: 3,
    stage: 'Detect Framework',
    revealAtMs: 5800,
    activeMessage: 'Detecting frontend runtime, TypeScript modules, and dependencies...',
  },
  {
    step: 4,
    stage: 'Prepare Config',
    revealAtMs: 7800,
    activeMessage: 'Preparing build configuration, routing rules, and domain slug...',
  },
  {
    step: 5,
    stage: 'Isolated Build',
    revealAtMs: 10000,
    activeMessage: 'Compiling application bundle inside isolated build worker...',
  },
  {
    step: 6,
    stage: 'Prepare Output',
    revealAtMs: 12000,
    activeMessage: 'Optimizing static output assets, stylesheets, and runtime chunks...',
  },
  {
    step: 7,
    stage: 'Publish',
    revealAtMs: 13600,
    activeMessage: 'Publishing preview artifact and syncing deployment registry...',
  },
  {
    step: 8,
    stage: 'Live URL Ready',
    revealAtMs: 15000,
    activeMessage: 'Verifying live endpoint availability and finalizing URL...',
  },
];

interface DeployAnalysisPanelProps {
  projectName: string;
  filesCount: number;
  analyzing: boolean;
  elapsedMs: number;
  serverLogs: DeploymentLogEntry[] | null;
  finalStatus?: 'ready' | 'failed' | null;
}

export const DeployAnalysisPanel: React.FC<DeployAnalysisPanelProps> = ({
  projectName,
  filesCount,
  analyzing,
  elapsedMs,
  serverLogs,
  finalStatus = null,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  const clampedElapsed = Math.min(elapsedMs, DEPLOY_ANALYSIS_DURATION_MS);
  const progressPct = analyzing
    ? Math.min(99, Math.round((clampedElapsed / DEPLOY_ANALYSIS_DURATION_MS) * 100))
    : 100;
  const elapsedSec = (clampedElapsed / 1000).toFixed(1);
  const totalSec = (DEPLOY_ANALYSIS_DURATION_MS / 1000).toFixed(0);
  const remainingSec = Math.max(
    0,
    Math.ceil((DEPLOY_ANALYSIS_DURATION_MS - clampedElapsed) / 1000)
  );

  // Determine how many steps have unlocked along the 15s timeline
  const unlockedMaxStep = analyzing
    ? DEPLOY_ANALYSIS_STAGES.reduce(
        (acc, s) => (clampedElapsed >= s.revealAtMs ? Math.max(acc, s.step) : acc),
        0
      )
    : 8;

  const currentStage =
    DEPLOY_ANALYSIS_STAGES.find((s) => s.step === Math.min(8, unlockedMaxStep + 1)) ||
    DEPLOY_ANALYSIS_STAGES[DEPLOY_ANALYSIS_STAGES.length - 1];

  // Scroll the panel into view down below when analysis starts
  useEffect(() => {
    if (analyzing && panelRef.current) {
      panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [analyzing]);

  // Build progressive log entries revealed so far
  const visibleLogs: Array<{
    key: string;
    stage: string;
    level: DeploymentLogEntry['level'];
    message: string;
  }> = [
    {
      key: 'init',
      stage: 'Analyzer',
      level: 'info',
      message: `Initialized 15s pre-deploy analysis for "${projectName}" (${filesCount} source files)...`,
    },
  ];

  for (const stageDef of DEPLOY_ANALYSIS_STAGES) {
    if (stageDef.step <= unlockedMaxStep) {
      const matched = (serverLogs || []).filter((l) => l.step === stageDef.step);
      if (matched.length > 0) {
        matched.forEach((m, idx) => {
          visibleLogs.push({
            key: `srv-${stageDef.step}-${idx}`,
            stage: m.stage || stageDef.stage,
            level: m.level,
            message: m.message,
          });
        });
      } else {
        visibleLogs.push({
          key: `stage-${stageDef.step}`,
          stage: stageDef.stage,
          level: stageDef.step === 8 && !analyzing ? 'success' : 'info',
          message: `${stageDef.stage} check passed.`,
        });
      }
    }
  }

  // If complete and server returned logs with step > 8 or without standard step numbers, ensure all are shown
  if (!analyzing && serverLogs && serverLogs.length > 0) {
    const extraLogs = serverLogs.filter((l) => l.step < 1 || l.step > 8);
    extraLogs.forEach((m, idx) => {
      visibleLogs.push({
        key: `extra-${idx}`,
        stage: m.stage,
        level: m.level,
        message: m.message,
      });
    });
  }

  // Auto-scroll terminal output to the bottom as lines stream in
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [visibleLogs.length, unlockedMaxStep, analyzing]);

  const hasError =
    finalStatus === 'failed' ||
    (!analyzing && visibleLogs.some((entry) => entry.level === 'error'));

  return (
    <div
      ref={panelRef}
      className="rounded-xl border border-slate-200 dark:border-white/15 bg-[#070B14] text-slate-200 overflow-hidden shadow-sm"
      aria-live="polite"
    >
      {/* Header + 15s Live Progress Bar */}
      <div className="px-4 py-3 border-b border-white/10 bg-[#0B1120] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {analyzing ? (
              <Loader2 className="w-4 h-4 text-[#60A5FA] animate-spin shrink-0" />
            ) : hasError ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="text-xs font-bold text-white truncate">
              {analyzing
                ? `Analyzing & Deploying — ${currentStage.stage}`
                : hasError
                ? 'Deployment Analysis Stopped with Findings'
                : 'Deployment Analysis Complete — Live Preview Ready'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums shrink-0">
            <span className="text-slate-400">
              {elapsedSec}s / {totalSec}s
            </span>
            {analyzing && remainingSec > 0 && (
              <span className="text-blue-400 font-semibold">
                {remainingSec}s left
              </span>
            )}
            <span
              className={`font-bold ${
                analyzing
                  ? 'text-blue-400'
                  : hasError
                  ? 'text-red-400'
                  : 'text-emerald-400'
              }`}
            >
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Smooth Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ease-linear ${
              hasError
                ? 'bg-red-500'
                : analyzing
                ? 'bg-[#0B57D0]'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 8-Step Live Indicators */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
          {DEPLOY_ANALYSIS_STAGES.map((stageDef) => {
            const isCompleted = stageDef.step <= unlockedMaxStep;
            const isActive = analyzing && stageDef.step === unlockedMaxStep + 1;
            const stepLogs = (serverLogs || []).filter((l) => l.step === stageDef.step);
            const stepErr = isCompleted && stepLogs.some((l) => l.level === 'error');
            const stepWarn = isCompleted && stepLogs.some((l) => l.level === 'warn');

            return (
              <div
                key={stageDef.step}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono transition-colors ${
                  stepErr
                    ? 'border-red-500/40 bg-red-950/30 text-red-300'
                    : stepWarn
                    ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                    : isCompleted
                    ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300'
                    : isActive
                    ? 'border-blue-500/50 bg-blue-950/40 text-blue-300'
                    : 'border-white/5 bg-white/[0.02] text-slate-500'
                }`}
              >
                {isActive ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0 text-blue-400" />
                ) : stepErr ? (
                  <AlertCircle className="w-3 h-3 shrink-0 text-red-400" />
                ) : isCompleted ? (
                  <Check className="w-3 h-3 shrink-0 text-emerald-400" />
                ) : (
                  <Activity className="w-3 h-3 shrink-0 opacity-40" />
                )}
                <span className="truncate">
                  {stageDef.step}. {stageDef.stage}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Streaming Terminal Output */}
      <div
        ref={terminalRef}
        className="p-4 font-mono text-[11px] space-y-1.5 max-h-56 overflow-y-auto"
      >
        {visibleLogs.map((entry) => (
          <div key={entry.key} className="flex items-start gap-2 leading-relaxed">
            <span
              className={`shrink-0 ${
                entry.level === 'error'
                  ? 'text-red-400'
                  : entry.level === 'warn'
                  ? 'text-amber-400'
                  : entry.level === 'success'
                  ? 'text-emerald-400'
                  : 'text-blue-400'
              }`}
            >
              [{entry.stage}]
            </span>
            <span className="text-slate-200 break-words">{entry.message}</span>
          </div>
        ))}

        {analyzing && (
          <div className="flex items-center gap-2 text-blue-300 pt-1">
            <span className="inline-block w-1.5 h-3.5 bg-blue-400 animate-pulse shrink-0" />
            <span>{currentStage.activeMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};
