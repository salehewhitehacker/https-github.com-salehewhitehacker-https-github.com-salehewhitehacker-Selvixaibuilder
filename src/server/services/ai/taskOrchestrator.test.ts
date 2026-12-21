import assert from 'node:assert/strict';
import test from 'node:test';
import type { AIBuildRequest } from '../../../shared/types/models.ts';
import {
  acquireExecutionSlot,
  cancelActiveExecution,
  DuplicateExecutionError,
  ParallelFileConflictError,
  runSafeParallelTasks,
  runWithExponentialBackoff,
  withTimeoutAndAbort,
} from './agentReliability.ts';
import { validateAIBuildRequest } from '../../middleware/validateInput.ts';
import {
  classifyTaskComplexity,
  detectTaskDomains,
  ExecutionMetricsTracker,
  getOrComputeProjectStructureSummary,
  planExecutionStrategy,
  runStaticCodeReview,
  selectRelevantFiles,
  summarizeConversationHistory,
} from './taskOrchestrator.ts';

function baseReq(overrides: Partial<AIBuildRequest>): AIBuildRequest {
  return {
    prompt: 'Change the button color to blue',
    mode: 'build',
    projectName: 'Demo App',
    existingFiles: [
      { path: 'index.html', content: '<html></html>' },
      { path: 'src/App.tsx', content: 'export default function App() { return <button>Hi</button>; }' },
    ],
    conversationHistory: [],
    ...overrides,
  };
}

test('classifyTaskComplexity routes simple edits to Fast Build and skips Architect', () => {
  const req = baseReq({ prompt: 'Change the hero title text and button color to green' });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'test-key',
    tierGeminiModel: 'gemini-4-hydrogen',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.equal(plan.complexity, 'simple');
  assert.equal(plan.executionMode, 'fast_build');
  assert.equal(plan.skipArchitect, true);
  assert.equal(plan.skipReview, true);
  assert.deepEqual(plan.selectedAgents, ['Main Orchestrator', 'Frontend Agent']);
});

test('classifyTaskComplexity routes complex auth/payment/database builds to Multi-Agent', () => {
  const req = baseReq({
    prompt:
      'Build a SaaS dashboard with authentication, Supabase database schema, PalmPesa checkout payment flow, and admin panel analytics',
  });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'test-key',
    deepseekApiKey: 'ds-key',
    coderModel: 'deepseek-chat',
    tierGeminiModel: 'gemini-4-argon',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.ok(plan.complexity === 'complex' || plan.complexity === 'large');
  assert.ok(plan.executionMode === 'multi_agent' || plan.executionMode === 'parallel_decomposed');
  assert.equal(plan.skipArchitect, false);
  assert.equal(plan.skipReview, false);
  assert.equal(plan.modelRoute.coder[0]?.provider, 'deepseek');
  assert.ok(plan.modelRoute.coder.some((c) => c.provider === 'gemini'));
});

test('model routing forces Gemini when visual attachments are present', () => {
  const req = baseReq({
    prompt: 'Clone this dashboard screenshot accurately',
    attachments: [
      {
        id: 'att-1',
        name: 'screen.png',
        category: 'screenshot',
        mimeType: 'image/png',
        base64Data: 'AAAA',
      },
    ],
  });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'gem-key',
    deepseekApiKey: 'ds-key',
    groqApiKey: 'groq-key',
    coderModel: 'deepseek-chat',
    tierGeminiModel: 'gemini-4-hydrogen',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.ok(plan.modelRoute.coder.every((c) => c.provider === 'gemini'));
});

test('selectRelevantFiles retrieves only matched & core files for large repos', () => {
  const files = Array.from({ length: 18 }, (_, i) => ({
    path: `src/pages/Page${i}.tsx`,
    content: i === 12 ? 'export function BillingCheckout() { return <div>Invoice</div>; }' : `export const p${i} = ${i};`,
  }));
  files.push({ path: 'src/App.tsx', content: 'export default function App() {}' });

  const selection = selectRelevantFiles({
    files,
    prompt: 'Update BillingCheckout invoice label on Page12.tsx',
    complexity: 'simple',
  });

  assert.equal(selection.totalProjectFiles, 19);
  assert.ok(selection.files.length <= 6);
  assert.ok(selection.files.some((f) => f.path === 'src/pages/Page12.tsx'));
  assert.ok(selection.omittedPaths.length > 0);
});

test('summarizeConversationHistory compresses older turns and preserves recent ones', () => {
  const history = Array.from({ length: 14 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `Turn ${i}: discussing dashboard layout and component styling details.`,
  }));

  const res = summarizeConversationHistory(history, 4);
  assert.equal(res.originalCount, 14);
  assert.equal(res.compressedCount, 4);
  assert.equal(res.recentHistory.length, 4);
  assert.ok(res.summaryNote.includes('10 message(s)'));
  assert.ok(res.recentHistory[3].content.startsWith('Turn 13'));
});

