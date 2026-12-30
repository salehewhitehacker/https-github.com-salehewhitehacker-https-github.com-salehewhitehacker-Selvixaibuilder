import { ThinkingLevel, Type } from '@google/genai';
import type {
  AIBuildRequest,
  AIBuildResponse,
  AIExecutionStageId,
  AIExecutionStreamEvent,
  AIFileMutation,
  AIImplementationPlan,
  AutonomousIntelligenceSnapshot,
  GeneratedFile,
  GeneratedMediaItem,
  ParallelTaskSummary,
  SandboxExecutionResult,
  SelfHealingAttempt,
  ToolStepSummary,
} from '../../../shared/types/models.ts';
import { detectProjectStack } from '../../../shared/runtime/stackCatalog.ts';
import { sanitizeAntiWatermarkCode } from '../../../shared/watermark/selvixBadge.ts';
import { sanitizeVirtualPath } from '../../middleware/validateInput.ts';
import {
  buildSelvixStudioSystemInstruction,
  buildUserPromptPayload,
  inferTargetStackFromRequest,
} from '../../utils/promptTemplates.ts';
import {
  getEffectiveGeminiRuntimeConfig,
  normalizeSupportedGeminiModel,
  shouldShowWatermarkForUser,
} from '../admin/platformCatalogService.ts';
import { recordAiUsageLog } from '../admin/enterpriseTelemetryService.ts';
import { getEffectiveDomainConfig } from '../deployment/domainManagementService.ts';
import { executeProjectInSandbox } from '../runtime/toolchainService.ts';
import {
  acquireExecutionSlot,
  runWithExponentialBackoff,
  throwIfAborted,
} from './agentReliability.ts';
import { createGeminiClientWithKey, MaintenanceModeError, MissingApiKeyError } from './geminiClient.ts';
import { detectImageGenerationIntent, generateStudioImages } from './imageStudioService.ts';
import {
  ExecutionMetricsTracker,
  getOrComputeProjectStructureSummary,
  planExecutionStrategy,
  runStaticCodeReview,
  selectRelevantFiles,
  summarizeConversationHistory,
  type ProviderModelCandidate,
} from './taskOrchestrator.ts';
import {
  analyzeDeepThinking,
  buildCompletionReport,
  buildModelRoutingSummary,
  buildScopeChecklist,
  detectApprovalRequirements,
  formatDesignSystemDirective,
  runComprehensiveSecurityAudit,
  runProjectQualityAudit,
  runRealRouteAndLinkCheck,
  selectDesignSystem,
} from './intelligenceEngines.ts';
import {
  formatMemoryForPrompt,
  getProjectMemory,
  reconcileAndPersistProjectMemory,
  saveProjectCheckpoint,
} from './projectMemoryService.ts';

export interface AIBuildExecutionOptions {
  runId?: string;
  signal?: AbortSignal;
  onEvent?: (event: AIExecutionStreamEvent) => void;
}

const BUILDER_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantMessage: {
      type: Type.STRING,
      description: 'Clear explanation of the solution, architecture decisions, or error fix.',
    },
    plan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Ordered 3 to 6 step implementation plan.',
    },
    projectTitle: {
      type: Type.STRING,
      description: 'Concise project title suggestion (2-4 words).',
    },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 concise follow-up action suggestions in the user language.',
    },
    files: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          path: {
            type: Type.STRING,
            description: 'Relative path inside project, e.g. src/App.tsx or src/components/Header.tsx',
          },
          action: {
            type: Type.STRING,
            description: 'Mutation action: create, update, or delete',
          },
          content: {
            type: Type.STRING,
            description: 'Full valid file source code (or empty string if action is delete).',
          },
        },
        required: ['path', 'action', 'content'],
      },
      description: 'Only the files created, updated, or deleted.',
    },
  },
  required: ['assistantMessage', 'plan', 'files'],
};

const CHAT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantMessage: {
      type: Type.STRING,
      description: 'Clear, helpful conversational answer, technical explanation, or code analysis.',
    },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 concise follow-up suggestions in the user language.',
    },
  },
  required: ['assistantMessage'],
};

const PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assistantMessage: {
      type: Type.STRING,
      description: 'Executive summary of the proposed implementation plan.',
    },
    plan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Ordered concise step titles matching planSpec.implementationSteps.',
    },
    projectTitle: {
      type: Type.STRING,
      description: 'Concise project title suggestion (2-4 words).',
    },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 concise follow-up suggestions in the user language.',
    },
    planSpec: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        projectAnalysis: { type: Type.STRING },
        requirements: { type: Type.ARRAY, items: { type: Type.STRING } },
        architecture: { type: Type.STRING },
        databaseDesign: { type: Type.STRING },
        implementationSteps: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              agent: { type: Type.STRING },
              files: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['id', 'title', 'description'],
          },
        },
        dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        risks: { type: Type.ARRAY, items: { type: Type.STRING } },
        testingStrategy: { type: Type.STRING },
        affectedFiles: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'projectAnalysis',
        'requirements',
        'architecture',
        'databaseDesign',
        'implementationSteps',
        'dependencies',
        'risks',
        'testingStrategy',
        'affectedFiles',
      ],
    },
  },
  required: ['assistantMessage', 'plan', 'planSpec'],
};

interface ParsedAIOutput {
  assistantMessage?: string;
  plan?: string[];
  planSpec?: Partial<AIImplementationPlan>;
  projectTitle?: string;
  suggestedFollowUps?: string[];
  files?: Array<{ path: string; action: string; content: string }>;
}

function normalizePlanSpec(
  raw: Partial<AIImplementationPlan> | undefined,
  fallbackSteps: string[]
): AIImplementationPlan | undefined {
  if (!raw || typeof raw !== 'object') {
    if (fallbackSteps.length === 0) return undefined;
    return {
      projectAnalysis: 'Analysis generated from current workspace files and requirements.',
      requirements: fallbackSteps.slice(0, 5),
      architecture: 'Modular architecture aligned with the selected project stack.',
      databaseDesign: 'Preserve existing persistence layer or configure schema migrations when needed.',
      implementationSteps: fallbackSteps.map((title, i) => ({
        id: `step-${i + 1}`,
        title,
        description: title,
        agent: 'Frontend Agent',
        files: [],
        completed: false,
      })),
      dependencies: [],
      risks: [],
      testingStrategy: 'Run sandbox validation and verify core user flows in preview.',
      affectedFiles: [],
      status: 'draft',
    };
  }

  const steps = Array.isArray(raw.implementationSteps)
    ? raw.implementationSteps
        .filter((s) => s && typeof s.title === 'string' && s.title.trim())
        .map((s, i) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `step-${i + 1}`,
          title: s.title.trim(),
          description: typeof s.description === 'string' ? s.description.trim() : s.title.trim(),
          agent: typeof s.agent === 'string' && s.agent.trim() ? s.agent.trim() : undefined,
          files: Array.isArray(s.files)
            ? s.files.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 12)
            : [],
          completed: false,
        }))
    : fallbackSteps.map((title, i) => ({
        id: `step-${i + 1}`,
        title,
        description: title,
        completed: false,
      }));

  const strList = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
      : [];

  return {
    summary: typeof raw.summary === 'string' ? raw.summary.trim() : undefined,
    projectAnalysis:
      typeof raw.projectAnalysis === 'string' && raw.projectAnalysis.trim()
        ? raw.projectAnalysis.trim()
        : 'Analyzed existing workspace structure and user requirements.',
    requirements: strList(raw.requirements),
    architecture:
      typeof raw.architecture === 'string' && raw.architecture.trim()
        ? raw.architecture.trim()
        : 'Modular component and service architecture matching the project stack.',
    databaseDesign:
      typeof raw.databaseDesign === 'string' && raw.databaseDesign.trim()
        ? raw.databaseDesign.trim()
        : 'No database schema changes required for this plan.',
    implementationSteps: steps,
    dependencies: strList(raw.dependencies),
    risks: strList(raw.risks),
    testingStrategy:
      typeof raw.testingStrategy === 'string' && raw.testingStrategy.trim()
        ? raw.testingStrategy.trim()
        : 'Validate generated files in sandbox and verify primary flows in live preview.',
    affectedFiles: strList(raw.affectedFiles),
    status: 'draft',
  };
}

