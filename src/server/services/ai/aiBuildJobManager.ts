import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AIBuildRequest,
  AIBuildResponse,
  AIExecutionStreamEvent,
} from '../../../shared/types/models.ts';
import { cancelActiveExecution, ExecutionCancelledError } from './agentReliability.ts';
import { runAIBuilder } from './builderEngine.ts';

export type AIJobStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface AIBuildJobSnapshot {
  runId: string;
  userId: string;
  projectId: string | null;
  prompt: string;
  mode: AIBuildRequest['mode'];
  status: AIJobStatus;
  events: AIExecutionStreamEvent[];
  thoughtText: string;
  thoughtDurationMs: number;
  liveStatusMessage: string;
  result?: AIBuildResponse;
  error?: string;
  errorCode?: string;
  errorStatus?: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

interface JobListener {
  onEvent: (event: AIExecutionStreamEvent) => void;
  onDone: (snapshot: AIBuildJobSnapshot) => void;
}

interface InternalAIBuildJob {
  snapshot: AIBuildJobSnapshot;
  abortController: AbortController;
  listeners: Set<JobListener>;
  completedAtMs: number | null;
  persistTimer: ReturnType<typeof setTimeout> | null;
}

const MAX_JOBS_IN_MEMORY = 180;
const MAX_EVENTS_PER_JOB = 60;
const JOB_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const JOBS_DIR = path.resolve(process.cwd(), 'data', 'ai-jobs');

const jobs = new Map<string, InternalAIBuildJob>();
let diskCleanupInitialized = false;

function safeJobFilename(runId: string): string | null {
  const cleaned = runId.trim();
  if (!/^[a-zA-Z0-9_-]{6,100}$/.test(cleaned)) return null;
  return path.join(JOBS_DIR, `${cleaned}.json`);
}

function ensureJobsDir(): boolean {
  try {
    fs.mkdirSync(JOBS_DIR, { recursive: true });
    return true;
  } catch {
    return false;
  }
}

function persistJobSnapshot(snapshot: AIBuildJobSnapshot): void {
  const filePath = safeJobFilename(snapshot.runId);
  if (!filePath || !ensureJobsDir()) return;
  try {
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.warn('[AI Job Persist Warning]', err instanceof Error ? err.message : err);
  }
}

function schedulePersist(job: InternalAIBuildJob, immediate = false): void {
  if (immediate) {
    if (job.persistTimer) {
      clearTimeout(job.persistTimer);
      job.persistTimer = null;
    }
    persistJobSnapshot(job.snapshot);
    return;
  }
  if (job.persistTimer) return;
  job.persistTimer = setTimeout(() => {
    job.persistTimer = null;
    persistJobSnapshot(job.snapshot);
  }, 1500);
  job.persistTimer.unref?.();
}

function loadJobFromDisk(runId: string): AIBuildJobSnapshot | null {
  const filePath = safeJobFilename(runId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as AIBuildJobSnapshot;
    if (!parsed || typeof parsed.runId !== 'string' || typeof parsed.userId !== 'string') {
      return null;
    }
    const ageMs = Date.now() - Date.parse(parsed.updatedAt || parsed.createdAt || '');
    if (Number.isFinite(ageMs) && ageMs > JOB_TTL_MS) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup error
      }
      return null;
    }
    // If server restarted while a job was still marked running, mark it cleanly interrupted
    if (parsed.status === 'running') {
      parsed.status = 'failed';
      parsed.error = 'Server restarted while generating. Please retry this prompt.';
      parsed.errorCode = 'SERVER_RESTARTED';
      parsed.errorStatus = 503;
      parsed.completedAt = parsed.updatedAt || new Date().toISOString();
    }
    return parsed;
  } catch {
    return null;
  }
}

function pruneOldJobs(): void {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    const finishedAge = job.completedAtMs ? now - job.completedAtMs : 0;
    if (job.snapshot.status !== 'running' && finishedAge > JOB_TTL_MS) {
      if (job.persistTimer) clearTimeout(job.persistTimer);
      jobs.delete(id);
    }
  }
  if (jobs.size > MAX_JOBS_IN_MEMORY) {
    const entries = Array.from(jobs.entries())
      .filter(([, j]) => j.snapshot.status !== 'running')
      .sort((a, b) => (a[1].completedAtMs ?? 0) - (b[1].completedAtMs ?? 0));
    const excess = jobs.size - MAX_JOBS_IN_MEMORY;
    for (let i = 0; i < Math.min(excess, entries.length); i++) {
      const [id, job] = entries[i];
      if (job.persistTimer) clearTimeout(job.persistTimer);
      jobs.delete(id);
    }
  }

  if (!diskCleanupInitialized) {
    diskCleanupInitialized = true;
    try {
      if (fs.existsSync(JOBS_DIR)) {
        for (const name of fs.readdirSync(JOBS_DIR)) {
          if (!name.endsWith('.json')) continue;
          const full = path.join(JOBS_DIR, name);
          const stat = fs.statSync(full);
          if (now - stat.mtimeMs > JOB_TTL_MS) {
            fs.unlinkSync(full);
          }
        }
      }
    } catch {
      // ignore disk cleanup errors
    }
  }
}

