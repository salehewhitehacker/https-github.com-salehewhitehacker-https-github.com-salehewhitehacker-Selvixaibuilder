import { Router } from 'express';
import { isUserAdminRole } from '../middleware/adminAuth.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  buildCompletionReport,
  buildModelRoutingSummary,
  buildScopeChecklist,
  detectApprovalRequirements,
  runComprehensiveSecurityAudit,
  runProjectQualityAudit,
  runRealRouteAndLinkCheck,
  selectDesignSystem,
} from '../services/ai/intelligenceEngines.ts';
import {
  getProjectCheckpointSnapshot,
  getProjectMemory,
  listProjectCheckpoints,
  reconcileAndPersistProjectMemory,
  saveProjectCheckpoint,
  updateRequirementStatus,
} from '../services/ai/projectMemoryService.ts';
import { getEffectiveGeminiRuntimeConfig } from '../services/admin/platformCatalogService.ts';
import { detectProjectStack } from '../../shared/runtime/stackCatalog.ts';
import type { GeneratedFile } from '../../shared/types/models.ts';

export const intelligenceRouter = Router();

const auditLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  message: 'Too many project audit requests. Please wait briefly.',
});

function sanitizeProjectFilesArray(raw: unknown): Array<{ path: string; content: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ path: string; content: string }> = [];
  for (const item of raw.slice(0, 250)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { path?: unknown; content?: unknown };
    if (typeof rec.path !== 'string' || !rec.path.trim()) continue;
    if (typeof rec.content !== 'string') continue;
    out.push({ path: rec.path.trim().slice(0, 240), content: rec.content.slice(0, 250_000) });
  }
  return out;
}

function filesArrayToRecord(
  files: Array<{ path: string; content: string }>
): Record<string, GeneratedFile> {
  const out: Record<string, GeneratedFile> = {};
  for (const f of files) {
    const ext = f.path.split('.').pop()?.toLowerCase() || '';
    const language =
      ext === 'tsx' ? 'tsx'
      : ext === 'ts' ? 'typescript'
      : ext === 'jsx' ? 'jsx'
      : ext === 'js' || ext === 'mjs' ? 'javascript'
      : ext === 'css' ? 'css'
      : ext === 'html' ? 'html'
      : ext === 'json' ? 'json'
      : ext === 'md' ? 'markdown'
      : ext === 'py' ? 'python'
      : ext === 'php' ? 'php'
      : ext === 'sql' ? 'sql'
      : 'plaintext';
    out[f.path] = {
      path: f.path,
      content: f.content,
      language,
      updatedAt: new Date().toISOString(),
    };
  }
  return out;
}

async function requireProjectCaller(
  req: Parameters<Parameters<typeof intelligenceRouter.get>[1]>[0],
  res: Parameters<Parameters<typeof intelligenceRouter.get>[1]>[1]
): Promise<{ uid: string; isAdmin: boolean; projectId: string } | null> {
  const caller = await resolveAuthenticatedPublicUser(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const projectId = String(req.params.projectId || '').trim();
  if (!projectId || projectId.length > 160) {
    res.status(400).json({ error: 'Valid projectId is required.' });
    return null;
  }
  const isAdmin = await isUserAdminRole(caller.uid);
  return { uid: caller.uid, isAdmin, projectId };
}

// Persistent project memory
intelligenceRouter.get('/projects/:projectId/memory', async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const memory = await getProjectMemory(ctx.projectId, ctx.uid);
    res.json({ memory });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load project memory.',
    });
  }
});

// Run real Security + Quality + Scope + Route/Link + Completion audit against actual files
intelligenceRouter.post('/projects/:projectId/audit', auditLimiter, async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const body = (req.body ?? {}) as {
      files?: unknown;
      prompt?: unknown;
      persistMemory?: boolean;
    };
    const files = sanitizeProjectFilesArray(body.files);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const existingMemory = await getProjectMemory(ctx.projectId, ctx.uid);

    const securityAudit = runComprehensiveSecurityAudit(files);
    const browserCheck = runRealRouteAndLinkCheck(files);
    const qualityAudit = runProjectQualityAudit({
      files,
      securityAudit,
      browserCheck,
    });
    const checklist = buildScopeChecklist({
      prompt: prompt || (existingMemory?.userRequirements.join(' ') ?? ''),
      files,
      previous: existingMemory?.requirementsChecklist,
    });
    const designSystem = selectDesignSystem(
      prompt || (existingMemory?.userRequirements[0] ?? ''),
      files,
      existingMemory?.designSystem
    );
    const approvalsRequired = detectApprovalRequirements(prompt, files, 'build');
    const completionReport = buildCompletionReport({
      files,
      checklist,
      securityAudit,
      browserCheck,
    });

    const cfg = await getEffectiveGeminiRuntimeConfig().catch(() => null);
    const modelRouting = buildModelRoutingSummary({
      geminiReady: Boolean(cfg?.apiKey),
      externalCoderReady: Boolean(cfg?.deepseekApiKey || cfg?.openrouterApiKey || cfg?.groqApiKey),
      multiAgentEnabled: Boolean(cfg?.multiAgentEnabled ?? true),
    });

    let memory = existingMemory;
    if (body.persistMemory !== false && files.length > 0) {
      const stack = detectProjectStack(files);
      memory = await reconcileAndPersistProjectMemory({
        projectId: ctx.projectId,
        ownerUid: ctx.uid,
        techStack: stack,
        files,
        designSystem,
        checklist,
      });
    }

    res.json({
      securityAudit,
      browserCheck,
      qualityAudit,
      requirementsChecklist: checklist,
      designSystem,
      approvalsRequired,
      modelRouting,
      completionReport,
      memory,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to run project audit.',
    });
  }
});