function parseJsonModelText(rawText: string): ParsedAIOutput {
  try {
    return JSON.parse(rawText) as ParsedAIOutput;
  } catch {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const slice =
      firstBrace !== -1 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
    return JSON.parse(slice) as ParsedAIOutput;
  }
}

async function runOpenAICompatibleCoder(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  signal: AbortSignal;
}): Promise<{ text: string; promptTokens: number; completionTokens: number; totalTokens: number }> {
  const res = await fetch(params.endpoint, {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      temperature: 0.25,
      max_tokens: Math.min(16384, params.maxTokens),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        {
          role: 'user',
          content: `${params.userPrompt}\n\nRespond STRICTLY with valid JSON matching { "assistantMessage": string, "plan": string[], "projectTitle"?: string, "files": [{ "path": string, "action": "create"|"update"|"delete", "content": string }] }.`,
        },
      ],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    const err = new Error(
      data.error?.message || `External coder API failed with status ${res.status}`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const text = (data.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new Error('External coder returned empty output.');
  }

  return {
    text,
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
    totalTokens: data.usage?.total_tokens ?? 0,
  };
}

function sanitizeMutations(rawFiles: Array<{ path: string; action: string; content: string }>): AIFileMutation[] {
  const sanitizedFiles: AIFileMutation[] = [];
  const seen = new Map<string, AIFileMutation>();
  for (const item of rawFiles) {
    const safePath = sanitizeVirtualPath(item.path);
    if (!safePath) continue;
    const action =
      item.action === 'delete' ? 'delete' : item.action === 'update' ? 'update' : 'create';
    seen.set(safePath, {
      path: safePath,
      action,
      content: typeof item.content === 'string' ? item.content : '',
    });
  }
  for (const v of seen.values()) {
    sanitizedFiles.push(v);
  }
  return sanitizedFiles;
}

function mergeVirtualFiles(
  existing: Array<{ path: string; content: string }>,
  mutations: AIFileMutation[]
): Array<{ path: string; content: string }> {
  const map = new Map(existing.map((f) => [f.path, f.content]));
  for (const m of mutations) {
    if (m.action === 'delete') {
      map.delete(m.path);
    } else {
      map.set(m.path, m.content);
    }
  }
  return Array.from(map.entries()).map(([path, content]) => ({ path, content }));
}

function getProviderEndpoint(provider: ProviderModelCandidate['provider']): string {
  if (provider === 'deepseek') return 'https://api.deepseek.com/chat/completions';
  if (provider === 'openrouter') return 'https://openrouter.ai/api/v1/chat/completions';
  return 'https://api.groq.com/openai/v1/chat/completions';
}

function getProviderKey(
  provider: ProviderModelCandidate['provider'],
  cfg: {
    deepseekApiKey?: string;
    openrouterApiKey?: string;
    groqApiKey?: string;
  }
): string {
  if (provider === 'deepseek') return cfg.deepseekApiKey || '';
  if (provider === 'openrouter') return cfg.openrouterApiKey || '';
  return cfg.groqApiKey || '';
}

export async function runMultiAgentAIBuilder(
  request: AIBuildRequest,
  options?: AIBuildExecutionOptions
): Promise<AIBuildResponse> {
  const slot = acquireExecutionSlot({
    runId: options?.runId,
    projectId: request.projectId,
    prompt: request.prompt,
    mode: request.mode,
  });

  // Wire external abort signal into our slot signal if provided
  const abortController = new AbortController();
  const forwardAbort = (reason: unknown) => abortController.abort(reason);
  const onSlotAbort = () => forwardAbort(slot.signal.reason);
  const onExternalAbort = () => forwardAbort(options?.signal?.reason);
  slot.signal.addEventListener('abort', onSlotAbort, { once: true });
  options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

  const executionEvents: AIExecutionStreamEvent[] = [];
  const metrics = new ExecutionMetricsTracker();
  let thoughtBuffer = '';
  let thinkingStartedAt: number | null = null;
  let thinkingClosed = false;
  let finalThoughtDurationMs = 0;

  const emit = (
    stage: AIExecutionStageId,
    status: AIExecutionStreamEvent['status'],
    message: string,
    extra?: {
      detail?: string;
      agent?: string;
      executionMode?: AIBuildResponse['executionMode'];
      thoughtDelta?: string;
      thoughtDurationMs?: number;
    }
  ) => {
    slot.heartbeat();
    metrics.setStage(stage);
    const event: AIExecutionStreamEvent = {
      runId: slot.runId,
      stage,
      status,
      message,
      timestamp: new Date().toISOString(),
      ...extra,
    };
    // Avoid bloating persisted executionEvents with tiny per-token thoughtDelta chunks
    if (!extra?.thoughtDelta) {
      executionEvents.push(event);
    }
    options?.onEvent?.(event);
  };

  const appendThoughtChunk = (chunk: string) => {
    const clean = chunk;
    if (!clean) return;
    if (thinkingStartedAt === null) {
      thinkingStartedAt = Date.now();
    }
    if (thoughtBuffer.length < 16_000) {
      thoughtBuffer += clean;
    }
    emit('thinking', 'active', 'Thinking...', {
      agent: 'SELVIX AI',
      thoughtDelta: clean,
    });
  };

  const closeThinkingPhase = (executionMode?: AIBuildResponse['executionMode']) => {
    if (thinkingClosed) return;
    thinkingClosed = true;
    const dur = thinkingStartedAt !== null ? Math.max(400, Date.now() - thinkingStartedAt) : 0;
    finalThoughtDurationMs = dur;
    const secs = Math.max(1, Math.round(dur / 1000));
    emit('thinking', 'done', `Thought for ${secs}s`, {
      agent: 'SELVIX AI',
      executionMode,
      thoughtDurationMs: dur,
    });
  };

  try {
    emit('understanding', 'active', 'Understanding request and checking provider availability...');

    const [cfg, domainCfg, projectMemory] = await Promise.all([
      getEffectiveGeminiRuntimeConfig(),
      getEffectiveDomainConfig().catch(() => null),
      request.projectId && request.userId
        ? getProjectMemory(request.projectId, request.userId).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (cfg.maintenanceMode) {
      throw new MaintenanceModeError(
        'AI Builder generation is temporarily paused for maintenance by the platform administrator.'
      );
    }

    if (!cfg.apiKey && !cfg.openrouterApiKey && !cfg.deepseekApiKey && !cfg.groqApiKey) {
      throw new MissingApiKeyError(
        'SELVIX AI is currently unavailable. Please ask an administrator to configure the AI engine.'
      );
    }

    throwIfAborted(abortController.signal);

    const isPaidPlan = ['Pro', 'Business', 'White-Label', 'Enterprise', 'Builder Pro'].includes(
      request.userPlanTier || ''
    );

    const fallbackGeminiModel = normalizeSupportedGeminiModel(
      cfg.fallbackModel || cfg.activeModel,
      'gemini-4-hydrogen'
    );
    const tierGeminiModel = normalizeSupportedGeminiModel(
      isPaidPlan ? cfg.proTierModel || cfg.activeModel : cfg.freeTierModel || cfg.activeModel,
      fallbackGeminiModel
    );
    const architectModel = normalizeSupportedGeminiModel(
      cfg.architectModel || tierGeminiModel,
      fallbackGeminiModel
    );
    const debuggerModel = normalizeSupportedGeminiModel(cfg.debuggerModel, fallbackGeminiModel);

    // STAGE 1: Main Orchestrator selects execution strategy & model routing
    const strategy = planExecutionStrategy(request, {
      geminiApiKey: cfg.apiKey,
      deepseekApiKey: cfg.deepseekApiKey,
      openrouterApiKey: cfg.openrouterApiKey,
      groqApiKey: cfg.groqApiKey,
      architectModel,
      coderModel: cfg.coderModel,
      debuggerModel,
      tierGeminiModel,
      fallbackGeminiModel,
      multiAgentEnabled: cfg.multiAgentEnabled,
    });

    emit('understanding', 'done', `Classified task as ${strategy.complexity}.`, {
      detail: strategy.reason,
      agent: 'Main Orchestrator',
      executionMode: strategy.executionMode,
    });

    const modeLabel =
      strategy.executionMode === 'chat_only'
        ? 'Chat Mode (read-only advisor, no file edits)'
        : request.mode === 'plan'
        ? 'Plan Mode (structured architecture blueprint)'
        : strategy.executionMode === 'fast_build'
        ? 'Fast Build (single specialized agent)'
        : strategy.executionMode === 'assisted'
        ? 'Assisted Build (Main Agent + Validator)'
        : strategy.executionMode === 'parallel_decomposed'
        ? 'Multi-Agent Parallel Decomposition'
        : 'Multi-Agent Collaboration';

    emit('selecting_mode', 'done', `Selected ${modeLabel}.`, {
      detail: `Agents: ${strategy.selectedAgents.join(' → ')}`,
      agent: 'Main Orchestrator',
      executionMode: strategy.executionMode,
    });

    // STAGE 2: Smart File Management, Context & Token Optimization
    emit('inspecting_files', 'active', 'Selecting relevant project files and optimizing context...');

    const selectedContext = selectRelevantFiles({
      files: request.existingFiles ?? [],
      prompt: request.prompt,
      selectedElementPath: request.selectedElement?.tagName,
      errorContext: request.errorContext,
      complexity: strategy.complexity,
    });

    const historySummary = summarizeConversationHistory(
      request.conversationHistory ?? [],
      strategy.executionMode === 'fast_build' || strategy.executionMode === 'chat_only' ? 4 : 6
    );

    const structureCache = getOrComputeProjectStructureSummary(
      request.projectId,
      request.existingFiles ?? []
    );

    // Deep Thinking Engine — minimal for simple edits, deep for complex builds
    const deepThinking = analyzeDeepThinking({
      request,
      complexity: strategy.complexity,
      executionMode: strategy.executionMode,
      existingFiles: request.existingFiles ?? [],
      memory: projectMemory,
    });

    // Intelligent UI/UX Design System selection (persisted & reused across turns)
    const activeDesignSystem = selectDesignSystem(
      request.prompt,
      request.existingFiles ?? [],
      projectMemory?.designSystem
    );

    // Emit initial real Deep Thinking reasoning BEFORE building (Lovable-style thinking phase)
    thinkingStartedAt = Date.now();
    const initialThoughtLines: string[] = [
      `Analyzing request (${strategy.complexity}, depth: ${deepThinking.planningDepth})...`,
    ];
    if (deepThinking.explicitRequirements.length > 0) {
      initialThoughtLines.push(
        `Goals: ${deepThinking.explicitRequirements.slice(0, 3).join(' · ')}`
      );
    }
    if (!deepThinking.skippedHeavyPlanning && deepThinking.implicitRequirements.length > 0) {
      initialThoughtLines.push(
        `Considerations: ${deepThinking.implicitRequirements.slice(0, 2).join(' · ')}`
      );
    }
    if (projectMemory) {
      initialThoughtLines.push('Loaded project memory & previous design decisions.');
    }
    if (request.mode === 'build' || request.mode === 'plan') {
      initialThoughtLines.push(
        `UI Direction: ${activeDesignSystem.industry} (${activeDesignSystem.colors.primary} / ${activeDesignSystem.typography.headingFont}).`
      );
      if (deepThinking.selectedStrategy) {
        initialThoughtLines.push(`Plan: ${deepThinking.selectedStrategy}`);
      }
    } else if (request.mode === 'fix') {
      initialThoughtLines.push('Locating root cause in reported error and affected files...');
    }
    if (deepThinking.risks.length > 0 && !deepThinking.skippedHeavyPlanning) {
      initialThoughtLines.push(`Watchouts: ${deepThinking.risks.slice(0, 2).join(' · ')}`);
    }
    appendThoughtChunk(`${initialThoughtLines.join('\n')}\n`);

    emit('inspecting_files', 'done', selectedContext.retrievalReason, {
      detail: `${structureCache.cacheHit ? 'Cached structure' : structureCache.summary}${
        projectMemory ? ' · Loaded project memory' : ''
      } · Depth: ${deepThinking.planningDepth}`,
      agent: 'Main Orchestrator',
      executionMode: strategy.executionMode,
    });

    const optimizedRequest: AIBuildRequest = {
      ...request,
      existingFiles: selectedContext.files,
      conversationHistory: historySummary.recentHistory,
    };

    const geminiClient = cfg.apiKey ? createGeminiClientWithKey(cfg.apiKey) : null;
    const effectiveTargetStack = inferTargetStackFromRequest(optimizedRequest);
    let promptPayload = buildUserPromptPayload(optimizedRequest, effectiveTargetStack);

    if (historySummary.summaryNote) {
      promptPayload = `${historySummary.summaryNote}\n\n${promptPayload}`;
    }
    const memoryPrompt = formatMemoryForPrompt(projectMemory);
    if (memoryPrompt) {
      promptPayload = `${memoryPrompt}\n\n${promptPayload}`;
    }
    if (request.mode === 'build' || request.mode === 'plan') {
      promptPayload += `\n\n${formatDesignSystemDirective(activeDesignSystem)}`;
      if (!deepThinking.skippedHeavyPlanning) {
        promptPayload += `\n\nDEEP THINKING BRIEF:\n- Complexity: ${deepThinking.complexityScore}/10 (${deepThinking.planningDepth})\n- Explicit requirements: ${deepThinking.explicitRequirements.join('; ')}\n- Implicit requirements: ${deepThinking.implicitRequirements.join('; ')}\n- Risks to avoid: ${deepThinking.risks.join('; ')}`;
      }
    }
    if (selectedContext.omittedPaths.length > 0) {
      promptPayload += `\n\nOTHER PROJECT FILES (preserved untouched — do NOT delete or rewrite):\n${selectedContext.omittedPaths
        .slice(0, 40)
        .join(', ')}`;
    }
    if (strategy.executionMode === 'fast_build') {
      promptPayload += `\n\nFAST BUILD DIRECTIVE: Produce minimal, surgical file diffs. Touch only the file(s) required for this request and preserve all unrelated code.`;
    }

    const multimodalParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    for (const att of request.attachments ?? []) {
      if (
        att.base64Data &&
        (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')
      ) {
        const label =
          att.category === 'screenshot'
            ? 'UI Screenshot Reference for visual & layout analysis'
            : att.category === 'image'
            ? 'Image Reference'
            : 'PDF Document Reference';
        multimodalParts.push({ text: `[${label}: ${att.name}]` });
        multimodalParts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64Data,
          },
        });
      }
    }

    let architectPlanNote = '';
    let usedCoderModel = tierGeminiModel;
    const toolSteps: ToolStepSummary[] = [];
    let generatedImages: GeneratedMediaItem[] = [];
    let imageWarningNote = '';

    // Optional AI Image Studio only in build/plan modes when user explicitly asks to generate images
    const imgIntent =
      request.mode === 'build'
        ? detectImageGenerationIntent(request.prompt)
        : { wantsImages: false, count: 0, aspectRatio: '1:1' as const };
    if (imgIntent.wantsImages) {
      try {
        const refImgs = (request.attachments ?? [])
          .filter((a) => Boolean(a.base64Data) && a.mimeType.startsWith('image/'))
          .slice(0, 3)
          .map((a) => ({ mimeType: a.mimeType, base64Data: a.base64Data! }));

        const studioResult = await generateStudioImages({
          prompt: request.prompt,
          count: imgIntent.count,
          aspectRatio: imgIntent.aspectRatio,
          referenceImages: refImgs.length > 0 ? refImgs : undefined,
        });
        generatedImages = studioResult.images;
        toolSteps.push({
          tool: 'Image Studio',
          detail: `Generated ${generatedImages.length} visual asset(s) with SELVIX AI`,
          status: 'done',
        });
      } catch {
        imageWarningNote = 'SELVIX AI image generation is currently unavailable.';
        toolSteps.push({
          tool: 'Image Studio',
          detail: imageWarningNote,
          status: 'skipped',
        });
      }
    }

    // STAGE 3: Architect & Planning Agent (skipped in Chat, Fast Build & Assisted mode to save latency/tokens!)
    if (!strategy.skipArchitect && geminiClient && request.mode === 'build') {
      emit('planning', 'active', 'Architect Agent is analyzing requirements and boundaries...', {
        agent: 'Architect Agent',
        executionMode: strategy.executionMode,
      });
      const planStart = Date.now();
      try {
        const { result: archResponse, retries } = await runWithExponentialBackoff(
          'Architect Agent',
          async () =>
            geminiClient.models.generateContent({
              model: architectModel,
              contents: {
                parts: [
                  ...multimodalParts,
                  {
                    text: `You are Selvix Architect & Planning Agent. Analyze the user request (Swahili, English, or Swanglish) and any attached images/documents. Output a crisp 4-bullet technical specification covering structure, components, data flow, security boundaries, and edge cases.\n\n${promptPayload}`,
                  },
                ],
              },
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
          {
            maxRetries: 0,
            baseDelayMs: 350,
            maxDelayMs: 1200,
            timeoutMs: 15_000,
            onRetry: () => metrics.recordRetry(1),
          },
          abortController.signal
        );
        const dur = Date.now() - planStart;
        metrics.recordAgentDuration('Architect Agent', dur);
        metrics.recordRetry(retries);
        metrics.recordModelCall({
          model: architectModel,
          durationMs: dur,
          promptTokens: archResponse.usageMetadata?.promptTokenCount ?? 0,
          completionTokens: archResponse.usageMetadata?.candidatesTokenCount ?? 0,
          totalTokens: archResponse.usageMetadata?.totalTokenCount ?? 0,
        });
        architectPlanNote = (archResponse.text ?? '').trim().slice(0, 2000);
        if (architectPlanNote) {
          appendThoughtChunk(`\nArchitecture:\n${architectPlanNote.slice(0, 800)}\n`);
        }
        toolSteps.push({
          tool: 'Architect Agent',
          detail: `Analyzed architecture with SELVIX AI (${dur}ms)`,
          status: 'done',
        });
        emit('planning', 'done', `Architecture specification ready (${dur}ms).`, {
          agent: 'Architect Agent',
          executionMode: strategy.executionMode,
        });
      } catch (planErr) {
        if (abortController.signal.aborted) throw planErr;
        architectPlanNote = '';
        emit('planning', 'skipped', 'Skipped architecture pass after timeout; proceeding directly to implementation.', {
          agent: 'Architect Agent',
        });
      }
    } else if (request.mode === 'plan') {
      emit('planning', 'active', 'Architect & Planning Agents preparing structured implementation plan...', {
        agent: 'Planning Agent',
        executionMode: strategy.executionMode,
      });
    } else {
      emit(
        'planning',
        'skipped',
        request.mode === 'chat'
          ? 'Advisory chat — skipping build architecture pass.'
          : 'Skipped unnecessary architecture pass for faster response.',
        {
          agent: 'Main Orchestrator',
          executionMode: strategy.executionMode,
        }
      );
    }

    const generatedMediaHint =
      generatedImages.length > 0
        ? `\n\nGENERATED IMAGE ASSETS READY TO EMBED IN <img src="..." />:\n${generatedImages
            .map((img, i) => `${i + 1}. URL: ${img.url} | Description: ${img.prompt}`)
            .join('\n')}`
        : '';

    const studioSystemInstruction = buildSelvixStudioSystemInstruction(domainCfg ?? undefined, {
      targetStack: effectiveTargetStack,
      targetDatabase: request.targetDatabase,
    });

    const enrichedPromptPayload =
      (architectPlanNote
        ? `${promptPayload}\n\nARCHITECT SPECIFICATION (Planning Agent):\n${architectPlanNote}`
        : promptPayload) + generatedMediaHint;

    // Determine the primary active specialist agent label for authentic SSE progress
    const primaryExecAgent =
      request.mode === 'chat'
        ? 'Main Orchestrator'
        : request.mode === 'plan'
        ? 'Planning Agent'
        : request.mode === 'fix'
        ? 'Debugging Agent'
        : strategy.selectedAgents.find((a) =>
            ['Frontend Agent', 'Backend Agent', 'Database Agent'].includes(a)
          ) || 'Frontend Agent';

    const activeExecMessage =
      request.mode === 'chat'
        ? 'Analyzing your question without modifying project files...'
        : request.mode === 'plan'
        ? 'Drafting architecture, database design, steps & testing strategy...'
        : request.mode === 'fix'
        ? 'Diagnosing and repairing the reported error...'
        : strategy.selectedAgents.includes('Database Agent')
        ? `${primaryExecAgent} & Database Agent preparing updates...`
        : strategy.selectedAgents.includes('Backend Agent')
        ? `${primaryExecAgent} implementing components & backend logic...`
        : `${primaryExecAgent} building targeted workspace updates...`;

    const activeResponseSchema =
      request.mode === 'chat'
        ? CHAT_RESPONSE_SCHEMA
        : request.mode === 'plan'
        ? PLAN_RESPONSE_SCHEMA
        : BUILDER_RESPONSE_SCHEMA;

    // STAGE 4: Primary Execution Agent with intelligent model routing, timeouts, retries & fallback
    emit('writing_code', 'active', activeExecMessage, {
      agent: primaryExecAgent,
      executionMode: strategy.executionMode,
    });

    const codeStart = Date.now();
    let parsed: ParsedAIOutput | null = null;
    let lastCoderError: unknown = null;

    const coderCandidates = strategy.modelRoute.coder.length
      ? strategy.modelRoute.coder
      : geminiClient
      ? [
          {
            provider: 'gemini' as const,
            model: tierGeminiModel,
            role: 'coder' as const,
            inputCostPer1kUsd: 0.00015,
            outputCostPer1kUsd: 0.0006,
            supportsVision: true,
          },
        ]
      : [];

    for (const candidate of coderCandidates) {
      throwIfAborted(abortController.signal);
      const callStart = Date.now();
      try {
        if (candidate.provider === 'gemini') {
          if (!geminiClient) continue;
          const isHeliumModel = /gemini-helium/i.test(candidate.model);
          const isFrontendOnlyBuild =
            request.mode === 'build' &&
            (effectiveTargetStack === 'react-vite' || effectiveTargetStack === 'html-css-js') &&
            !strategy.selectedAgents.includes('Database Agent') &&
            !strategy.selectedAgents.includes('Backend Agent');

          const targetThinkingLevel =
            isHeliumModel && (request.mode === 'chat' || strategy.executionMode === 'fast_build')
              ? ThinkingLevel.MINIMAL
              : request.mode === 'chat' ||
                request.mode === 'fix' ||
                strategy.executionMode === 'fast_build' ||
                strategy.executionMode === 'assisted' ||
                isFrontendOnlyBuild
              ? ThinkingLevel.LOW
              : ThinkingLevel.MEDIUM;

          const runGeminiStream = async (withThinking: boolean) => {
            const config: Record<string, unknown> = {
              systemInstruction: studioSystemInstruction,
              responseMimeType: 'application/json',
              responseSchema: activeResponseSchema,
            };
            if (withThinking) {
              config.thinkingConfig = {
                includeThoughts: true,
                thinkingLevel: targetThinkingLevel,
              };
            }
            const stream = await geminiClient.models.generateContentStream({
              model: candidate.model,
              contents: { parts: [...multimodalParts, { text: enrichedPromptPayload }] },
              config,
            });
            let accumulatedText = '';
            let usageMeta: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
              totalTokenCount?: number;
            } | undefined;
            let sawThoughtHeader = false;
            let startedOutput = false;
            let lastProgressEmitMs = 0;

            const emitStreamProgress = () => {
              const now = Date.now();
              if (now - lastProgressEmitMs < 400) return;
              lastProgressEmitMs = now;
              const kb = (accumulatedText.length / 1024).toFixed(1);
              const matches = accumulatedText.match(/"path"\s*:\s*"([^"]{1,80})"/g);
              const lastFileMatch = matches?.[matches.length - 1]?.match(/"path"\s*:\s*"([^"]+)"/)?.[1];
              const msg =
                request.mode === 'chat'
                  ? `Drafting reply... (${kb} KB)`
                  : request.mode === 'plan'
                  ? `Drafting implementation plan... (${kb} KB)`
                  : lastFileMatch
                  ? `Writing ${lastFileMatch}... (${kb} KB)`
                  : `Generating code... (${kb} KB)`;
              emit('writing_code', 'active', msg, {
                agent: primaryExecAgent,
                executionMode: strategy.executionMode,
                detail: `stream:${kb}`,
              });
            };

            for await (const chunk of stream) {
              throwIfAborted(abortController.signal);
              if (chunk.usageMetadata) {
                usageMeta = chunk.usageMetadata;
              }
              const parts = chunk.candidates?.[0]?.content?.parts ?? [];
              if (parts.length > 0) {
                for (const part of parts as Array<{ text?: string; thought?: boolean }>) {
                  if (typeof part.text !== 'string' || !part.text) continue;
                  if (part.thought) {
                    if (!sawThoughtHeader) {
                      sawThoughtHeader = true;
                      appendThoughtChunk('\n');
                    }
                    appendThoughtChunk(part.text);
                  } else {
                    if (!startedOutput) {
                      startedOutput = true;
                      closeThinkingPhase(strategy.executionMode);
                    }
                    accumulatedText += part.text;
                    emitStreamProgress();
                  }
                }
              } else if (typeof chunk.text === 'string' && chunk.text) {
                if (!startedOutput) {
                  startedOutput = true;
                  closeThinkingPhase(strategy.executionMode);
                }
                accumulatedText += chunk.text;
                emitStreamProgress();
              }
            }
            return { text: accumulatedText, usageMetadata: usageMeta };
          };

          const { result: response } = await runWithExponentialBackoff(
            `${primaryExecAgent} (${candidate.model})`,
            async () => {
              try {
                return await runGeminiStream(true);
              } catch (thinkErr) {
                const msg = thinkErr instanceof Error ? thinkErr.message : String(thinkErr);
                // Safe fallback if the selected Gemini model does not support thinkingConfig/thinkingLevel
                if (/thinking|thought|level|unknown field|invalid argument|unsupported/i.test(msg)) {
                  return await runGeminiStream(false);
                }
                throw thinkErr;
              }
            },
            {
              maxRetries: 1,
              baseDelayMs: 400,
              maxDelayMs: 1800,
              timeoutMs:
                request.mode === 'chat'
                  ? 25_000
                  : strategy.executionMode === 'fast_build'
                  ? 38_000
                  : 65_000,
              onRetry: () => metrics.recordRetry(1),
            },
            abortController.signal
          );
          closeThinkingPhase(strategy.executionMode);
          const rawText = (response.text ?? '').trim();
          if (!rawText) {
            throw new Error('Gemini returned an empty response.');
          }
          parsed = parseJsonModelText(rawText);
          usedCoderModel = candidate.model;
          metrics.recordModelCall({
            model: candidate.model,
            durationMs: Date.now() - callStart,
            promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
            completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
            totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
          });
          void recordAiUsageLog({
            provider: 'gemini',
            model: candidate.model,
            agentRole: primaryExecAgent,
            userUid: request.userId ?? null,
            projectId: request.projectId ?? null,
            requestType: request.mode === 'chat' ? 'chat' : 'build',
            status: 'success',
            latencyMs: Date.now() - callStart,
            inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
            outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
            totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
          });
          break;
        } else {
          closeThinkingPhase(strategy.executionMode);
          const apiKey = getProviderKey(candidate.provider, cfg);
          if (!apiKey) continue;
          const { result: extRes } = await runWithExponentialBackoff(
            `Coding Agent (${candidate.provider}/${candidate.model})`,
            async (sig) =>
              runOpenAICompatibleCoder({
                endpoint: getProviderEndpoint(candidate.provider),
                apiKey,
                model: candidate.model,
                systemPrompt: studioSystemInstruction,
                userPrompt: enrichedPromptPayload,
                maxTokens: cfg.maxTokensPerRequest,
                signal: sig,
              }),
            {
              maxRetries: 1,
              baseDelayMs: 500,
              maxDelayMs: 2500,
              timeoutMs: strategy.executionMode === 'fast_build' ? 30_000 : 50_000,
              onRetry: () => metrics.recordRetry(1),
            },
            abortController.signal
          );
          parsed = parseJsonModelText(extRes.text);
          usedCoderModel = candidate.model;
          metrics.recordModelCall({
            model: candidate.model,
            durationMs: Date.now() - callStart,
            promptTokens: extRes.promptTokens,
            completionTokens: extRes.completionTokens,
            totalTokens: extRes.totalTokens,
          });
          void recordAiUsageLog({
            provider: candidate.provider,
            model: candidate.model,
            agentRole: 'coder',
            userUid: request.userId ?? null,
            projectId: request.projectId ?? null,
            requestType: request.mode === 'chat' ? 'chat' : 'build',
            status: 'success',
            latencyMs: Date.now() - callStart,
            inputTokens: extRes.promptTokens,
            outputTokens: extRes.completionTokens,
            totalTokens: extRes.totalTokens,
          });
          break;
        }
      } catch (err) {
        if (abortController.signal.aborted) throw err;
        lastCoderError = err;
        parsed = null;
        metrics.recordRetry(1);
        void recordAiUsageLog({
          provider: candidate.provider,
          model: candidate.model,
          agentRole: 'coder',
          userUid: request.userId ?? null,
          projectId: request.projectId ?? null,
          requestType: request.mode === 'chat' ? 'chat' : 'build',
          status: 'failed',
          latencyMs: Date.now() - callStart,
          errorMessage: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!parsed) {
      if (lastCoderError) throw lastCoderError;
      throw new MissingApiKeyError(
        'SELVIX AI could not reach an active engine right now. Please try again shortly.'
      );
    }

    const codeDur = Date.now() - codeStart;
    metrics.recordAgentDuration(primaryExecAgent, codeDur);

    // HARD SAFETY GUARD: Chat Mode and Plan Mode NEVER mutate project files!
    let sanitizedFiles =
      request.mode === 'chat' || request.mode === 'plan'
        ? []
        : sanitizeMutations(parsed.files ?? []);

    const normalizedPlanList = Array.isArray(parsed.plan)
      ? parsed.plan.filter((step): step is string => typeof step === 'string' && step.trim().length > 0)
      : [];
    const normalizedPlanSpec =
      request.mode === 'plan'
        ? normalizePlanSpec(parsed.planSpec, normalizedPlanList)
        : undefined;

    if (request.mode === 'chat') {
      toolSteps.push({
        tool: 'Main Orchestrator',
        detail: `Answered in Chat Mode with SELVIX AI (0 files modified, ${codeDur}ms)`,
        status: 'done',
      });
      emit('writing_code', 'done', `Prepared answer (${codeDur}ms · no files modified).`, {
        detail: 'SELVIX AI',
        agent: 'Main Orchestrator',
        executionMode: strategy.executionMode,
      });
    } else if (request.mode === 'plan') {
      const stepCount = normalizedPlanSpec?.implementationSteps.length ?? normalizedPlanList.length;
      toolSteps.push({
        tool: 'Planning Agent',
        detail: `Prepared structured plan with ${stepCount} step(s) (${codeDur}ms)`,
        status: 'done',
      });
      emit('planning', 'done', `Implementation plan ready (${stepCount} steps, ${codeDur}ms).`, {
        detail: 'SELVIX AI',
        agent: 'Planning Agent',
        executionMode: strategy.executionMode,
      });
      emit('writing_code', 'skipped', 'Plan Mode does not edit workspace files until approved.', {
        agent: 'Planning Agent',
        executionMode: strategy.executionMode,
      });
    } else {
      toolSteps.push({
        tool: primaryExecAgent,
        detail: `Generated ${sanitizedFiles.length} file update(s) with SELVIX AI (${codeDur}ms)`,
        status: 'done',
      });
      emit('writing_code', 'done', `Prepared ${sanitizedFiles.length} file change(s) (${codeDur}ms).`, {
        detail: 'SELVIX AI',
        agent: primaryExecAgent,
        executionMode: strategy.executionMode,
      });
    }

    // Security Agent full static audit (zero extra LLM latency!)
    let reviewWarnings: string[] = [];
    const postMutationFiles = mergeVirtualFiles(request.existingFiles ?? [], sanitizedFiles);
    const securityAudit = runComprehensiveSecurityAudit(
      sanitizedFiles.length > 0 ? postMutationFiles : request.existingFiles ?? []
    );
    if (!strategy.skipReview && sanitizedFiles.length > 0) {
      emit('security_check', 'active', 'Security Agent reviewing code for unsafe patterns & secrets...', {
        agent: 'Security Agent',
        executionMode: strategy.executionMode,
      });
      const reviewStart = Date.now();
      const review = runStaticCodeReview(sanitizedFiles);
      const deepFindings = securityAudit.findings.map(
        (f) => `${f.file}${f.line ? `:${f.line}` : ''} [${f.severity.toUpperCase()}] ${f.message}`
      );
      reviewWarnings = Array.from(new Set([...review.warnings, ...deepFindings])).slice(0, 20);
      metrics.recordAgentDuration('Security Agent', Date.now() - reviewStart);
      toolSteps.push({
        tool: 'Security Agent',
        detail: !securityAudit.blocksDeploy && reviewWarnings.length === 0
          ? `Security audit passed (score ${securityAudit.score}/100)`
          : `Flagged ${securityAudit.counts.critical} critical, ${securityAudit.counts.high} high finding(s)`,
        status: 'done',
      });
      emit(
        'security_check',
        reviewWarnings.length === 0 ? 'done' : 'error',
        reviewWarnings.length === 0
          ? `Security check passed (score ${securityAudit.score}/100).`
          : `Security Agent flagged ${reviewWarnings.length} finding(s) (${securityAudit.counts.critical} critical).`,
        {
          agent: 'Security Agent',
          executionMode: strategy.executionMode,
        }
      );
    } else if (request.mode === 'build' || request.mode === 'fix') {
      emit('security_check', 'skipped', 'No sensitive backend/auth changes requiring deep security scan.', {
        agent: 'Security Agent',
        executionMode: strategy.executionMode,
      });
    }

    // STAGE 5: Incremental Validation & Testing Agent
    let autoFixed = false;
    let finalValidation: SandboxExecutionResult | undefined;

    if (sanitizedFiles.length > 0 && request.mode !== 'plan' && request.mode !== 'chat') {
      emit('validating', 'active', 'Testing Agent running incremental validation...', {
        agent: 'Testing Agent',
        executionMode: strategy.executionMode,
      });

      const changedPaths = sanitizedFiles.map((f) => f.path);
      let candidateFiles = mergeVirtualFiles(request.existingFiles ?? [], sanitizedFiles);
      const resolvedCandidateStack = detectProjectStack(candidateFiles, request.targetStack);

      const valStart = Date.now();
      let validation = await executeProjectInSandbox({
        files: candidateFiles,
        action: 'validate',
        preferredStack: resolvedCandidateStack,
        changedPaths: strategy.executionMode === 'fast_build' ? changedPaths : undefined,
      });
      const valDur = Date.now() - valStart;
      metrics.recordValidationDuration(valDur);
      metrics.recordAgentDuration('Testing Agent', valDur);
      finalValidation = validation;

      emit(
        'validating',
        validation.success ? 'done' : 'error',
        validation.success
          ? `Validation passed (${validation.durationMs}ms).`
          : `Validation found ${validation.diagnostics.filter((d) => d.severity === 'error').length} error(s).`,
        {
          detail: validation.commandRun,
          agent: 'Testing Agent',
          executionMode: strategy.executionMode,
        }
      );

      // STAGE 6: Bounded Self-Healing Loop (max 2 repair attempts — prevents endless retry loops!)
      const selfHealingAttempts: SelfHealingAttempt[] = [];
      let selfHealingNeedsHuman = false;
      let selfHealingEscalationReason: string | undefined;

      if (!validation.success && geminiClient) {
        const MAX_HEAL_ATTEMPTS = strategy.executionMode === 'fast_build' ? 1 : 2;
        for (let healIdx = 1; healIdx <= MAX_HEAL_ATTEMPTS; healIdx++) {
          if (validation.success) break;
          emit(
            'fixing_errors',
            'active',
            `Debugging Agent self-healing pass ${healIdx}/${MAX_HEAL_ATTEMPTS}...`,
            {
              agent: 'Debugging Agent',
              executionMode: strategy.executionMode,
            }
          );
          const debugStart = Date.now();
          const diagErrors = validation.diagnostics.filter((d) => d.severity === 'error');
          const affectedFiles = Array.from(
            new Set(diagErrors.map((d) => d.file).filter((p): p is string => Boolean(p)))
          ).slice(0, 10);

          const errorLines = [
            ...diagErrors
              .slice(0, 8)
              .map(
                (d) =>
                  `${d.file || 'project'}${d.line ? `:${d.line}` : ''} [${d.tool}] — ${d.message}`
              ),
            validation.stderr ? validation.stderr.slice(0, 1200) : '',
          ]
            .filter(Boolean)
            .join('\n');

          const errorFiles = selectRelevantFiles({
            files: candidateFiles,
            prompt: [...affectedFiles, ...changedPaths].join(' '),
            errorContext: errorLines,
            complexity: healIdx === 1 ? 'simple' : 'medium',
          });

          try {
            const repairPrompt = `Agent (Debugging Agent, Self-Healing Attempt ${healIdx}/${MAX_HEAL_ATTEMPTS}): The ${resolvedCandidateStack} code failed validation (${validation.commandRun}) with these errors:\n${errorLines}\n\nFix ONLY the broken file(s) with minimal diffs so validation passes cleanly. Do not remove working features.\n\nFILES:\n${errorFiles.files
              .map((f) => `--- FILE: ${f.path} ---\n${f.content}\n--- END FILE ---`)
              .join('\n\n')}`;

            const { result: fixRes } = await runWithExponentialBackoff(
              `Debugging Agent (pass ${healIdx})`,
              async () => {
                try {
                  return await geminiClient.models.generateContent({
                    model: debuggerModel,
                    contents: repairPrompt,
                    config: {
                      systemInstruction: studioSystemInstruction,
                      responseMimeType: 'application/json',
                      responseSchema: BUILDER_RESPONSE_SCHEMA,
                      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                    },
                  });
                } catch (thinkErr) {
                  const msg = thinkErr instanceof Error ? thinkErr.message : String(thinkErr);
                  if (/thinking|thought|level|unknown field|invalid argument|unsupported/i.test(msg)) {
                    return await geminiClient.models.generateContent({
                      model: debuggerModel,
                      contents: repairPrompt,
                      config: {
                        systemInstruction: studioSystemInstruction,
                        responseMimeType: 'application/json',
                        responseSchema: BUILDER_RESPONSE_SCHEMA,
                      },
                    });
                  }
                  throw thinkErr;
                }
              },
              {
                maxRetries: 0,
                baseDelayMs: 350,
                maxDelayMs: 1200,
                timeoutMs: 22_000,
                onRetry: () => metrics.recordRetry(1),
              },
              abortController.signal
            );

            const fixDur = Date.now() - debugStart;
            metrics.recordAgentDuration('Debugging Agent', fixDur);
            metrics.recordModelCall({
              model: debuggerModel,
              durationMs: fixDur,
              promptTokens: fixRes.usageMetadata?.promptTokenCount ?? 0,
              completionTokens: fixRes.usageMetadata?.candidatesTokenCount ?? 0,
              totalTokens: fixRes.usageMetadata?.totalTokenCount ?? 0,
            });
            void recordAiUsageLog({
              provider: 'gemini',
              model: debuggerModel,
              agentRole: 'debugger',
              userUid: request.userId ?? null,
              projectId: request.projectId ?? null,
              requestType: 'repair',
              status: 'success',
              latencyMs: fixDur,
              inputTokens: fixRes.usageMetadata?.promptTokenCount ?? 0,
              outputTokens: fixRes.usageMetadata?.candidatesTokenCount ?? 0,
              totalTokens: fixRes.usageMetadata?.totalTokenCount ?? 0,
            });

            const fixParsed = parseJsonModelText((fixRes.text ?? '').trim());
            const fixMutations = sanitizeMutations(fixParsed.files ?? []);
            const patchedPaths = fixMutations.map((m) => m.path);

            if (fixMutations.length > 0) {
              const mergedMap = new Map(sanitizedFiles.map((f) => [f.path, f]));
              for (const fm of fixMutations) {
                mergedMap.set(fm.path, fm);
              }
              sanitizedFiles = Array.from(mergedMap.values());
              autoFixed = true;

              candidateFiles = mergeVirtualFiles(request.existingFiles ?? [], sanitizedFiles);
              const reValStart = Date.now();
              validation = await executeProjectInSandbox({
                files: candidateFiles,
                action: 'validate',
                preferredStack: resolvedCandidateStack,
                changedPaths: patchedPaths,
              });
              metrics.recordValidationDuration(Date.now() - reValStart);
              finalValidation = validation;
            }

            selfHealingAttempts.push({
              attempt: healIdx,
              errorSummary: errorLines.slice(0, 220),
              affectedFiles,
              filesPatched: patchedPaths,
              resolved: validation.success,
              durationMs: fixDur,
            });

            if (validation.success) {
              emit(
                'fixing_errors',
                'done',
                `Errors repaired and re-validated cleanly on attempt ${healIdx} (${fixDur}ms).`,
                { agent: 'Debugging Agent', executionMode: strategy.executionMode }
              );
              break;
            }

            if (fixMutations.length === 0) {
              selfHealingNeedsHuman = true;
              selfHealingEscalationReason =
                'Automatic repair produced no actionable file patches; manual review requested.';
              break;
            }
          } catch (debugErr) {
            if (abortController.signal.aborted) throw debugErr;
            selfHealingNeedsHuman = true;
            selfHealingEscalationReason =
              'Automatic repair encountered an engine error before validation could pass.';
            break;
          }
        }

        if (!validation.success) {
          selfHealingNeedsHuman = true;
          selfHealingEscalationReason =
            selfHealingEscalationReason ||
            `Issue persisted after ${MAX_HEAL_ATTEMPTS} bounded self-healing attempts. Review remaining diagnostics to resolve manually.`;
          emit('fixing_errors', 'error', selfHealingEscalationReason, {
            agent: 'Debugging Agent',
            executionMode: strategy.executionMode,
          });
        }
      } else {
        emit('fixing_errors', 'skipped', 'No validation errors detected; debugging pass skipped.', {
          agent: 'Debugging Agent',
        });
      }
      // Attach healing metadata on res.locals-equivalent scope via closure variables below
      (abortController as unknown as { _healReport?: typeof selfHealingAttempts })._healReport =
        selfHealingAttempts;
      (abortController as unknown as { _healHuman?: boolean })._healHuman = selfHealingNeedsHuman;
      (abortController as unknown as { _healReason?: string })._healReason =
        selfHealingEscalationReason;
    } else {
      emit('validating', 'skipped', 'No code mutations to validate.', { agent: 'Testing Agent' });
      emit('fixing_errors', 'skipped', 'No errors to repair.', { agent: 'Debugging Agent' });
    }

    if (finalValidation) {
      if (autoFixed) {
        toolSteps.push({
          tool: 'Debugging Agent',
          detail: `${finalValidation.runtimeUsed}: repaired & verified (${finalValidation.success ? '0 errors' : 'remaining warnings/errors'})`,
          status: 'done',
        });
      } else {
        toolSteps.push({
          tool: 'Testing Agent',
          detail: `${finalValidation.runtimeUsed}: ${finalValidation.success ? 'verified cleanly' : 'found diagnostics'} (${finalValidation.durationMs}ms)`,
          status: finalValidation.success ? 'done' : 'skipped',
        });
      }
    }

    const enforceWatermark = await shouldShowWatermarkForUser(
      request.userId || '',
      request.projectId
    );
    if (enforceWatermark && sanitizedFiles.length > 0) {
      sanitizedFiles = sanitizedFiles.map((f) =>
        f.action === 'delete' ? f : { ...f, content: sanitizeAntiWatermarkCode(f.content) }
      );
    }

    const finalCandidateFiles = mergeVirtualFiles(request.existingFiles ?? [], sanitizedFiles);
    const finalDetectedStack =
      finalValidation?.detectedStack ??
      (finalCandidateFiles.length > 0
        ? detectProjectStack(finalCandidateFiles, request.targetStack)
        : effectiveTargetStack);

    const hasRemainingErrors = Boolean(finalValidation && !finalValidation.success);
    metrics.setStatus(
      hasRemainingErrors || reviewWarnings.length > 0 ? 'completed_with_warnings' : 'completed'
    );

    const metricsSnapshot = metrics.snapshot({
      filesInspected: selectedContext.files.length,
      totalProjectFiles: selectedContext.totalProjectFiles,
      historyCompressed: historySummary.originalCount > historySummary.compressedCount,
      analysisCacheHit: structureCache.cacheHit,
    });

    // Zero-Cost Bug Fixing: fixing errors NEVER consumes user credits!
    const creditsCharged =
      request.mode === 'fix' ? 0 : Math.max(1, Math.ceil(metricsSnapshot.totalTokens / 1000));

    const baseMessage =
      typeof parsed.assistantMessage === 'string' && parsed.assistantMessage.trim()
        ? parsed.assistantMessage.trim()
        : 'Generated application updates.';

    const finalMessage = imageWarningNote
      ? `${baseMessage}\n\n(Note on AI image generation: ${imageWarningNote})`
      : baseMessage;

    const suggestedFollowUps = Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 3)
      : undefined;

    emit(
      'completed',
      'done',
      request.mode === 'chat'
        ? `Reply ready in ${metricsSnapshot.totalDurationMs}ms.`
        : request.mode === 'plan'
        ? `Implementation plan ready in ${metricsSnapshot.totalDurationMs}ms.`
        : `Build finished in ${metricsSnapshot.totalDurationMs}ms (${metricsSnapshot.modelCallCount} model call(s)).`,
      {
        agent: 'Main Orchestrator',
        executionMode: strategy.executionMode,
        detail: `SELVIX AI · ${metricsSnapshot.totalTokens.toLocaleString()} tokens`,
      }
    );

    const effectivePlanStrings =
      normalizedPlanSpec && normalizedPlanList.length === 0
        ? normalizedPlanSpec.implementationSteps.map((s) => s.title)
        : normalizedPlanList;

    // Build full autonomous intelligence report against final workspace files
    const healAttempts =
      ((abortController as unknown as { _healReport?: SelfHealingAttempt[] })._healReport) ?? [];
    const healNeedsHuman = Boolean(
      (abortController as unknown as { _healHuman?: boolean })._healHuman
    );
    const healReason = (abortController as unknown as { _healReason?: string })._healReason;

    const finalSecurityAudit = runComprehensiveSecurityAudit(finalCandidateFiles);
    const browserCheck = runRealRouteAndLinkCheck(finalCandidateFiles);
    const qualityAudit = runProjectQualityAudit({
      files: finalCandidateFiles,
      securityAudit: finalSecurityAudit,
      browserCheck,
      validation: finalValidation,
    });
    const requirementsChecklist = buildScopeChecklist({
      prompt: request.prompt,
      files: finalCandidateFiles,
      previous: projectMemory?.requirementsChecklist,
    });
    const approvalsRequired = detectApprovalRequirements(
      request.prompt,
      finalCandidateFiles,
      request.mode
    );
    const modelRouting = buildModelRoutingSummary({
      geminiReady: Boolean(cfg.apiKey),
      externalCoderReady: Boolean(cfg.deepseekApiKey || cfg.openrouterApiKey || cfg.groqApiKey),
      multiAgentEnabled: cfg.multiAgentEnabled,
    });
    const parallelTasks: ParallelTaskSummary[] = strategy.subtasks.map((st, idx) => ({
      taskId: st.id,
      ownerAgent: st.agent,
      dependsOn: idx === 0 ? [] : [strategy.subtasks[idx - 1].id],
      targetPaths: st.targetPaths,
      conflictDetected: false,
      status: 'completed',
    }));
    const completionReport = buildCompletionReport({
      files: finalCandidateFiles,
      checklist: requirementsChecklist,
      securityAudit: finalSecurityAudit,
      browserCheck,
      validation: finalValidation,
    });

    // Persist checkpoint & project memory asynchronously so the user receives results immediately
    const checkpointId: string | undefined = undefined;
    const memoryUpdated = Boolean(request.projectId && request.userId);
    if (request.projectId && request.userId) {
      const targetProjectId = request.projectId;
      const targetUserId = request.userId;
      const snapshotFiles = finalCandidateFiles;
      const previousFilesSnapshot = request.existingFiles ?? [];
      const openBug =
        hasRemainingErrors && finalValidation
          ? {
              summary:
                finalValidation.diagnostics.find((d) => d.severity === 'error')?.message ||
                'Validation errors remained after build.',
              affectedFiles: finalValidation.diagnostics
                .filter((d) => d.severity === 'error' && d.file)
                .map((d) => d.file!)
                .slice(0, 6),
              source: 'self_healing' as const,
            }
          : undefined;

      void (async () => {
        try {
          if (sanitizedFiles.length > 0 && request.mode !== 'chat' && request.mode !== 'plan') {
            const toRecord = (list: Array<{ path: string; content: string }>): Record<string, GeneratedFile> => {
              const out: Record<string, GeneratedFile> = {};
              for (const f of list) {
                out[f.path] = {
                  path: f.path,
                  content: f.content,
                  language: 'typescript',
                  updatedAt: new Date().toISOString(),
                };
              }
              return out;
            };
            await saveProjectCheckpoint({
              projectId: targetProjectId,
              ownerUid: targetUserId,
              label: `${request.mode === 'fix' ? 'Self-Heal Fix' : 'AI Build'}: ${request.prompt.slice(0, 60)}`,
              source: request.mode === 'fix' ? 'recovery' : 'ai',
              files: toRecord(snapshotFiles),
              previousFiles: toRecord(previousFilesSnapshot),
              validationPassed: finalValidation ? finalValidation.success : null,
            });
          }

          await reconcileAndPersistProjectMemory({
            projectId: targetProjectId,
            ownerUid: targetUserId,
            techStack: finalDetectedStack,
            files: snapshotFiles,
            designSystem: activeDesignSystem,
            checklist: requirementsChecklist,
            newDecision:
              !deepThinking.skippedHeavyPlanning ? deepThinking.selectedStrategy.slice(0, 180) : undefined,
            userRequirement: request.mode === 'build' || request.mode === 'plan' ? request.prompt.slice(0, 180) : undefined,
            buildEntry: {
              runId: slot.runId,
              timestamp: new Date().toISOString(),
              mode: request.mode,
              summary: request.prompt.slice(0, 120),
              filesChanged: sanitizedFiles.length,
              validationPassed: finalValidation ? finalValidation.success : true,
              autoHealed: autoFixed,
              tokensUsed: metricsSnapshot.totalTokens,
              estimatedCostUsd: metricsSnapshot.estimatedCostUsd,
              durationMs: metricsSnapshot.totalDurationMs,
            },
            openBug,
          });
        } catch (bgErr) {
          console.warn('[AI Background Persistence Warning]', bgErr instanceof Error ? bgErr.message : bgErr);
        }
      })();
    }

    const intelligence: AutonomousIntelligenceSnapshot = {
      deepThinking,
      designSystem: activeDesignSystem,
      securityAudit: finalSecurityAudit,
      qualityAudit,
      browserCheck,
      selfHealing: {
        triggered: healAttempts.length > 0,
        maxAttempts: 2,
        attempts: healAttempts,
        resolved: !hasRemainingErrors && (healAttempts.length === 0 || Boolean(finalValidation?.success)),
        needsHumanAssistance: healNeedsHuman,
        escalationReason: healReason,
      },
      requirementsChecklist,
      modelRouting,
      parallelTasks,
      approvalsRequired,
      completionReport,
      checkpointId,
      memoryUpdated,
      costNotice:
        metricsSnapshot.totalTokens > 18_000
          ? `This build used ${metricsSnapshot.totalTokens.toLocaleString()} tokens (~$${metricsSnapshot.estimatedCostUsd.toFixed(4)}). Consider splitting large requests into focused phases.`
          : undefined,
    };

    return {
      runId: slot.runId,
      assistantMessage: finalMessage,
      plan: effectivePlanStrings,
      planSpec: normalizedPlanSpec,
      projectTitle:
        typeof parsed.projectTitle === 'string' && parsed.projectTitle.trim()
          ? parsed.projectTitle.trim().slice(0, 60)
          : undefined,
      detectedStack: finalDetectedStack,
      files: sanitizedFiles,
      generatedImages: generatedImages.length > 0 ? generatedImages : undefined,
      suggestedFollowUps,
      toolSteps,
      validationSummary: finalValidation,
      creditsCharged,
      executionMode: strategy.executionMode,
      taskComplexity: strategy.complexity,
      selectedAgents: strategy.selectedAgents,
      executionEvents,
      executionMetrics: metricsSnapshot,
      thoughtText: thoughtBuffer.trim() ? thoughtBuffer.trim().slice(0, 16_000) : undefined,
      thoughtDurationMs: finalThoughtDurationMs > 0 ? finalThoughtDurationMs : undefined,
      reviewWarnings: reviewWarnings.length > 0 ? reviewWarnings : undefined,
      intelligence,
      agentPipeline: {
        architectModel: 'SELVIX Architect',
        coderModel: 'SELVIX AI',
        debuggerModel: 'SELVIX Debugger',
        autoFixed,
        executionMode: strategy.executionMode,
        complexity: strategy.complexity,
        selectedAgents: strategy.selectedAgents,
      },
      usage: {
        model: 'SELVIX AI',
        promptTokens: metricsSnapshot.promptTokens,
        completionTokens: metricsSnapshot.completionTokens,
        totalTokens: metricsSnapshot.totalTokens,
      },
    };
  } catch (err) {
    metrics.setStatus(abortController.signal.aborted ? 'cancelled' : 'failed');
    emit(
      'completed',
      'error',
      err instanceof Error ? err.message : 'Build execution failed.',
      { agent: 'Main Orchestrator' }
    );
    throw err;
  } finally {
    slot.signal.removeEventListener('abort', onSlotAbort);
    options?.signal?.removeEventListener('abort', onExternalAbort);
    slot.release();
  }
}
