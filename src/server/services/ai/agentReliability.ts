import crypto from 'crypto';

export interface RetryPolicy {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  timeoutMs: number;
  onRetry?: (attempt: number, err: unknown, delayMs: number) => void;
}

export class ExecutionCancelledError extends Error {
  readonly code = 'EXECUTION_CANCELLED';
  constructor(message = 'Execution was cancelled.') {
    super(message);
    this.name = 'ExecutionCancelledError';
  }
}

export class AgentTimeoutError extends Error {
  readonly code = 'AGENT_TIMEOUT';
  readonly timeoutMs: number;
  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`);
    this.name = 'AgentTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class DuplicateExecutionError extends Error {
  readonly code = 'DUPLICATE_EXECUTION';
  constructor(message = 'An identical build request is already running for this project.') {
    super(message);
    this.name = 'DuplicateExecutionError';
  }
}

export class ParallelFileConflictError extends Error {
  readonly code = 'PARALLEL_FILE_CONFLICT';
  readonly conflictingPaths: string[];
  constructor(conflictingPaths: string[]) {
    super(`Parallel tasks attempted to modify overlapping file(s): ${conflictingPaths.join(', ')}`);
    this.name = 'ParallelFileConflictError';
    this.conflictingPaths = conflictingPaths;
  }
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ExecutionCancelledError(
      typeof signal.reason === 'string' ? signal.reason : 'Build cancelled by user.'
    );
  }
}

export async function withTimeoutAndAbort<T>(
  label: string,
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
  parentSignal?: AbortSignal
): Promise<T> {
  throwIfAborted(parentSignal);

  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new AgentTimeoutError(label, timeoutMs));
  }, Math.max(250, timeoutMs));

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason || new ExecutionCancelledError());
  };

  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener(
          'abort',
          () => {
            if (timedOut) {
              reject(new AgentTimeoutError(label, timeoutMs));
            } else {
              reject(
                controller.signal.reason instanceof Error
                  ? controller.signal.reason
                  : new ExecutionCancelledError()
              );
            }
          },
          { once: true }
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export function isNonRetryableError(err: unknown): boolean {
  if (err instanceof ExecutionCancelledError) return true;
  const status = (err as { status?: number })?.status;
  if (typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (msg.includes('invalid api key') || msg.includes('api_key_invalid') || msg.includes('permission denied')) {
    return true;
  }
  return false;
}

export async function runWithExponentialBackoff<T>(
  label: string,
  fn: (signal: AbortSignal, attempt: number) => Promise<T>,
  policy: RetryPolicy,
  parentSignal?: AbortSignal
): Promise<{ result: T; attempts: number; retries: number }> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
    throwIfAborted(parentSignal);
    try {
      const result = await withTimeoutAndAbort(
        label,
        policy.timeoutMs,
        (sig) => fn(sig, attempt),
        parentSignal
      );
      return { result, attempts: attempt + 1, retries: attempt };
    } catch (err) {
      lastError = err;
      if (isNonRetryableError(err) || attempt >= policy.maxRetries) {
        throw err;
      }
      const rawDelay = Math.min(policy.maxDelayMs, policy.baseDelayMs * Math.pow(2, attempt));
      const jitter = Math.round(Math.random() * Math.min(250, rawDelay * 0.25));
      const delayMs = rawDelay + jitter;
      policy.onRetry?.(attempt + 1, err, delayMs);

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        if (parentSignal) {
          parentSignal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new ExecutionCancelledError());
            },
            { once: true }
          );
        }
      });
    }
  }

  throw lastError;
}

// Active run registry for duplicate execution prevention and cancellation
interface ActiveRunEntry {
  runId: string;
  key: string;
  controller: AbortController;
  startedAt: number;
  lastHeartbeatAt: number;
}

const activeRunsByKey = new Map<string, ActiveRunEntry>();
const activeRunsById = new Map<string, ActiveRunEntry>();

export function buildExecutionKey(projectId: string | undefined, prompt: string, mode: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${projectId || 'new'}::${mode}::${prompt.trim().toLowerCase().slice(0, 600)}`)
    .digest('hex')
    .slice(0, 20);
  return `${projectId || 'new'}:${hash}`;
}