// Pre-deployment security gate check
intelligenceRouter.post('/projects/:projectId/security-gate', auditLimiter, async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const files = sanitizeProjectFilesArray((req.body ?? {}).files);
    const securityAudit = runComprehensiveSecurityAudit(files);
    res.json({
      allowed: !securityAudit.blocksDeploy,
      securityAudit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to run security gate.',
    });
  }
});

// Update requirement checklist status manually
intelligenceRouter.patch('/projects/:projectId/requirements', async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const body = (req.body ?? {}) as { requirementId?: unknown; status?: unknown };
    const requirementId = typeof body.requirementId === 'string' ? body.requirementId.trim() : '';
    const status = body.status;
    if (!requirementId || (status !== 'implemented' && status !== 'partial' && status !== 'pending')) {
      res.status(400).json({ error: 'Valid requirementId and status are required.' });
      return;
    }
    const updated = await updateRequirementStatus({
      projectId: ctx.projectId,
      ownerUid: ctx.uid,
      requirementId,
      status,
    });
    if (!updated) {
      res.status(404).json({ error: 'Project memory not found yet. Run an audit or AI build first.' });
      return;
    }
    res.json({ memory: updated });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to update requirement status.',
    });
  }
});

// Server-side version checkpoints & backups
intelligenceRouter.get('/projects/:projectId/checkpoints', async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const checkpoints = await listProjectCheckpoints(ctx.projectId, ctx.uid);
    res.json({ checkpoints });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load checkpoints.',
    });
  }
});

intelligenceRouter.post('/projects/:projectId/checkpoints', auditLimiter, async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const body = (req.body ?? {}) as { label?: unknown; files?: unknown; source?: unknown };
    const files = sanitizeProjectFilesArray(body.files);
    if (files.length === 0) {
      res.status(400).json({ error: 'At least one project file is required to create a checkpoint.' });
      return;
    }
    const label =
      typeof body.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 120)
        : `Manual Backup (${new Date().toLocaleTimeString()})`;
    const source = body.source === 'ai' || body.source === 'recovery' ? body.source : 'manual';
    const checkpoint = await saveProjectCheckpoint({
      projectId: ctx.projectId,
      ownerUid: ctx.uid,
      label,
      source,
      files: filesArrayToRecord(files),
    });
    if (!checkpoint) {
      res.status(500).json({ error: 'Could not save checkpoint.' });
      return;
    }
    res.status(201).json({ checkpoint });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create checkpoint.',
    });
  }
});

intelligenceRouter.post('/projects/:projectId/checkpoints/:checkpointId/restore', async (req, res) => {
  try {
    const ctx = await requireProjectCaller(req, res);
    if (!ctx) return;
    const checkpointId = String(req.params.checkpointId || '').trim();
    if (!checkpointId) {
      res.status(400).json({ error: 'Valid checkpointId is required.' });
      return;
    }
    const snapshot = await getProjectCheckpointSnapshot(checkpointId, ctx.projectId, ctx.uid);
    if (!snapshot) {
      res.status(404).json({ error: 'Checkpoint not found.' });
      return;
    }

    // Preserve current working files before restoring so rollback is always reversible!
    const currentFiles = sanitizeProjectFilesArray((req.body ?? {}).currentFiles);
    let safetyBackup = null;
    if (currentFiles.length > 0) {
      safetyBackup = await saveProjectCheckpoint({
        projectId: ctx.projectId,
        ownerUid: ctx.uid,
        label: `Pre-Restore Backup (before "${snapshot.checkpoint.label}")`,
        source: 'pre_restore',
        files: filesArrayToRecord(currentFiles),
      });
    }

    res.json({
      ok: true,
      restoredCheckpoint: snapshot.checkpoint,
      safetyBackup,
      files: snapshot.files,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to restore checkpoint.',
    });
  }
});
