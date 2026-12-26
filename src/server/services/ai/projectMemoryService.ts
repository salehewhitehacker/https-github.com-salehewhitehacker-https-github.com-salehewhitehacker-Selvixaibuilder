import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { projectCheckpoints, projectMemories } from '../../../db/schema.ts';
import type {
  BuildHistoryEntry,
  DesignSystemProfile,
  GeneratedFile,
  KnownBugEntry,
  ProjectCheckpointSummary,
  ProjectMemoryDTO,
  ProjectResourceSummary,
  RequirementChecklistItem,
} from '../../../shared/types/models.ts';

function asArray<T>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function asObject<T>(val: unknown, fallback: T): T {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as T) : fallback;
}

const DEFAULT_RESOURCES: ProjectResourceSummary = {
  totalRuns: 0,
  totalTokens: 0,
  totalEstimatedCostUsd: 0,
  totalRetries: 0,
  avgBuildDurationMs: 0,
  totalStorageBytes: 0,
  lastUpdatedAt: new Date(0).toISOString(),
};

function rowToMemoryDTO(row: typeof projectMemories.$inferSelect): ProjectMemoryDTO {
  return {
    projectId: row.projectId,
    ownerUid: row.ownerUid,
    architectureSummary: row.architectureSummary,
    techStack: row.techStack,
    fileStructure: asArray<string>(row.fileStructureJson),
    designSystem: (row.designSystemJson as DesignSystemProfile | null) ?? null,
    implementationDecisions: asArray<string>(row.implementationDecisionsJson),
    completedFeatures: asArray<string>(row.completedFeaturesJson),
    pendingFeatures: asArray<string>(row.pendingFeaturesJson),
    requirementsChecklist: asArray<RequirementChecklistItem>(row.requirementsChecklistJson),
    knownBugs: asArray<KnownBugEntry>(row.knownBugsJson),
    userRequirements: asArray<string>(row.userRequirementsJson),
    buildHistory: asArray<BuildHistoryEntry>(row.buildHistoryJson),
    resourceSummary: asObject<ProjectResourceSummary>(row.resourceSummaryJson, DEFAULT_RESOURCES),
    lastInspectedAt: row.lastInspectedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getProjectMemory(
  projectId: string,
  ownerUid: string
): Promise<ProjectMemoryDTO | null> {
  if (!projectId || !ownerUid) return null;
  try {
    return await withRlsContext(ownerUid, 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(projectMemories)
        .where(and(eq(projectMemories.projectId, projectId), eq(projectMemories.ownerUid, ownerUid)))
        .limit(1);
      return rows[0] ? rowToMemoryDTO(rows[0]) : null;
    });
  } catch (err) {
    console.warn('[ProjectMemory] Failed to read memory:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function reconcileAndPersistProjectMemory(params: {
  projectId: string;
  ownerUid: string;
  techStack: string;
  files: Array<{ path: string; content: string }>;
  designSystem?: DesignSystemProfile | null;
  checklist: RequirementChecklistItem[];
  newDecision?: string;
  userRequirement?: string;
  buildEntry?: BuildHistoryEntry;
  openBug?: Omit<KnownBugEntry, 'id' | 'firstSeenAt' | 'lastSeenAt' | 'status'>;
  resolvedBugSummary?: string;
}): Promise<ProjectMemoryDTO | null> {
  if (!params.projectId || !params.ownerUid) return null;
  try {
    const existing = await getProjectMemory(params.projectId, params.ownerUid);
    const nowIso = new Date().toISOString();
    const sortedPaths = params.files.map((f) => f.path).sort();
    const totalStorageBytes = params.files.reduce((sum, f) => sum + (f.content?.length ?? 0), 0);

    const entryFiles = sortedPaths
      .filter((p) => /(^|\/)(index\.html|App\.tsx|main\.tsx|server\.ts|app\.py|main\.py)$/i.test(p))
      .slice(0, 8);
    const topDirs = Array.from(
      new Set(sortedPaths.map((p) => p.split('/')[0]).filter(Boolean))
    ).slice(0, 12);

    const architectureSummary = `Stack: ${params.techStack} | ${sortedPaths.length} file(s) | Entry: ${
      entryFiles.join(', ') || 'none'
    } | Top folders: ${topDirs.join(', ') || 'root'}`;

    const decisions = [...(existing?.implementationDecisions ?? [])];
    if (params.newDecision && params.newDecision.trim()) {
      const d = params.newDecision.trim().slice(0, 220);
      if (!decisions.includes(d)) decisions.push(d);
    }

    const userReqs = [...(existing?.userRequirements ?? [])];
    if (params.userRequirement && params.userRequirement.trim()) {
      const r = params.userRequirement.trim().slice(0, 200);
      if (!userReqs.includes(r)) userReqs.push(r);
    }

    const history = [...(existing?.buildHistory ?? [])];
    if (params.buildEntry) {
      history.unshift(params.buildEntry);
    }

    const bugs = [...(existing?.knownBugs ?? [])];
    if (params.openBug) {
      const existingBug = bugs.find(
        (b) => b.status === 'open' && b.summary.toLowerCase() === params.openBug!.summary.toLowerCase()
      );
      if (existingBug) {
        existingBug.lastSeenAt = nowIso;
        existingBug.affectedFiles = Array.from(
          new Set([...existingBug.affectedFiles, ...params.openBug.affectedFiles])
        ).slice(0, 10);
      } else {
        bugs.unshift({
          id: `bug_${crypto.randomBytes(4).toString('hex')}`,
          summary: params.openBug.summary.slice(0, 260),
          affectedFiles: params.openBug.affectedFiles.slice(0, 10),
          source: params.openBug.source,
          status: 'open',
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
        });
      }
    }
    if (params.resolvedBugSummary) {
      for (const b of bugs) {
        if (b.status === 'open' && params.resolvedBugSummary.includes(b.summary.slice(0, 40))) {
          b.status = 'resolved';
          b.lastSeenAt = nowIso;
        }
      }
    }

    // Recompute resource summary strictly from actual tracked metrics
    const prevRes = existing?.resourceSummary ?? DEFAULT_RESOURCES;
    const totalRuns = prevRes.totalRuns + (params.buildEntry ? 1 : 0);
    const totalTokens = prevRes.totalTokens + (params.buildEntry?.tokensUsed ?? 0);
    const totalEstimatedCostUsd = Number(
      (prevRes.totalEstimatedCostUsd + (params.buildEntry?.estimatedCostUsd ?? 0)).toFixed(6)
    );
    const totalDurationAll =
      prevRes.avgBuildDurationMs * prevRes.totalRuns + (params.buildEntry?.durationMs ?? 0);
    const resourceSummary: ProjectResourceSummary = {
      totalRuns,
      totalTokens,
      totalEstimatedCostUsd,
      totalRetries: prevRes.totalRetries + (params.buildEntry?.autoHealed ? 1 : 0),
      avgBuildDurationMs: totalRuns > 0 ? Math.round(totalDurationAll / totalRuns) : 0,
      totalStorageBytes,
      lastUpdatedAt: nowIso,
    };

    const completedFeatures = params.checklist
      .filter((i) => i.status === 'implemented')
      .map((i) => i.label);
    const pendingFeatures = params.checklist
      .filter((i) => i.status !== 'implemented')
      .map((i) => i.label);

    const payload = {
      projectId: params.projectId,
      ownerUid: params.ownerUid,
      architectureSummary,
      techStack: params.techStack,
      fileStructureJson: sortedPaths.slice(0, 200),
      designSystemJson: (params.designSystem ?? existing?.designSystem ?? null) as Record<string, unknown> | null,
      implementationDecisionsJson: decisions.slice(-25),
      completedFeaturesJson: completedFeatures.slice(0, 40),
      pendingFeaturesJson: pendingFeatures.slice(0, 40),
      requirementsChecklistJson: params.checklist as unknown as Array<Record<string, unknown>>,
      knownBugsJson: bugs.slice(0, 30) as unknown as Array<Record<string, unknown>>,
      userRequirementsJson: userReqs.slice(-25),
      buildHistoryJson: history.slice(0, 25) as unknown as Array<Record<string, unknown>>,
      resourceSummaryJson: resourceSummary as unknown as Record<string, unknown>,
      lastInspectedAt: new Date(),
      updatedAt: new Date(),
    };

    return await withRlsContext(params.ownerUid, 'system_auth', async (tx) => {
      const [saved] = await tx
        .insert(projectMemories)
        .values(payload)
        .onConflictDoUpdate({
          target: projectMemories.projectId,
          set: {
            architectureSummary: payload.architectureSummary,
            techStack: payload.techStack,
            fileStructureJson: payload.fileStructureJson,
            designSystemJson: payload.designSystemJson,
            implementationDecisionsJson: payload.implementationDecisionsJson,
            completedFeaturesJson: payload.completedFeaturesJson,
            pendingFeaturesJson: payload.pendingFeaturesJson,
            requirementsChecklistJson: payload.requirementsChecklistJson,
            knownBugsJson: payload.knownBugsJson,
            userRequirementsJson: payload.userRequirementsJson,
            buildHistoryJson: payload.buildHistoryJson,
            resourceSummaryJson: payload.resourceSummaryJson,
            lastInspectedAt: payload.lastInspectedAt,
            updatedAt: payload.updatedAt,
          },
        })
        .returning();
      return rowToMemoryDTO(saved);
    });
  } catch (err) {
    console.warn('[ProjectMemory] Failed to persist memory:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function updateRequirementStatus(params: {
  projectId: string;
  ownerUid: string;
  requirementId: string;
  status: 'implemented' | 'partial' | 'pending';
}): Promise<ProjectMemoryDTO | null> {
  const existing = await getProjectMemory(params.projectId, params.ownerUid);
  if (!existing) return null;
  const nextChecklist = existing.requirementsChecklist.map((item) =>
    item.id === params.requirementId ? { ...item, status: params.status } : item
  );
  const completedFeatures = nextChecklist
    .filter((i) => i.status === 'implemented')
    .map((i) => i.label);
  const pendingFeatures = nextChecklist
    .filter((i) => i.status !== 'implemented')
    .map((i) => i.label);

  return withRlsContext(params.ownerUid, 'system_auth', async (tx) => {
    const [updated] = await tx
      .update(projectMemories)
      .set({
        requirementsChecklistJson: nextChecklist as unknown as Array<Record<string, unknown>>,
        completedFeaturesJson: completedFeatures,
        pendingFeaturesJson: pendingFeatures,
        updatedAt: new Date(),
      })
      .where(and(eq(projectMemories.projectId, params.projectId), eq(projectMemories.ownerUid, params.ownerUid)))
      .returning();
    return updated ? rowToMemoryDTO(updated) : null;
  });
}

export function formatMemoryForPrompt(memory: ProjectMemoryDTO | null): string {
  if (!memory) return '';
  const openBugs = memory.knownBugs.filter((b) => b.status === 'open').slice(0, 5);
  const recentDecisions = memory.implementationDecisions.slice(-6);
  const pendingReqs = memory.requirementsChecklist
    .filter((r) => r.status !== 'implemented')
    .slice(0, 6)
    .map((r) => r.label);

  const lines = [
    `LONG-TERM PROJECT MEMORY (verify against latest files above — never assume deleted files still exist):`,
    `- Architecture: ${memory.architectureSummary}`,
  ];
  if (recentDecisions.length > 0) {
    lines.push(`- Prior decisions: ${recentDecisions.join(' | ')}`);
  }
  if (pendingReqs.length > 0) {
    lines.push(`- Pending checklist items: ${pendingReqs.join(', ')}`);
  }
  if (openBugs.length > 0) {
    lines.push(`- Open known bugs: ${openBugs.map((b) => b.summary).join(' | ')}`);
  }
  return lines.join('\n');
}

// ============================================================================
// D. SERVER-SIDE VERSION CONTROL & CHECKPOINTS
// ============================================================================
const MAX_CHECKPOINTS_PER_PROJECT = 30;

function computeFileDiffs(
  previous: Record<string, GeneratedFile>,
  next: Record<string, GeneratedFile>
): { added: string[]; modified: string[]; deleted: string[] } {
  const added: string[] = [];
  const modified: string[] = [];
  const deleted: string[] = [];

  for (const [path, file] of Object.entries(next)) {
    if (!previous[path]) {
      added.push(path);
    } else if (previous[path].content !== file.content) {
      modified.push(path);
    }
  }
  for (const path of Object.keys(previous)) {
    if (!next[path]) {
      deleted.push(path);
    }
  }
  return { added: added.sort(), modified: modified.sort(), deleted: deleted.sort() };
}

export async function saveProjectCheckpoint(params: {
  projectId: string;
  ownerUid: string;
  label: string;
  source: 'ai' | 'manual' | 'pre_restore' | 'recovery';
  files: Record<string, GeneratedFile>;
  previousFiles?: Record<string, GeneratedFile>;
  validationPassed?: boolean | null;
}): Promise<ProjectCheckpointSummary | null> {
  if (!params.projectId || !params.ownerUid) return null;
  try {
    const id = `chk_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const diffs = computeFileDiffs(params.previousFiles ?? {}, params.files);
    const parts: string[] = [];
    if (diffs.added.length) parts.push(`+${diffs.added.length} added`);
    if (diffs.modified.length) parts.push(`~${diffs.modified.length} modified`);
    if (diffs.deleted.length) parts.push(`-${diffs.deleted.length} deleted`);
    const summary = parts.length > 0 ? parts.join(', ') : `${Object.keys(params.files).length} file(s) backed up`;

    return await withRlsContext(params.ownerUid, 'system_auth', async (tx) => {
      const [inserted] = await tx
        .insert(projectCheckpoints)
        .values({
          id,
          projectId: params.projectId,
          ownerUid: params.ownerUid,
          label: params.label.slice(0, 120),
          source: params.source,
          summary,
          filesCount: Object.keys(params.files).length,
          addedFilesJson: diffs.added.slice(0, 50),
          modifiedFilesJson: diffs.modified.slice(0, 50),
          deletedFilesJson: diffs.deleted.slice(0, 50),
          filesSnapshotJson: params.files,
          validationPassed: params.validationPassed ?? null,
        })
        .returning();

      // Retain latest N checkpoints to keep DB storage bounded
      const olderRows = await tx
        .select({ id: projectCheckpoints.id })
        .from(projectCheckpoints)
        .where(
          and(
            eq(projectCheckpoints.projectId, params.projectId),
            eq(projectCheckpoints.ownerUid, params.ownerUid)
          )
        )
        .orderBy(desc(projectCheckpoints.createdAt))
        .offset(MAX_CHECKPOINTS_PER_PROJECT);

      for (const row of olderRows) {
        await tx.delete(projectCheckpoints).where(eq(projectCheckpoints.id, row.id));
      }

      return {
        id: inserted.id,
        projectId: inserted.projectId,
        label: inserted.label,
        source: inserted.source as ProjectCheckpointSummary['source'],
        summary: inserted.summary,
        filesCount: inserted.filesCount,
        addedFiles: asArray<string>(inserted.addedFilesJson),
        modifiedFiles: asArray<string>(inserted.modifiedFilesJson),
        deletedFiles: asArray<string>(inserted.deletedFilesJson),
        validationPassed: inserted.validationPassed,
        createdAt: inserted.createdAt.toISOString(),
      };
    });
  } catch (err) {
    console.warn('[ProjectCheckpoints] Failed to save checkpoint:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function listProjectCheckpoints(
  projectId: string,
  ownerUid: string
): Promise<ProjectCheckpointSummary[]> {
  if (!projectId || !ownerUid) return [];
  try {
    return await withRlsContext(ownerUid, 'system_auth', async (tx) => {
      const rows = await tx
        .select({
          id: projectCheckpoints.id,
          projectId: projectCheckpoints.projectId,
          label: projectCheckpoints.label,
          source: projectCheckpoints.source,
          summary: projectCheckpoints.summary,
          filesCount: projectCheckpoints.filesCount,
          addedFilesJson: projectCheckpoints.addedFilesJson,
          modifiedFilesJson: projectCheckpoints.modifiedFilesJson,
          deletedFilesJson: projectCheckpoints.deletedFilesJson,
          validationPassed: projectCheckpoints.validationPassed,
          createdAt: projectCheckpoints.createdAt,
        })
        .from(projectCheckpoints)
        .where(
          and(
            eq(projectCheckpoints.projectId, projectId),
            eq(projectCheckpoints.ownerUid, ownerUid)
          )
        )
        .orderBy(desc(projectCheckpoints.createdAt))
        .limit(MAX_CHECKPOINTS_PER_PROJECT);

      return rows.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        label: r.label,
        source: r.source as ProjectCheckpointSummary['source'],
        summary: r.summary,
        filesCount: r.filesCount,
        addedFiles: asArray<string>(r.addedFilesJson),
        modifiedFiles: asArray<string>(r.modifiedFilesJson),
        deletedFiles: asArray<string>(r.deletedFilesJson),
        validationPassed: r.validationPassed,
        createdAt: r.createdAt.toISOString(),
      }));
    });
  } catch (err) {
    console.warn('[ProjectCheckpoints] Failed to list checkpoints:', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function getProjectCheckpointSnapshot(
  checkpointId: string,
  projectId: string,
  ownerUid: string
): Promise<{ checkpoint: ProjectCheckpointSummary; files: Record<string, GeneratedFile> } | null> {
  if (!checkpointId || !projectId || !ownerUid) return null;
  return withRlsContext(ownerUid, 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(projectCheckpoints)
      .where(
        and(
          eq(projectCheckpoints.id, checkpointId),
          eq(projectCheckpoints.projectId, projectId),
          eq(projectCheckpoints.ownerUid, ownerUid)
        )
      )
      .limit(1);
    const r = rows[0];
    if (!r) return null;
    return {
      checkpoint: {
        id: r.id,
        projectId: r.projectId,
        label: r.label,
        source: r.source as ProjectCheckpointSummary['source'],
        summary: r.summary,
        filesCount: r.filesCount,
        addedFiles: asArray<string>(r.addedFilesJson),
        modifiedFiles: asArray<string>(r.modifiedFilesJson),
        deletedFiles: asArray<string>(r.deletedFilesJson),
        validationPassed: r.validationPassed,
        createdAt: r.createdAt.toISOString(),
      },
      files: asObject<Record<string, GeneratedFile>>(r.filesSnapshotJson, {}),
    };
  });
}