export function acquireExecutionSlot(params: {
  runId?: string;
  projectId?: string;
  prompt: string;
  mode: string;
  staleAfterMs?: number;
}): {
  runId: string;
  signal: AbortSignal;
  heartbeat: () => void;
  release: () => void;
} {
  const staleAfterMs = params.staleAfterMs ?? 90_000;
  const key = buildExecutionKey(params.projectId, params.prompt, params.mode);
  const existing = activeRunsByKey.get(key);

  if (existing) {
    const isStale = Date.now() - existing.lastHeartbeatAt > staleAfterMs;
    if (!isStale) {
      throw new DuplicateExecutionError();
    }
    // Reclaim stalled agent slot safely
    existing.controller.abort(new AgentTimeoutError('Stalled AI run', staleAfterMs));
    activeRunsByKey.delete(key);
    activeRunsById.delete(existing.runId);
  }

  const runId = params.runId?.trim() || `run_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const controller = new AbortController();
  const entry: ActiveRunEntry = {
    runId,
    key,
    controller,
    startedAt: Date.now(),
    lastHeartbeatAt: Date.now(),
  };

  activeRunsByKey.set(key, entry);
  activeRunsById.set(runId, entry);

  return {
    runId,
    signal: controller.signal,
    heartbeat: () => {
      entry.lastHeartbeatAt = Date.now();
    },
    release: () => {
      if (activeRunsByKey.get(key)?.runId === runId) {
        activeRunsByKey.delete(key);
      }
      activeRunsById.delete(runId);
    },
  };
}

export function cancelActiveExecution(runId: string): boolean {
  const entry = activeRunsById.get(runId);
  if (!entry) return false;
  entry.controller.abort(new ExecutionCancelledError('Build cancelled by user.'));
  activeRunsByKey.delete(entry.key);
  activeRunsById.delete(runId);
  return true;
}

export function getActiveExecutionCount(): number {
  return activeRunsById.size;
}

export interface ParallelTaskSpec<T> {
  id: string;
  targetPaths: string[];
  execute: (signal: AbortSignal) => Promise<T>;
}

/**
 * Runs independent tasks in parallel while preventing conflicting writes to the same file.
 * If two tasks declare overlapping targetPaths, they are serialized safely instead of racing.
 */
export async function runSafeParallelTasks<T>(
  tasks: ParallelTaskSpec<T>[],
  options?: {
    maxConcurrency?: number;
    strictRejectConflicts?: boolean;
    signal?: AbortSignal;
  }
): Promise<Array<{ id: string; ok: boolean; value?: T; error?: unknown }>> {
  const maxConcurrency = Math.max(1, options?.maxConcurrency ?? 3);

  // Detect overlapping target paths
  const seenPathOwner = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const t of tasks) {
    for (const rawPath of t.targetPaths) {
      const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
      if (!normalized) continue;
      const prev = seenPathOwner.get(normalized);
      if (prev && prev !== t.id) {
        conflicts.add(normalized);
      } else {
        seenPathOwner.set(normalized, t.id);
      }
    }
  }

  if (conflicts.size > 0 && options?.strictRejectConflicts) {
    throw new ParallelFileConflictError(Array.from(conflicts));
  }

  const effectiveConcurrency = conflicts.size > 0 ? 1 : Math.min(maxConcurrency, tasks.length || 1);
  const results: Array<{ id: string; ok: boolean; value?: T; error?: unknown }> = new Array(tasks.length);
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const task = tasks[idx];
      try {
        throwIfAborted(options?.signal);
        const value = await task.execute(options?.signal ?? new AbortController().signal);
        results[idx] = { id: task.id, ok: true, value };
      } catch (err) {
        results[idx] = { id: task.id, ok: false, error: err };
      }
    }
  }

  await Promise.all(Array.from({ length: effectiveConcurrency }, () => worker()));
  return results;
}
