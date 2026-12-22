import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  Layers,
  ListChecks,
  Package,
  Pencil,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AIImplementationPlan, AIPlanStep } from '../../../shared/types/models.ts';

interface ImplementationPlanCardProps {
  planSpec?: AIImplementationPlan;
  fallbackSteps?: string[];
  disabled?: boolean;
  onUpdatePlan?: (next: AIImplementationPlan) => void;
  onStartBuilding?: (plan: AIImplementationPlan, formattedPlanText: string) => void;
}

function buildEffectivePlan(
  planSpec: AIImplementationPlan | undefined,
  fallbackSteps: string[] | undefined
): AIImplementationPlan {
  if (planSpec) return planSpec;
  const steps = (fallbackSteps ?? []).map((title, i) => ({
    id: `step-${i + 1}`,
    title,
    description: title,
    completed: false,
  }));
  return {
    projectAnalysis: 'Plan generated from the current workspace context and prompt.',
    requirements: fallbackSteps ?? [],
    architecture: 'Modular component and service architecture aligned with the project stack.',
    databaseDesign: 'Uses existing data layer unless database schema changes are required.',
    implementationSteps: steps,
    dependencies: [],
    risks: [],
    testingStrategy: 'Run automated validation and verify primary user flows in Live Preview.',
    affectedFiles: [],
    status: 'draft',
  };
}

export function formatPlanForBuildPrompt(plan: AIImplementationPlan): string {
  const lines: string[] = [];
  if (plan.projectAnalysis) lines.push(`PROJECT ANALYSIS:\n${plan.projectAnalysis}`);
  if (plan.requirements.length > 0) {
    lines.push(`REQUIREMENTS:\n${plan.requirements.map((r) => `- ${r}`).join('\n')}`);
  }
  if (plan.architecture) lines.push(`ARCHITECTURE:\n${plan.architecture}`);
  if (plan.databaseDesign) lines.push(`DATABASE DESIGN:\n${plan.databaseDesign}`);
  if (plan.implementationSteps.length > 0) {
    lines.push(
      `IMPLEMENTATION STEPS:\n${plan.implementationSteps
        .map(
          (s, i) =>
            `${i + 1}. ${s.title}${s.description && s.description !== s.title ? ` — ${s.description}` : ''}${
              s.files && s.files.length > 0 ? ` [files: ${s.files.join(', ')}]` : ''
            }`
        )
        .join('\n')}`
    );
  }
  if (plan.dependencies.length > 0) {
    lines.push(`DEPENDENCIES:\n${plan.dependencies.map((d) => `- ${d}`).join('\n')}`);
  }
  if (plan.testingStrategy) lines.push(`TESTING STRATEGY:\n${plan.testingStrategy}`);
  return lines.join('\n\n');
}