test('project structure summary caches unchanged fingerprints', () => {
  const files = [
    { path: 'index.html', content: '<html></html>' },
    { path: 'src/App.tsx', content: 'export default function App() {}' },
  ];
  const first = getOrComputeProjectStructureSummary('proj-cache-test', files);
  const second = getOrComputeProjectStructureSummary('proj-cache-test', files);
  assert.equal(first.cacheHit, false);
  assert.equal(second.cacheHit, true);
  assert.equal(first.summary, second.summary);
});

test('acquireExecutionSlot prevents duplicate concurrent runs and allows cancellation', () => {
  const slot = acquireExecutionSlot({
    projectId: 'proj-dup-1',
    prompt: 'Add analytics chart',
    mode: 'build',
  });
  try {
    assert.throws(
      () =>
        acquireExecutionSlot({
          projectId: 'proj-dup-1',
          prompt: 'Add analytics chart',
          mode: 'build',
        }),
      DuplicateExecutionError
    );
    assert.equal(cancelActiveExecution(slot.runId), true);
    assert.equal(slot.signal.aborted, true);
  } finally {
    slot.release();
  }
});

test('runWithExponentialBackoff retries transient failure and rejects non-retryable 401', async () => {
  let attempts = 0;
  const ok = await runWithExponentialBackoff(
    'transient-op',
    async () => {
      attempts += 1;
      if (attempts < 2) throw new Error('temporary network hiccup');
      return 'done';
    },
    { maxRetries: 2, baseDelayMs: 10, maxDelayMs: 40, timeoutMs: 1000 }
  );
  assert.equal(ok.result, 'done');
  assert.equal(ok.retries, 1);

  let authAttempts = 0;
  await assert.rejects(
    () =>
      runWithExponentialBackoff(
        'auth-op',
        async () => {
          authAttempts += 1;
          const err = new Error('unauthorized') as Error & { status?: number };
          err.status = 401;
          throw err;
        },
        { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 40, timeoutMs: 1000 }
      )
  );
  assert.equal(authAttempts, 1);
});

test('withTimeoutAndAbort terminates stalled operations cleanly', async () => {
  await assert.rejects(
    () =>
      withTimeoutAndAbort(
        'stalled-agent',
        250,
        () => new Promise(() => {})
      ),
    /timed out/i
  );
});

test('runSafeParallelTasks isolates disjoint tasks and detects overlapping file writes', async () => {
  const disjoint = await runSafeParallelTasks([
    { id: 't1', targetPaths: ['src/A.tsx'], execute: async () => 'A' },
    { id: 't2', targetPaths: ['src/B.tsx'], execute: async () => 'B' },
  ]);
  assert.deepEqual(
    disjoint.map((r) => r.value),
    ['A', 'B']
  );

  await assert.rejects(
    () =>
      runSafeParallelTasks(
        [
          { id: 't1', targetPaths: ['src/Shared.tsx'], execute: async () => '1' },
          { id: 't2', targetPaths: ['src/shared.tsx'], execute: async () => '2' },
        ],
        { strictRejectConflicts: true }
      ),
    ParallelFileConflictError
  );
});

test('runStaticCodeReview catches unsafe patterns and metrics tracker computes cost', () => {
  const review = runStaticCodeReview([
    { path: 'src/Unsafe.tsx', action: 'create', content: 'const x = eval("1"); <div dangerouslySetInnerHTML={{__html:a}} />' },
  ]);
  assert.equal(review.passed, false);
  assert.ok(review.warnings.length >= 2);

  const tracker = new ExecutionMetricsTracker();
  tracker.recordAgentDuration('Coding Agent', 420);
  tracker.recordModelCall({
    model: 'gemini-4-hydrogen',
    durationMs: 410,
    promptTokens: 1000,
    completionTokens: 500,
  });
  tracker.recordValidationDuration(90);
  tracker.setStatus('completed');
  const snap = tracker.snapshot({
    filesInspected: 4,
    totalProjectFiles: 12,
    historyCompressed: true,
    analysisCacheHit: true,
  });
  assert.equal(snap.modelCallCount, 1);
  assert.equal(snap.totalTokens, 1500);
  assert.ok(snap.estimatedCostUsd > 0);
  assert.equal(snap.validationDurationMs, 90);
});