function clonePublicSnapshot(snap: AIBuildJobSnapshot): AIBuildJobSnapshot {
  return {
    ...snap,
    events: [...snap.events],
  };
}

function generateRunId(): string {
  return `run_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export function startDetachedAIBuildJob(params: {
  userId: string;
  request: AIBuildRequest;
  mapError: (err: unknown) => { status: number; error: string; code: string };
  onSuccess?: (result: AIBuildResponse) => void;
}): InternalAIBuildJob {
  pruneOldJobs();

  const runId = generateRunId();
  const now = new Date().toISOString();
  const abortController = new AbortController();

  const snapshot: AIBuildJobSnapshot = {
    runId,
    userId: params.userId,
    projectId: params.request.projectId?.trim() || null,
    prompt: (params.request.prompt || '').slice(0, 300),
    mode: params.request.mode,
    status: 'running',
    events: [],
    thoughtText: '',
    thoughtDurationMs: 0,
    liveStatusMessage: 'Starting SELVIX AI...',
    createdAt: now,
    updatedAt: now,
  };

  const job: InternalAIBuildJob = {
    snapshot,
    abortController,
    listeners: new Set(),
    completedAtMs: null,
    persistTimer: null,
  };

  jobs.set(runId, job);
  schedulePersist(job, true);

  const emitEvent = (evt: AIExecutionStreamEvent) => {
    const withRunId: AIExecutionStreamEvent = evt.runId ? evt : { ...evt, runId };
    job.snapshot.updatedAt = new Date().toISOString();
    if (withRunId.stage === 'thinking') {
      if (withRunId.thoughtDelta) {
        if (job.snapshot.thoughtText.length < 16_000) {
          job.snapshot.thoughtText += withRunId.thoughtDelta;
        }
      } else if (withRunId.status === 'done' && typeof withRunId.thoughtDurationMs === 'number') {
        job.snapshot.thoughtDurationMs = withRunId.thoughtDurationMs;
      }
    }
    if (withRunId.message && !withRunId.thoughtDelta) {
      job.snapshot.liveStatusMessage = withRunId.message;
    }
    if (!withRunId.thoughtDelta) {
      // Collapse consecutive progress-tick updates for the same stage to avoid unbounded memory
      const prev = job.snapshot.events[job.snapshot.events.length - 1];
      if (
        prev &&
        prev.stage === withRunId.stage &&
        prev.status === 'active' &&
        withRunId.status === 'active' &&
        prev.detail?.startsWith('stream:') &&
        withRunId.detail?.startsWith('stream:')
      ) {
        job.snapshot.events[job.snapshot.events.length - 1] = withRunId;
      } else {
        job.snapshot.events.push(withRunId);
        if (job.snapshot.events.length > MAX_EVENTS_PER_JOB) {
          job.snapshot.events.shift();
        }
      }
      schedulePersist(job, false);
    }

    for (const listener of job.listeners) {
      try {
        listener.onEvent(withRunId);
      } catch {
        // Ignore listener errors — detached job must always finish cleanly
      }
    }
  };

  const finalize = (nextStatus: AIJobStatus, patch: Partial<AIBuildJobSnapshot>) => {
    if (job.snapshot.status !== 'running') return;
    const finishedIso = new Date().toISOString();
    Object.assign(job.snapshot, patch, {
      status: nextStatus,
      updatedAt: finishedIso,
      completedAt: finishedIso,
    });
    job.completedAtMs = Date.now();
    schedulePersist(job, true);

    const finalSnap = clonePublicSnapshot(job.snapshot);
    for (const listener of job.listeners) {
      try {
        listener.onDone(finalSnap);
      } catch {
        // Ignore listener write errors
      }
    }
    job.listeners.clear();
  };

  // Run completely detached from any single HTTP/SSE socket
  void (async () => {
    try {
      const result = await runAIBuilder(
        { ...params.request, userId: params.userId },
        {
          runId,
          signal: abortController.signal,
          onEvent: emitEvent,
        }
      );

      if (params.onSuccess) {
        try {
          params.onSuccess(result);
        } catch {
          // Non-fatal post-hook
        }
      }

      finalize('completed', {
        result,
        liveStatusMessage: 'Completed',
        thoughtText: result.thoughtText || job.snapshot.thoughtText,
        thoughtDurationMs: result.thoughtDurationMs || job.snapshot.thoughtDurationMs,
      });
    } catch (err) {
      if (abortController.signal.aborted || err instanceof ExecutionCancelledError) {
        finalize('cancelled', {
          error: 'Generation stopped by user before completion.',
          errorCode: 'EXECUTION_CANCELLED',
          errorStatus: 499,
          liveStatusMessage: 'Cancelled',
        });
        return;
      }
      const mapped = params.mapError(err);
      if (mapped.status >= 500) {
        console.error('[Selvix AI Background Job Error]', err instanceof Error ? err.message : err);
      }
      finalize('failed', {
        error: mapped.error,
        errorCode: mapped.code,
        errorStatus: mapped.status,
        liveStatusMessage: mapped.error,
      });
    }
  })();

  return job;
}

export function subscribeToAIBuildJob(
  runId: string,
  userId: string,
  listener: JobListener,
  replay = false
): { found: boolean; forbidden?: boolean; finished?: AIBuildJobSnapshot; unsubscribe: () => void } {
  const job = jobs.get(runId);
  if (!job) {
    const onDisk = loadJobFromDisk(runId);
    if (!onDisk) {
      return { found: false, unsubscribe: () => {} };
    }
    if (onDisk.userId !== userId) {
      return { found: true, forbidden: true, unsubscribe: () => {} };
    }
    return { found: true, finished: onDisk, unsubscribe: () => {} };
  }

  if (job.snapshot.userId !== userId) {
    return { found: true, forbidden: true, unsubscribe: () => {} };
  }

  if (job.snapshot.status !== 'running') {
    return { found: true, finished: clonePublicSnapshot(job.snapshot), unsubscribe: () => {} };
  }

  if (replay) {
    for (const evt of job.snapshot.events) {
      try {
        listener.onEvent(evt);
      } catch {
        // ignore
      }
    }
    if (job.snapshot.thoughtText) {
      try {
        listener.onEvent({
          runId,
          stage: 'thinking',
          status: 'active',
          message: 'Thinking...',
          timestamp: job.snapshot.updatedAt,
          thoughtDelta: job.snapshot.thoughtText,
        });
      } catch {
        // ignore
      }
    }
  }

  job.listeners.add(listener);
  return {
    found: true,
    unsubscribe: () => {
      job.listeners.delete(listener);
    },
  };
}

export function getAIBuildJobSnapshot(
  runId: string,
  userId: string
): { found: boolean; forbidden?: boolean; snapshot?: AIBuildJobSnapshot } {
  const job = jobs.get(runId);
  if (job) {
    if (job.snapshot.userId !== userId) {
      return { found: true, forbidden: true };
    }
    return { found: true, snapshot: clonePublicSnapshot(job.snapshot) };
  }
  const onDisk = loadJobFromDisk(runId);
  if (!onDisk) return { found: false };
  if (onDisk.userId !== userId) return { found: true, forbidden: true };
  return { found: true, snapshot: onDisk };
}

export function listRecentAIBuildJobsForUser(
  userId: string,
  projectId?: string
): AIBuildJobSnapshot[] {
  pruneOldJobs();
  const seen = new Set<string>();
  const out: AIBuildJobSnapshot[] = [];

  for (const job of jobs.values()) {
    if (job.snapshot.userId !== userId) continue;
    if (projectId && job.snapshot.projectId !== projectId) continue;
    seen.add(job.snapshot.runId);
    out.push(clonePublicSnapshot(job.snapshot));
  }

  // Also check disk for recently completed jobs after a brief restart
  try {
    if (fs.existsSync(JOBS_DIR)) {
      for (const name of fs.readdirSync(JOBS_DIR)) {
        if (!name.endsWith('.json')) continue;
        const runId = name.slice(0, -5);
        if (seen.has(runId)) continue;
        const snap = loadJobFromDisk(runId);
        if (!snap || snap.userId !== userId) continue;
        if (projectId && snap.projectId !== projectId) continue;
        out.push(snap);
      }
    }
  } catch {
    // ignore disk read errors
  }

  out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return out.slice(0, 10);
}

export function cancelAIBuildJob(
  runId: string,
  userId: string
): { ok: boolean; cancelled: boolean; forbidden?: boolean } {
  const job = jobs.get(runId);
  if (!job) {
    const cancelledSlot = cancelActiveExecution(runId);
    return { ok: true, cancelled: cancelledSlot };
  }
  if (job.snapshot.userId !== userId) {
    return { ok: false, cancelled: false, forbidden: true };
  }
  if (job.snapshot.status !== 'running') {
    return { ok: true, cancelled: false };
  }
  job.abortController.abort(new ExecutionCancelledError('Build cancelled by user.'));
  cancelActiveExecution(runId);
  return { ok: true, cancelled: true };
}
