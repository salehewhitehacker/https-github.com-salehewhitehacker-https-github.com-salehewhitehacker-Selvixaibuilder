import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AutonomousIntelligenceSnapshot,
  GeneratedFile,
  ProjectCheckpointSummary,
  ProjectMemoryDTO,
} from '../../../shared/types/models.ts';
import {
  createProjectCheckpointApi,
  fetchProjectCheckpointsApi,
  fetchProjectMemoryApi,
  restoreProjectCheckpointApi,
  runProjectAuditApi,
  updateRequirementStatusApi,
  type ProjectAuditResponseDTO,
} from '../../services/platformApi.ts';

interface AutonomousInsightsDrawerProps {
  open: boolean;
  projectId: string;
  projectName: string;
  files: Record<string, GeneratedFile>;
  latestSnapshot: AutonomousIntelligenceSnapshot | null;
  onClose: () => void;
  onRestoreFiles: (
    files: Record<string, GeneratedFile>,
    label: string
  ) => void;
}

type DrawerTab = 'memory' | 'scope' | 'quality' | 'security' | 'checkpoints';

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
}

function severityClass(sev: 'critical' | 'high' | 'medium' | 'low'): string {
  if (sev === 'critical') return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
  if (sev === 'high') return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800';
  if (sev === 'medium') return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  return 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export const AutonomousInsightsDrawer: React.FC<AutonomousInsightsDrawerProps> = ({
  open,
  projectId,
  projectName,
  files,
  latestSnapshot,
  onClose,
  onRestoreFiles,
}) => {
  const [tab, setTab] = useState<DrawerTab>('quality');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [memory, setMemory] = useState<ProjectMemoryDTO | null>(null);
  const [audit, setAudit] = useState<ProjectAuditResponseDTO | null>(null);
  const [checkpoints, setCheckpoints] = useState<ProjectCheckpointSummary[]>([]);

  const filesArray = useCallback(
    () => Object.values(files).map((f) => ({ path: f.path, content: f.content })),
    [files]
  );

  const refreshData = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const [mem, chks] = await Promise.all([
        fetchProjectMemoryApi(projectId),
        fetchProjectCheckpointsApi(projectId),
      ]);
      setMemory(mem);
      setCheckpoints(chks);
      if (Object.keys(files).length > 0) {
        const res = await runProjectAuditApi({
          projectId,
          files: filesArray(),
        });
        setAudit(res);
        if (res.memory) setMemory(res.memory);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load project intelligence.');
    } finally {
      setLoading(false);
    }
  }, [projectId, files, filesArray]);

  useEffect(() => {
    if (open) {
      void refreshData();
    }
  }, [open, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRunAudit = async () => {
    setBusyAction('audit');
    setError(null);
    setNotice(null);
    try {
      const res = await runProjectAuditApi({
        projectId,
        files: filesArray(),
      });
      setAudit(res);
      if (res.memory) setMemory(res.memory);
      setNotice('Live audit completed against current workspace files.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audit failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBackup = async () => {
    setBusyAction('backup');
    setError(null);
    setNotice(null);
    try {
      const created = await createProjectCheckpointApi({
        projectId,
        label: `Manual Backup — ${new Date().toLocaleTimeString()}`,
        files: filesArray(),
      });
      setCheckpoints((prev) => [created, ...prev]);
      setNotice(`Backup saved (${created.filesCount} files).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save backup.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async (chk: ProjectCheckpointSummary) => {
    setBusyAction(chk.id);
    setError(null);
    setNotice(null);
    try {
      const res = await restoreProjectCheckpointApi({
        projectId,
        checkpointId: chk.id,
        currentFiles: filesArray(),
      });
      onRestoreFiles(res.files, `Restored: ${chk.label}`);
      if (res.safetyBackup) {
        setCheckpoints((prev) => [res.safetyBackup!, ...prev]);
      }
      setNotice(`Restored "${chk.label}". A pre-restore safety backup was saved automatically.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleRequirement = async (
    requirementId: string,
    current: 'implemented' | 'partial' | 'pending'
  ) => {
    const next = current === 'implemented' ? 'pending' : 'implemented';
    try {
      const updated = await updateRequirementStatusApi({
        projectId,
        requirementId,
        status: next,
      });
      if (updated) {
        setMemory(updated);
        setAudit((prev) =>
          prev ? { ...prev, requirementsChecklist: updated.requirementsChecklist } : prev
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update requirement.');
    }
  };

  if (!open) return null;

  const activeSecurity = audit?.securityAudit ?? latestSnapshot?.securityAudit ?? null;
  const activeQuality = audit?.qualityAudit ?? latestSnapshot?.qualityAudit ?? null;
  const activeBrowser = audit?.browserCheck ?? latestSnapshot?.browserCheck ?? null;
  const activeChecklist =
    memory?.requirementsChecklist ??
    audit?.requirementsChecklist ??
    latestSnapshot?.requirementsChecklist ??
    [];
  const activeDesign = audit?.designSystem ?? memory?.designSystem ?? latestSnapshot?.designSystem ?? null;
  const activeCompletion = audit?.completionReport ?? latestSnapshot?.completionReport ?? null;
  const activeApprovals = audit?.approvalsRequired ?? latestSnapshot?.approvalsRequired ?? [];
  const activeRouting = audit?.modelRouting ?? latestSnapshot?.modelRouting ?? [];

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ReactNode }> = [
    { id: 'quality', label: 'Quality', icon: <Gauge className="w-3.5 h-3.5" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'scope', label: 'Scope', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'memory', label: 'Memory', icon: <Brain className="w-3.5 h-3.5" /> },
    { id: 'checkpoints', label: 'Backups', icon: <History className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
      <div className="flex flex-col w-full max-w-lg h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#071B49] dark:text-white truncate">
              Autonomous Intelligence
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {projectName} · {Object.keys(files).length} workspace file(s)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRunAudit}
              disabled={loading || busyAction === 'audit'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              {busyAction === 'audit' || loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              Audit
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Autonomous Intelligence panel"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-[#1455D9] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Notices */}
        {(error || notice || activeApprovals.length > 0) && (
          <div className="px-4 pt-3 space-y-2">
            {error && (
              <div className="text-xs px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="text-xs px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                {notice}
              </div>
            )}
            {activeApprovals.map((ap) => (
              <div
                key={ap.type}
                className="flex items-start gap-2 text-xs px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">{ap.title}</div>
                  <div className="text-[11px] opacity-90">{ap.reason}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {loading && !audit && !memory ? (
            <div className="flex items-center justify-center py-12 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Inspecting project state…
            </div>
          ) : null}

          {/* QUALITY TAB */}
          {tab === 'quality' && activeQuality && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                    Overall Quality Score
                  </div>
                  <div className={`text-2xl font-extrabold tabular-nums ${scoreTone(activeQuality.overallScore)}`}>
                    {activeQuality.overallScore}/100 ({activeQuality.grade})
                  </div>
                </div>
                {activeCompletion && (
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Deployment Readiness</div>
                    <div
                      className={`text-xs font-bold ${
                        activeCompletion.readyForProduction
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {activeCompletion.readyForProduction ? 'Ready' : 'Action Needed'}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {activeQuality.categories.map((cat) => (
                  <div
                    key={cat.category}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-900 dark:text-white">{cat.label}</span>
                      <span className={`font-bold tabular-nums ${scoreTone(cat.score)}`}>
                        {cat.score}/100
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{cat.evidence}</div>
                    {cat.recommendations.length > 0 && (
                      <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                        {cat.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {activeBrowser && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Route &amp; Browser Verification
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeBrowser.statusNote}
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1">
                    Pages: {activeBrowser.pagesDetected.length} · Routes: {activeBrowser.routesDetected.length} · Links checked: {activeBrowser.internalLinksChecked} · Broken: {activeBrowser.brokenInternalLinks.length} · Forms: {activeBrowser.formsDetected}
                  </div>
                </div>
              )}

              {activeRouting.length > 0 && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">Model Routing</div>
                  <div className="grid grid-cols-2 gap-2">
                    {activeRouting.map((r) => (
                      <div key={r.role} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500">{r.role}</div>
                        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          {r.assignedLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECURITY TAB */}
          {tab === 'security' && activeSecurity && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                <div className="flex items-center gap-2">
                  {activeSecurity.blocksDeploy ? (
                    <ShieldAlert className="w-5 h-5 text-rose-600" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  )}
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {activeSecurity.blocksDeploy
                        ? 'Deploy Gate: Blocked'
                        : 'Deploy Gate: Allowed'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Scanned {activeSecurity.scannedFiles} file(s) · Score {activeSecurity.score}/100
                    </div>
                  </div>
                </div>
                <div className="text-right text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                  C:{activeSecurity.counts.critical} H:{activeSecurity.counts.high} M:{activeSecurity.counts.medium} L:{activeSecurity.counts.low}
                </div>
              </div>

              {activeSecurity.findings.length === 0 ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                  No static security issues detected in current workspace files.
                </div>
              ) : (
                <div className="space-y-2">
                  {activeSecurity.findings.map((f) => (
                    <div key={f.id} className={`p-3 rounded-xl border ${severityClass(f.severity)}`}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold uppercase text-[10px]">{f.severity} · {f.category}</span>
                        <span className="font-mono text-[10px] truncate">{f.file}{f.line ? `:${f.line}` : ''}</span>
                      </div>
                      <div className="font-semibold">{f.message}</div>
                      <div className="text-[11px] opacity-90 mt-1">{f.remediation}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SCOPE TAB */}
          {tab === 'scope' && (
            <div className="space-y-4">
              {activeChecklist.length === 0 ? (
                <div className="p-4 text-slate-500">Run an audit or AI build to generate a verified scope checklist.</div>
              ) : (
                <div className="space-y-2">
                  {activeChecklist.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleToggleRequirement(item.id, item.status)}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              item.status === 'implemented'
                                ? 'text-emerald-600'
                                : item.status === 'partial'
                                ? 'text-amber-500'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          <span className="font-semibold text-slate-900 dark:text-white">{item.label}</span>
                        </div>
                        <span className="text-[10px] uppercase font-semibold text-slate-500">
                          {item.status}
                        </span>
                      </div>
                      {item.evidenceFiles.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-500 mt-1 pl-6 truncate">
                          {item.evidenceFiles.join(', ')}
                        </div>
                      )}
                      {item.notes && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 pl-6">
                          {item.notes}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {activeCompletion && activeCompletion.knownLimitations.length > 0 && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">Known Limitations</div>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {activeCompletion.knownLimitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* MEMORY TAB */}
          {tab === 'memory' && (
            <div className="space-y-4">
              {memory ? (
                <>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                      Architecture &amp; Stack
                    </div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {memory.architectureSummary}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-500">AI Runs</div>
                      <div className="text-base font-bold tabular-nums">{memory.resourceSummary.totalRuns}</div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-500">Tokens Used</div>
                      <div className="text-base font-bold tabular-nums">
                        {memory.resourceSummary.totalTokens.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-500">Est. AI Cost</div>
                      <div className="text-base font-bold tabular-nums">
                        ${memory.resourceSummary.totalEstimatedCostUsd.toFixed(4)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-500">Auto-Healed</div>
                      <div className="text-base font-bold tabular-nums">{memory.resourceSummary.totalRetries}</div>
                    </div>
                  </div>

                  {activeDesign && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Design System — {activeDesign.industry}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {activeDesign.typography.headingFont} · {activeDesign.layoutStyle}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        {Object.entries(activeDesign.colors).map(([k, hex]) => (
                          <div key={k} className="flex items-center gap-1 text-[10px] font-mono">
                            <span
                              className="w-3 h-3 rounded border border-slate-300"
                              style={{ backgroundColor: hex }}
                            />
                            {k}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {memory.knownBugs.filter((b) => b.status === 'open').length > 0 && (
                    <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 space-y-1">
                      <div className="font-semibold text-rose-700 dark:text-rose-300">Open Known Bugs</div>
                      {memory.knownBugs
                        .filter((b) => b.status === 'open')
                        .map((b) => (
                          <div key={b.id} className="text-[11px] text-rose-800 dark:text-rose-200">
                            • {b.summary}
                          </div>
                        ))}
                    </div>
                  )}

                  {memory.implementationDecisions.length > 0 && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-white">Prior Decisions</div>
                      {memory.implementationDecisions.slice(-6).map((d, i) => (
                        <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300">• {d}</div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="p-4 text-slate-500">
                  No saved project memory yet. Click <strong>Audit</strong> or run an AI build to initialize persistent memory.
                </div>
              )}
            </div>
          )}

          {/* CHECKPOINTS TAB */}
          {tab === 'checkpoints' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleCreateBackup}
                disabled={busyAction === 'backup' || Object.keys(files).length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1455D9] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {busyAction === 'backup' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Create Safety Backup
              </button>

              {checkpoints.length === 0 ? (
                <div className="p-4 text-slate-500 text-center">
                  No server-side checkpoints yet. Automatic checkpoints save on every AI build.
                </div>
              ) : (
                checkpoints.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {chk.label}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {chk.source} · {chk.summary} · {new Date(chk.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction === chk.id}
                        onClick={() => handleRestore(chk)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 disabled:opacity-50"
                      >
                        {busyAction === chk.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3 h-3" />
                        )}
                        Restore
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