export const ImplementationPlanCard: React.FC<ImplementationPlanCardProps> = ({
  planSpec,
  fallbackSteps,
  disabled = false,
  onUpdatePlan,
  onStartBuilding,
}) => {
  const plan = buildEffectivePlan(planSpec, fallbackSteps);
  const [expanded, setExpanded] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [editing, setEditing] = useState(false);

  const [draftAnalysis, setDraftAnalysis] = useState(plan.projectAnalysis);
  const [draftArchitecture, setDraftArchitecture] = useState(plan.architecture);
  const [draftDatabase, setDraftDatabase] = useState(plan.databaseDesign);
  const [draftTesting, setDraftTesting] = useState(plan.testingStrategy);
  const [draftStepsText, setDraftStepsText] = useState(
    plan.implementationSteps.map((s) => s.title).join('\n')
  );

  const completedCount = plan.implementationSteps.filter((s) => s.completed).length;
  const totalSteps = plan.implementationSteps.length;
  const status = plan.status ?? 'draft';

  const startEditing = () => {
    setDraftAnalysis(plan.projectAnalysis);
    setDraftArchitecture(plan.architecture);
    setDraftDatabase(plan.databaseDesign);
    setDraftTesting(plan.testingStrategy);
    setDraftStepsText(plan.implementationSteps.map((s) => s.title).join('\n'));
    setEditing(true);
    setExpanded(true);
  };

  const saveEdit = () => {
    const stepLines = draftStepsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const nextSteps: AIPlanStep[] = stepLines.map((line, i) => {
      const existing = plan.implementationSteps[i];
      return {
        id: existing?.id || `step-${i + 1}`,
        title: line,
        description: existing && existing.title === line ? existing.description : line,
        agent: existing?.agent,
        files: existing?.files,
        completed: existing?.completed ?? false,
      };
    });
    const updated: AIImplementationPlan = {
      ...plan,
      projectAnalysis: draftAnalysis.trim() || plan.projectAnalysis,
      architecture: draftArchitecture.trim() || plan.architecture,
      databaseDesign: draftDatabase.trim() || plan.databaseDesign,
      testingStrategy: draftTesting.trim() || plan.testingStrategy,
      implementationSteps: nextSteps.length > 0 ? nextSteps : plan.implementationSteps,
      status: 'draft',
    };
    onUpdatePlan?.(updated);
    setEditing(false);
  };

  const toggleStepDone = (stepId: string) => {
    if (!onUpdatePlan) return;
    const nextSteps = plan.implementationSteps.map((s) =>
      s.id === stepId ? { ...s, completed: !s.completed } : s
    );
    const allDone = nextSteps.length > 0 && nextSteps.every((s) => s.completed);
    onUpdatePlan({
      ...plan,
      implementationSteps: nextSteps,
      status: allDone ? 'completed' : status,
    });
  };

  const handleApprove = () => {
    onUpdatePlan?.({ ...plan, status: 'approved' });
  };

  const handleBuild = () => {
    const approved: AIImplementationPlan = { ...plan, status: 'building' };
    onUpdatePlan?.(approved);
    onStartBuilding?.(approved, formatPlanForBuildPrompt(approved));
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-[#0B1221] border-b border-slate-200/80 dark:border-white/10">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 text-left focus:outline-none"
        >
          <ListChecks className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Implementation Plan
              </span>
              <span
                className={`text-[10px] font-semibold capitalize ${
                  status === 'approved' || status === 'completed'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : status === 'building'
                    ? 'text-[#0B57D0] dark:text-[#60A5FA]'
                    : 'text-orange-600 dark:text-orange-400'
                }`}
              >
                <span aria-hidden="true">· </span>
                {status === 'approved'
                  ? 'Approved'
                  : status === 'building'
                  ? 'Building'
                  : status === 'completed'
                  ? 'Completed'
                  : 'Draft'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {completedCount}/{totalSteps} steps completed
              {plan.affectedFiles.length > 0 ? ` · ${plan.affectedFiles.length} files` : ''}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label={expanded ? 'Collapse plan' : 'Expand plan'}
        >
          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="p-3.5 space-y-3">
          {editing ? (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Implementation Steps (one per line)
                </label>
                <textarea
                  value={draftStepsText}
                  onChange={(e) => setDraftStepsText(e.target.value)}
                  rows={5}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080F1E] px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Project Analysis
                </label>
                <textarea
                  value={draftAnalysis}
                  onChange={(e) => setDraftAnalysis(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080F1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Architecture
                </label>
                <textarea
                  value={draftArchitecture}
                  onChange={(e) => setDraftArchitecture(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080F1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Database Design
                </label>
                <textarea
                  value={draftDatabase}
                  onChange={(e) => setDraftDatabase(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080F1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Testing Strategy
                </label>
                <textarea
                  value={draftTesting}
                  onChange={(e) => setDraftTesting(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080F1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveEdit}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save Plan
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Implementation Steps Checklist */}
              {totalSteps > 0 && (
                <ol className="space-y-2">
                  {plan.implementationSteps.map((step, idx) => (
                    <li
                      key={step.id}
                      className="flex items-start gap-2.5 text-xs pb-2 border-b border-slate-100 dark:border-white/5 last:border-b-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => toggleStepDone(step.id)}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          step.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-white/25 hover:border-[#0B57D0]'
                        }`}
                        aria-label={`Mark step ${idx + 1} ${step.completed ? 'pending' : 'completed'}`}
                      >
                        {step.completed && <Check className="w-3 h-3" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`font-semibold leading-snug ${
                              step.completed
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            <span className="font-mono text-[10px] text-orange-500 mr-1.5 tabular-nums">
                              0{idx + 1}
                            </span>
                            {step.title}
                          </span>
                          {step.agent && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {step.agent}
                            </span>
                          )}
                        </div>
                        {step.description && step.description !== step.title && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                            {step.description}
                          </p>
                        )}
                        {step.files && step.files.length > 0 && (
                          <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            <FileCode2 className="w-3 h-3 shrink-0 text-[#0B57D0]" />
                            <span className="truncate">{step.files.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              {/* Toggleable Technical Specification Sections */}
              {planSpec && (
                <div className="pt-1 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0B57D0] dark:hover:text-[#60A5FA]"
                  >
                    {showDetails ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {showDetails ? 'Hide technical blueprint' : 'View architecture, database, risks & testing'}
                    </span>
                  </button>

                  {showDetails && (
                    <div className="mt-2.5 space-y-2.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <div className="pb-2 border-b border-slate-100 dark:border-white/5 space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <Layers className="w-3 h-3 text-[#0B57D0]" />
                          Project Analysis &amp; Architecture
                        </div>
                        <p className="leading-relaxed">{plan.projectAnalysis}</p>
                        <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                          {plan.architecture}
                        </p>
                      </div>

                      {plan.requirements.length > 0 && (
                        <div className="pb-2 border-b border-slate-100 dark:border-white/5 space-y-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Requirements
                          </div>
                          <ul className="space-y-0.5 list-disc list-inside text-slate-600 dark:text-slate-400">
                            {plan.requirements.map((req, i) => (
                              <li key={i}>{req}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="pb-2 border-b border-slate-100 dark:border-white/5 space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <Database className="w-3 h-3 text-orange-500" />
                          Database Design
                        </div>
                        <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                          {plan.databaseDesign}
                        </p>
                      </div>

                      {plan.dependencies.length > 0 && (
                        <div className="pb-2 border-b border-slate-100 dark:border-white/5 space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            <Package className="w-3 h-3 text-[#0B57D0]" />
                            Dependencies
                          </div>
                          <p className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                            {plan.dependencies.join(', ')}
                          </p>
                        </div>
                      )}

                      {plan.risks.length > 0 && (
                        <div className="pb-2 border-b border-slate-100 dark:border-white/5 space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            Risks &amp; Mitigations
                          </div>
                          <ul className="space-y-0.5 list-disc list-inside text-slate-600 dark:text-slate-400">
                            {plan.risks.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          Testing Strategy
                        </div>
                        <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                          {plan.testingStrategy}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Action Bar: Edit / Approve / Start Building */}
              {(onUpdatePlan || onStartBuilding) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/80 dark:border-white/10">
                  <div className="flex items-center gap-1.5">
                    {onUpdatePlan && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={startEditing}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11192E] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}

                    {onUpdatePlan && status === 'draft' && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={handleApprove}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                    )}
                  </div>

                  {onStartBuilding && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={handleBuild}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-700 text-white text-[11px] font-semibold disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>
                        {status === 'building'
                          ? 'Rebuild Plan'
                          : status === 'completed'
                          ? 'Run Again'
                          : 'Start Building'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