test('chat mode uses chat_only execution with Main Orchestrator and no subtasks', () => {
  const req = baseReq({
    mode: 'chat',
    prompt: 'Explain how authentication sessions work in this project',
  });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'test-key',
    tierGeminiModel: 'gemini-4-hydrogen',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.equal(plan.executionMode, 'chat_only');
  assert.deepEqual(plan.selectedAgents, ['Main Orchestrator']);
  assert.equal(plan.skipArchitect, true);
  assert.equal(plan.skipReview, true);
  assert.equal(plan.subtasks.length, 0);
});

test('plan mode routes to Architect, Planning, Database, and Security agents when domains match', () => {
  const req = baseReq({
    mode: 'plan',
    prompt: 'Plan a multi-tenant billing platform with PostgreSQL database schema and OAuth authentication',
  });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'test-key',
    tierGeminiModel: 'gemini-4-argon',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.ok(plan.selectedAgents.includes('Main Orchestrator'));
  assert.ok(plan.selectedAgents.includes('Architect Agent'));
  assert.ok(plan.selectedAgents.includes('Planning Agent'));
  assert.ok(plan.selectedAgents.includes('Database Agent'));
  assert.ok(plan.selectedAgents.includes('Security Agent'));
  assert.equal(plan.subtasks.length, 1);
  assert.equal(plan.subtasks[0]?.agent, 'planner');
});

test('build mode selects Backend, Database, and Security domain agents accurately', () => {
  const req = baseReq({
    mode: 'build',
    prompt: 'Create an Express API endpoint with PostgreSQL table migration and JWT auth middleware',
  });
  const domains = detectTaskDomains(req);
  assert.equal(domains.backend, true);
  assert.equal(domains.database, true);
  assert.equal(domains.security, true);

  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'test-key',
    tierGeminiModel: 'gemini-4-argon',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.ok(plan.selectedAgents.includes('Backend Agent'));
  assert.ok(plan.selectedAgents.includes('Database Agent'));
  assert.ok(plan.selectedAgents.includes('Security Agent'));
  assert.equal(plan.skipReview, false);
});

test('preferredProvider and preferredModel prioritize requested configured model with fallback intact', () => {
  const req = baseReq({
    mode: 'build',
    prompt: 'Add a full dashboard with authentication, database schema, and payment checkout',
    preferredProvider: 'gemini',
    preferredModel: 'gemini-4-argon',
  });
  const plan = planExecutionStrategy(req, {
    geminiApiKey: 'gem-key',
    deepseekApiKey: 'ds-key',
    coderModel: 'deepseek-chat',
    tierGeminiModel: 'gemini-4-hydrogen',
    fallbackGeminiModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
  });

  assert.equal(plan.modelRoute.coder[0]?.provider, 'gemini');
  assert.equal(plan.modelRoute.coder[0]?.model, 'gemini-4-argon');
  assert.ok(plan.modelRoute.coder.length >= 2);
});

test('runStaticCodeReview flags direct innerHTML assignment and unparameterized SQL templates', () => {
  const review = runStaticCodeReview([
    {
      path: 'src/server/users.ts',
      action: 'update',
      content: 'const q = `SELECT * FROM users WHERE id = ${userId}`; el.innerHTML = name;',
    },
  ]);

  assert.equal(review.passed, false);
  assert.ok(review.warnings.some((w) => /innerHTML/i.test(w)));
  assert.ok(review.warnings.some((w) => /SQL/i.test(w)));
});

test('validateAIBuildRequest accepts chat mode, preserves metadata fields, and rejects invalid modes', () => {
  let nextCalled = false;
  let statusCode = 200;
  let jsonPayload: unknown = null;

  const mockRes = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      jsonPayload = payload;
      return this;
    },
  };

  const validReq = {
    body: {
      projectId: 'proj-42',
      prompt: 'How should I structure my API routes?',
      mode: 'chat',
      preferredProvider: 'gemini',
      preferredModel: 'gemini-4-hydrogen',
      approvedPlan: 'Step 1: Create routes',
    },
  };

  validateAIBuildRequest(validReq as never, mockRes as never, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(statusCode, 200);
  const body = validReq.body as Record<string, unknown>;
  assert.equal(body.projectId, 'proj-42');
  assert.equal(body.mode, 'chat');
  assert.equal(body.preferredProvider, 'gemini');
  assert.equal(body.preferredModel, 'gemini-4-hydrogen');
  assert.equal(body.approvedPlan, 'Step 1: Create routes');

  nextCalled = false;
  const invalidReq = {
    body: {
      prompt: 'Do something',
      mode: 'destroy',
    },
  };
  validateAIBuildRequest(invalidReq as never, mockRes as never, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 400);
  assert.ok(jsonPayload && typeof jsonPayload === 'object');
});

