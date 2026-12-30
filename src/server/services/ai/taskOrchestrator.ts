import crypto from 'crypto';
import type {
  AIBuildRequest,
  AIExecutionMetrics,
  AIExecutionMode,
  AIExecutionStageId,
  AITaskComplexity,
} from '../../../shared/types/models.ts';

export type ProviderId = 'gemini' | 'deepseek' | 'openrouter' | 'groq';

export interface ProviderModelCandidate {
  provider: ProviderId;
  model: string;
  role: 'architect' | 'planner' | 'coder' | 'debugger' | 'reviewer';
  inputCostPer1kUsd: number;
  outputCostPer1kUsd: number;
  supportsVision: boolean;
}

export interface ConfiguredProviderKeys {
  geminiApiKey?: string;
  deepseekApiKey?: string;
  openrouterApiKey?: string;
  groqApiKey?: string;
  architectModel?: string;
  coderModel?: string;
  debuggerModel?: string;
  tierGeminiModel: string;
  fallbackGeminiModel: string;
  multiAgentEnabled: boolean;
}

export interface OrchestratorPlan {
  complexity: AITaskComplexity;
  executionMode: AIExecutionMode;
  selectedAgents: string[];
  skipArchitect: boolean;
  skipReview: boolean;
  allowParallelTasks: boolean;
  reason: string;
  subtasks: Array<{
    id: string;
    label: string;
    agent: 'coder' | 'planner' | 'reviewer' | 'debugger';
    targetPaths: string[];
  }>;
  modelRoute: {
    architect: ProviderModelCandidate[];
    coder: ProviderModelCandidate[];
    debugger: ProviderModelCandidate[];
    reviewer: ProviderModelCandidate[];
  };
}

export interface RelevantFileSelection {
  files: Array<{ path: string; content: string }>;
  totalProjectFiles: number;
  omittedPaths: string[];
  retrievalReason: string;
}

export interface SummarizedHistoryResult {
  recentHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  summaryNote: string;
  originalCount: number;
  compressedCount: number;
}

// Simple in-process cache for lightweight project structure fingerprints
interface CachedProjectAnalysis {
  fingerprint: string;
  fileCount: number;
  entryFiles: string[];
  componentDirs: string[];
  summary: string;
  cachedAt: number;
}

const PROJECT_ANALYSIS_CACHE_MAX = 64;
const PROJECT_ANALYSIS_TTL_MS = 10 * 60 * 1000;
const projectAnalysisCache = new Map<string, CachedProjectAnalysis>();

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'make', 'add',
  'change', 'update', 'fix', 'build', 'create', 'app', 'page', 'file', 'code', 'want',
  'please', 'using', 'use', 'na', 'ya', 'kwa', 'ni', 'wa', 'za', 'hii', 'ile', 'weka',
  'badilisha', 'ongeza', 'tengeneza', 'rekebisha', 'fanya', 'sa', 'sawa', 'mpya',
]);

const SIMPLE_PATTERNS = [
  /\b(change|update|replace|rename|edit|tweak)\s+(the\s+)?(text|title|heading|label|copy|word|color|colour|font|size|padding|margin|spacing|background|border|icon|logo|link|button\s+text|placeholder)\b/i,
  /\b(fix|remove|hide|show|center|align)\s+(a\s+|the\s+)?(typo|button|spacing|padding|margin|alignment|icon|badge|tooltip|label)\b/i,
  /\b(badilisha|rekebisha|futa|ongeza)\s+(jina|rangi|maandishi|neno|kichwa|picha|logo|button)\b/i,
  /\bmake\s+(the\s+)?(button|text|title|header|font|card|icon)\s+(bigger|smaller|bolder|blue|red|green|dark|light|centered)\b/i,
];

const COMPLEX_PATTERNS = [
  /\b(full[-\s]?stack|dashboard|admin\s+panel|authentication|auth\s+flow|oauth|payment|checkout|database|schema|migration|postgres|supabase|multi[-\s]?page|marketplace|e[-\s]?commerce|booking\s+system|crm|erp|saas|inventory|analytics\s+platform|real[-\s]?time|websocket)\b/i,
  /\b(refactor|rewrite|re[-\s]?architect|migrate|overhaul|redesign\s+(the\s+)?(entire|whole|full)|multiple\s+(pages|modules|features|agents))\b/i,
  /\b(mfumo|malipo|database|admin|akaunti|usajili|biashara|duka|booking|ripoti)\b/i,
];

const LARGE_PROJECT_PATTERNS = [
  /\b(entire\s+platform|complete\s+(app|system|platform|suite|application)|build\s+(me\s+)?a\s+full|from\s+scratch|multi[-\s]?tenant|role[-\s]?based|end[-\s]?to[-\s]?end)\b/i,
];

const BACKEND_DOMAIN_PATTERNS = [
  /\b(api|endpoint|route|server|express|node|backend|webhook|rest|graphql|controller|middleware|cron|worker|fastapi|django|laravel|spring|go\s+api)\b/i,
];

const DATABASE_DOMAIN_PATTERNS = [
  /\b(database|schema|migration|table|sql|postgres|postgresql|mysql|sqlite|mongodb|redis|supabase|orm|drizzle|prisma|query|seed|foreign\s+key)\b/i,
];

const SECURITY_DOMAIN_PATTERNS = [
  /\b(auth|authentication|login|signup|oauth|jwt|session|password|rbac|role|permission|security|encrypt|secret|payment|checkout|stripe|palmpesa|azampay|selcom|webhook|csrf|xss|sql\s+injection)\b/i,
];

export interface TaskDomains {
  frontend: boolean;
  backend: boolean;
  database: boolean;
  security: boolean;
}

export function detectTaskDomains(request: Pick<AIBuildRequest, 'prompt' | 'targetDatabase' | 'targetStack' | 'existingFiles'>): TaskDomains {
  const p = request.prompt || '';
  const hasExplicitDb = Boolean(request.targetDatabase && request.targetDatabase !== 'auto' && request.targetDatabase !== 'none');
  const backendStack = Boolean(
    request.targetStack &&
      ['node-express', 'nestjs', 'python-fastapi', 'python-django', 'php-laravel', 'java-spring', 'csharp-aspnet', 'go-api', 'rust-cli'].includes(
        request.targetStack
      )
  );
  const backend = BACKEND_DOMAIN_PATTERNS.some((re) => re.test(p)) || backendStack;
  const database = DATABASE_DOMAIN_PATTERNS.some((re) => re.test(p)) || hasExplicitDb || request.targetStack === 'sql-database';
  const security = SECURITY_DOMAIN_PATTERNS.some((re) => re.test(p));
  const frontend =
    !request.targetStack ||
    ['auto', 'react-vite', 'nextjs', 'vue', 'nuxt', 'angular', 'svelte', 'html-css-js', 'flutter-dart', 'kotlin-android', 'swift-ios'].includes(
      request.targetStack
    ) ||
    /\b(ui|page|button|color|layout|header|navbar|sidebar|modal|form|card|component|chart|design|theme|mobile|responsive|css|tailwind)\b/i.test(
      p
    ) ||
    (!backend && !database);

  return { frontend, backend, database, security };
}

export function estimateModelCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const lower = model.toLowerCase();
  let inputPer1k = 0.0005;
  let outputPer1k = 0.0015;

  if (lower.includes('flash') || lower.includes('hydrogen') || lower.includes('mini')) {
    inputPer1k = 0.00015;
    outputPer1k = 0.0006;
  } else if (lower.includes('pro') || lower.includes('argon') || lower.includes('sonnet')) {
    inputPer1k = 0.00125;
    outputPer1k = 0.005;
  } else if (lower.includes('deepseek')) {
    inputPer1k = 0.00027;
    outputPer1k = 0.0011;
  } else if (lower.includes('llama') || lower.includes('groq')) {
    inputPer1k = 0.0001;
    outputPer1k = 0.0003;
  } else if (lower.includes('qwen')) {
    inputPer1k = 0.0002;
    outputPer1k = 0.0006;
  }

  const usd = (promptTokens / 1000) * inputPer1k + (completionTokens / 1000) * outputPer1k;
  return Number(usd.toFixed(6));
}

export function classifyTaskComplexity(request: AIBuildRequest): {
  complexity: AITaskComplexity;
  reason: string;
} {
  const prompt = (request.prompt || '').trim();
  const wordCount = prompt.split(/\s+/).filter(Boolean).length;
  const hasExistingProject = (request.existingFiles?.length ?? 0) > 0;
  const hasVisualAttachments = (request.attachments ?? []).some(
    (a) => Boolean(a.base64Data) && (a.mimeType.startsWith('image/') || a.mimeType === 'application/pdf')
  );

  // Explicit targeted preview element edit is almost always simple/fast
  if (request.selectedElement && wordCount <= 35 && !COMPLEX_PATTERNS.some((re) => re.test(prompt))) {
    return {
      complexity: 'simple',
      reason: 'Targeted single-element edit on an existing component.',
    };
  }

  // Conversational Chat Mode never modifies files or runs validation
  if (request.mode === 'chat') {
    return {
      complexity: 'simple',
      reason: 'Conversational advisory request (no project files modified).',
    };
  }

  // Targeted bug fix request
  if (request.mode === 'fix') {
    const errorLen = (request.errorContext || '').length;
    if (errorLen < 800 && wordCount <= 40) {
      return {
        complexity: 'simple',
        reason: 'Localized bug fix with focused error context.',
      };
    }
    return {
      complexity: 'medium',
      reason: 'Multi-line or cascading error repair requiring focused debugging.',
    };
  }

  // Plan mode asks for architecture/steps
  if (request.mode === 'plan') {
    return {
      complexity: 'complex',
      reason: 'Planning request requiring structured architecture and step-by-step specification.',
    };
  }

  const complexHits = COMPLEX_PATTERNS.filter((re) => re.test(prompt)).length;
  const largeHits = LARGE_PROJECT_PATTERNS.filter((re) => re.test(prompt)).length;
  const simpleHits = SIMPLE_PATTERNS.filter((re) => re.test(prompt)).length;

  // Starting a brand-new project with substantial scope
  if (!hasExistingProject && (wordCount >= 45 || complexHits >= 2 || largeHits >= 1)) {
    return {
      complexity: 'large',
      reason: 'New multi-module project requiring architecture planning and task decomposition.',
    };
  }

  if (!hasExistingProject && (wordCount >= 16 || complexHits >= 1 || hasVisualAttachments)) {
    return {
      complexity: 'complex',
      reason: 'New application build requiring coordinated planning and coding.',
    };
  }

  // Existing project edits
  if (hasExistingProject && largeHits >= 1 && complexHits >= 2 && wordCount >= 30) {
    return {
      complexity: 'large',
      reason: 'Large multi-domain expansion across multiple files.',
    };
  }

  if (complexHits >= 2 || (wordCount >= 65 && !simpleHits) || (hasVisualAttachments && wordCount >= 20)) {
    return {
      complexity: 'complex',
      reason: 'Multi-feature request benefiting from specialized planning and review.',
    };
  }

  if (hasExistingProject && wordCount <= 28 && complexHits === 0 && !hasVisualAttachments) {
    return {
      complexity: 'simple',
      reason: 'Short focused update on existing project files.',
    };
  }

  if (hasExistingProject && simpleHits >= 1 && complexHits === 0) {
    return {
      complexity: 'simple',
      reason: 'Small UI, text, styling, or localized component modification.',
    };
  }

  return {
    complexity: 'medium',
    reason: 'Moderate feature change handled by Main Agent with targeted assistance.',
  };
}

export function buildModelRoutingChains(
  complexity: AITaskComplexity,
  keys: ConfiguredProviderKeys,
  hasVisualAttachments: boolean,
  preferred?: {
    provider?: ProviderId;
    model?: string;
  }
): OrchestratorPlan['modelRoute'] {
  const candidates: ProviderModelCandidate[] = [];
  const preferFast = complexity === 'simple';

  // External text-only coders (only when no visual/PDF attachments)
  if (!hasVisualAttachments) {
    const coderSpec = (keys.coderModel || '').trim();

    if (keys.groqApiKey && (preferFast || preferred?.provider === 'groq' || coderSpec.includes('llama') || coderSpec.includes('qwen'))) {
      const model =
        preferred?.provider === 'groq' && preferred.model
          ? preferred.model
          : coderSpec.includes('llama') || coderSpec.includes('qwen')
          ? coderSpec
          : 'llama-3.3-70b-versatile';
      candidates.push({
        provider: 'groq',
        model,
        role: 'coder',
        inputCostPer1kUsd: 0.0001,
        outputCostPer1kUsd: 0.0003,
        supportsVision: false,
      });
    }

    if (keys.deepseekApiKey) {
      const model =
        preferred?.provider === 'deepseek' && preferred.model
          ? preferred.model
          : coderSpec.startsWith('deepseek-')
          ? coderSpec
          : 'deepseek-chat';
      candidates.push({
        provider: 'deepseek',
        model,
        role: 'coder',
        inputCostPer1kUsd: 0.00027,
        outputCostPer1kUsd: 0.0011,
        supportsVision: false,
      });
    }

    if (keys.openrouterApiKey && (preferred?.provider === 'openrouter' || coderSpec.includes('/'))) {
      const model =
        preferred?.provider === 'openrouter' && preferred.model
          ? preferred.model
          : coderSpec.includes('/')
          ? coderSpec
          : 'deepseek/deepseek-chat-v3-0324';
      candidates.push({
        provider: 'openrouter',
        model,
        role: 'coder',
        inputCostPer1kUsd: 0.0003,
        outputCostPer1kUsd: 0.0012,
        supportsVision: false,
      });
    }
  }

  const geminiCoderChain: ProviderModelCandidate[] = [];
  if (keys.geminiApiKey) {
    const primary =
      preferred?.provider === 'gemini' && preferred.model
        ? preferred.model
        : preferFast
        ? keys.fallbackGeminiModel
        : keys.tierGeminiModel;
    geminiCoderChain.push({
      provider: 'gemini',
      model: primary,
      role: 'coder',
      inputCostPer1kUsd: primary.includes('pro') || primary.includes('argon') ? 0.00125 : 0.00015,
      outputCostPer1kUsd: primary.includes('pro') || primary.includes('argon') ? 0.005 : 0.0006,
      supportsVision: true,
    });
    if (keys.fallbackGeminiModel && keys.fallbackGeminiModel !== primary) {
      geminiCoderChain.push({
        provider: 'gemini',
        model: keys.fallbackGeminiModel,
        role: 'coder',
        inputCostPer1kUsd: 0.00015,
        outputCostPer1kUsd: 0.0006,
        supportsVision: true,
      });
    }
  }

  let coderRoute =
    hasVisualAttachments || !keys.multiAgentEnabled
      ? geminiCoderChain
      : preferFast
      ? [
          ...candidates.filter((c) => c.provider === 'groq'),
          ...geminiCoderChain,
          ...candidates.filter((c) => c.provider !== 'groq'),
        ]
      : [...candidates, ...geminiCoderChain];

  // If the user explicitly selected a configured provider/model, put it first (preserving fallback chain)
  if (preferred?.provider) {
    const preferredItems = coderRoute.filter(
      (c) => c.provider === preferred.provider && (!preferred.model || c.model === preferred.model)
    );
    if (preferredItems.length > 0) {
      const rest = coderRoute.filter((c) => !preferredItems.includes(c));
      coderRoute = [...preferredItems, ...rest];
    }
  }

  const architectRoute: ProviderModelCandidate[] = keys.geminiApiKey
    ? [
        {
          provider: 'gemini',
          model: keys.architectModel || keys.tierGeminiModel,
          role: 'architect',
          inputCostPer1kUsd: 0.00015,
          outputCostPer1kUsd: 0.0006,
          supportsVision: true,
        },
        ...(keys.fallbackGeminiModel && keys.fallbackGeminiModel !== (keys.architectModel || keys.tierGeminiModel)
          ? [
              {
                provider: 'gemini' as const,
                model: keys.fallbackGeminiModel,
                role: 'architect' as const,
                inputCostPer1kUsd: 0.00015,
                outputCostPer1kUsd: 0.0006,
                supportsVision: true,
              },
            ]
          : []),
      ]
    : [];

  const debuggerRoute: ProviderModelCandidate[] = keys.geminiApiKey
    ? [
        {
          provider: 'gemini',
          model: keys.debuggerModel || keys.fallbackGeminiModel,
          role: 'debugger',
          inputCostPer1kUsd: 0.00015,
          outputCostPer1kUsd: 0.0006,
          supportsVision: true,
        },
        ...(keys.fallbackGeminiModel && keys.fallbackGeminiModel !== (keys.debuggerModel || keys.fallbackGeminiModel)
          ? [
              {
                provider: 'gemini' as const,
                model: keys.fallbackGeminiModel,
                role: 'debugger' as const,
                inputCostPer1kUsd: 0.00015,
                outputCostPer1kUsd: 0.0006,
                supportsVision: true,
              },
            ]
          : []),
      ]
    : [];

  return {
    architect: architectRoute,
    coder: coderRoute,
    debugger: debuggerRoute,
    reviewer: debuggerRoute.map((c) => ({ ...c, role: 'reviewer' })),
  };
}

export function planExecutionStrategy(
  request: AIBuildRequest,
  keys: ConfiguredProviderKeys
): OrchestratorPlan {
  const { complexity, reason } = classifyTaskComplexity(request);
  const domains = detectTaskDomains(request);
  const hasVisualAttachments = (request.attachments ?? []).some(
    (a) => Boolean(a.base64Data) && (a.mimeType.startsWith('image/') || a.mimeType === 'application/pdf')
  );

  // Pick only relevant coding specialists from the 9-agent architecture
  const domainCodingAgents: string[] = [];
  if (domains.frontend) domainCodingAgents.push('Frontend Agent');
  if (domains.backend) domainCodingAgents.push('Backend Agent');
  if (domains.database) domainCodingAgents.push('Database Agent');
  if (domainCodingAgents.length === 0) domainCodingAgents.push('Frontend Agent');

  let executionMode: AIExecutionMode = 'fast_build';
  let selectedAgents: string[] = ['Main Orchestrator', ...domainCodingAgents];
  let skipArchitect = true;
  let skipReview = true;
  let allowParallelTasks = false;

  if (request.mode === 'chat') {
    executionMode = 'chat_only';
    selectedAgents = ['Main Orchestrator'];
    skipArchitect = true;
    skipReview = true;
    allowParallelTasks = false;
  } else if (request.mode === 'plan') {
    executionMode = 'multi_agent';
    selectedAgents = ['Main Orchestrator', 'Architect Agent', 'Planning Agent'];
    if (domains.database) selectedAgents.push('Database Agent');
    if (domains.security) selectedAgents.push('Security Agent');
    skipArchitect = true; // Single structured Plan call generates the full planSpec cleanly
    skipReview = true;
    allowParallelTasks = false;
  } else if (request.mode === 'fix') {
    executionMode = 'fast_build';
    selectedAgents = ['Main Orchestrator', 'Debugging Agent', 'Testing Agent'];
    skipArchitect = true;
    skipReview = !domains.security;
    allowParallelTasks = false;
  } else if (!keys.multiAgentEnabled || complexity === 'simple') {
    executionMode = 'fast_build';
    selectedAgents = ['Main Orchestrator', domainCodingAgents[0]];
    if (domains.security) selectedAgents.push('Security Agent');
    skipArchitect = true;
    skipReview = !domains.security;
    allowParallelTasks = false;
  } else if (complexity === 'medium') {
    executionMode = 'assisted';
    selectedAgents = ['Main Orchestrator', ...domainCodingAgents, 'Testing Agent'];
    if (domains.security || domains.backend || domains.database) {
      selectedAgents.push('Security Agent');
      skipReview = false;
    } else {
      skipReview = true;
    }
    skipArchitect = true;
    allowParallelTasks = false;
  } else if (complexity === 'complex') {
    executionMode = 'multi_agent';
    selectedAgents = [
      'Main Orchestrator',
      'Architect Agent',
      'Planning Agent',
      ...domainCodingAgents,
      'Security Agent',
      'Testing Agent',
      'Debugging Agent',
    ];
    // Run fast Architect pass only when complex work involves security/auth/payment/database boundaries
    skipArchitect = !(domains.security || domains.database);
    skipReview = false;
    allowParallelTasks = false;
  } else {
    executionMode = 'parallel_decomposed';
    selectedAgents = [
      'Main Orchestrator',
      'Architect Agent',
      'Planning Agent',
      ...domainCodingAgents,
      'Security Agent',
      'Testing Agent',
      'Debugging Agent',
    ];
    // For frontend-only website builds (even detailed prompts), go straight to one blazing-fast streaming build pass
    skipArchitect = !(domains.security || domains.database);
    skipReview = false;
    allowParallelTasks = true;
  }

  // Deduplicate while preserving order
  selectedAgents = Array.from(new Set(selectedAgents));

  const existingPaths = (request.existingFiles ?? []).map((f) => f.path);
  const subtasks: OrchestratorPlan['subtasks'] = [];
  if (!skipArchitect) {
    subtasks.push({
      id: 'plan',
      label: 'Architecture & technical plan',
      agent: 'planner',
      targetPaths: existingPaths.slice(0, 6),
    });
  }
  if (request.mode !== 'chat') {
    subtasks.push({
      id: 'code',
      label:
        request.mode === 'plan'
          ? 'Generate structured implementation specification'
          : executionMode === 'fast_build'
          ? 'Minimal targeted code update'
          : 'Generate modular application code',
      agent: request.mode === 'plan' ? 'planner' : 'coder',
      targetPaths: existingPaths.slice(0, 12),
    });
  }
  if (!skipReview) {
    subtasks.push({
      id: 'review',
      label: 'Static security & code quality audit',
      agent: 'reviewer',
      targetPaths: existingPaths.slice(0, 12),
    });
  }

  return {
    complexity,
    executionMode,
    selectedAgents,
    skipArchitect,
    skipReview,
    allowParallelTasks,
    reason,
    subtasks,
    modelRoute: buildModelRoutingChains(
      complexity,
      keys,
      hasVisualAttachments,
      request.preferredProvider
        ? { provider: request.preferredProvider, model: request.preferredModel }
        : undefined
    ),
  };
}

function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9_./-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 24);
}

/**
 * Retrieves only relevant project files instead of sending the entire repository
 * for targeted edits, cutting token usage and latency dramatically.
 */
export function selectRelevantFiles(params: {
  files: Array<{ path: string; content: string }>;
  prompt: string;
  selectedElementPath?: string | null;
  errorContext?: string;
  complexity: AITaskComplexity;
}): RelevantFileSelection {
  const allFiles = params.files ?? [];
  const totalProjectFiles = allFiles.length;

  // Small projects (<= 10 files) or large greenfield refactors fit cleanly in full
  const maxFiles =
    params.complexity === 'simple'
      ? 6
      : params.complexity === 'medium'
      ? 10
      : params.complexity === 'complex'
      ? 16
      : 24;

  if (totalProjectFiles <= maxFiles) {
    return {
      files: allFiles,
      totalProjectFiles,
      omittedPaths: [],
      retrievalReason: `Included all ${totalProjectFiles} project file(s) (within ${maxFiles}-file context budget).`,
    };
  }

  const queryText = `${params.prompt} ${params.errorContext || ''} ${params.selectedElementPath || ''}`;
  const keywords = extractKeywords(queryText);

  const scored = allFiles.map((file) => {
    const lowerPath = file.path.toLowerCase();
    const baseName = lowerPath.split('/').pop() || lowerPath;
    let score = 0;

    // Core entry / config files receive small structural boost
    if (/^(package\.json|index\.html|src\/App\.tsx|src\/main\.tsx|src\/index\.css)$/i.test(file.path)) {
      score += 5;
    }

    // Explicitly mentioned file path or component name in prompt/error/selector
    if (params.selectedElementPath && lowerPath.includes(params.selectedElementPath.toLowerCase())) {
      score += 40;
    }
    if (params.errorContext && params.errorContext.toLowerCase().includes(file.path.toLowerCase())) {
      score += 35;
    }
    if (params.prompt.toLowerCase().includes(baseName)) {
      score += 30;
    }

    for (const kw of keywords) {
      if (lowerPath.includes(kw)) score += 10;
      if (file.content.toLowerCase().includes(kw)) score += 3;
    }

    // Prefer smaller targeted files on ties
    const sizePenalty = file.content.length > 20_000 ? -2 : 0;
    return { file, score: score + sizePenalty };
  });

  scored.sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path));

  const selected = scored.slice(0, maxFiles).map((s) => s.file);
  const selectedSet = new Set(selected.map((f) => f.path));
  const omittedPaths = allFiles.map((f) => f.path).filter((p) => !selectedSet.has(p));

  return {
    files: selected,
    totalProjectFiles,
    omittedPaths,
    retrievalReason: `Selected top ${selected.length} of ${totalProjectFiles} relevant files for ${params.complexity} mode (omitted ${omittedPaths.length} unrelated file(s)).`,
  };
}

/**
 * Compresses older conversation history turns into a crisp summary note while
 * retaining the most recent turns verbatim.
 */
export function summarizeConversationHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  keepLast = 6,
  maxSummaryChars = 900
): SummarizedHistoryResult {
  const clean = (history ?? []).filter(
    (m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim()
  );

  if (clean.length <= keepLast) {
    return {
      recentHistory: clean.slice(-keepLast),
      summaryNote: '',
      originalCount: clean.length,
      compressedCount: clean.length,
    };
  }

  const older = clean.slice(0, clean.length - keepLast);
  const recent = clean.slice(-keepLast);

  const lines: string[] = [];
  for (const turn of older.slice(-10)) {
    const label = turn.role === 'user' ? 'User' : 'Assistant';
    const compact = turn.content.replace(/\s+/g, ' ').trim().slice(0, 120);
    lines.push(`- ${label}: ${compact}${turn.content.length > 120 ? '…' : ''}`);
  }

  let summaryNote = `Earlier conversation summary (${older.length} message(s)):\n${lines.join('\n')}`;
  if (summaryNote.length > maxSummaryChars) {
    summaryNote = `${summaryNote.slice(0, maxSummaryChars)}…`;
  }

  return {
    recentHistory: recent,
    summaryNote,
    originalCount: clean.length,
    compressedCount: recent.length,
  };
}

export function getOrComputeProjectStructureSummary(
  projectId: string | undefined,
  files: Array<{ path: string; content: string }>
): { summary: string; cacheHit: boolean } {
  if (!files.length) {
    return { summary: 'Empty greenfield workspace.', cacheHit: false };
  }

  const hash = crypto.createHash('sha1');
  for (const f of files.slice().sort((a, b) => a.path.localeCompare(b.path))) {
    hash.update(f.path);
    hash.update(':');
    hash.update(String(f.content.length));
    hash.update('|');
  }
  const fingerprint = hash.digest('hex').slice(0, 16);
  const cacheKey = `${projectId || 'anon'}:${fingerprint}`;

  const existing = projectAnalysisCache.get(cacheKey);
  if (existing && Date.now() - existing.cachedAt < PROJECT_ANALYSIS_TTL_MS) {
    return { summary: existing.summary, cacheHit: true };
  }

  const entryFiles = files
    .map((f) => f.path)
    .filter((p) => /(^|\/)(index\.html|App\.tsx|App\.jsx|main\.tsx|main\.ts|server\.ts|index\.ts|app\.py|main\.py)$/i.test(p))
    .slice(0, 8);

  const dirSet = new Set<string>();
  for (const f of files) {
    const parts = f.path.split('/');
    if (parts.length > 1) {
      dirSet.add(parts.slice(0, Math.min(2, parts.length - 1)).join('/'));
    }
  }
  const componentDirs = Array.from(dirSet).sort().slice(0, 12);
  const summary = `Files: ${files.length} | Entry: ${entryFiles.join(', ') || 'none'} | Folders: ${componentDirs.join(', ') || 'root'}`;

  if (projectAnalysisCache.size >= PROJECT_ANALYSIS_CACHE_MAX) {
    const oldestKey = projectAnalysisCache.keys().next().value;
    if (oldestKey) projectAnalysisCache.delete(oldestKey);
  }
  projectAnalysisCache.set(cacheKey, {
    fingerprint,
    fileCount: files.length,
    entryFiles,
    componentDirs,
    summary,
    cachedAt: Date.now(),
  });

  return { summary, cacheHit: false };
}

/**
 * Lightweight static code review check used by the Code Review Agent on complex builds.
 * Flags obvious risks without running arbitrary user code.
 */
export function runStaticCodeReview(
  mutations: Array<{ path: string; action: string; content: string }>
): { warnings: string[]; passed: boolean } {
  const warnings: string[] = [];
  for (const m of mutations) {
    if (m.action === 'delete') continue;
    const c = m.content || '';
    if (/\bdangerouslySetInnerHTML\b/.test(c)) {
      warnings.push(`${m.path}: Uses dangerouslySetInnerHTML — ensure content is sanitized.`);
    }
    if (/\.innerHTML\s*=/.test(c)) {
      warnings.push(`${m.path}: Direct innerHTML assignment detected — prefer safe text bindings or sanitization.`);
    }
    if (/\beval\s*\(/.test(c) || /\bnew\s+Function\s*\(/.test(c)) {
      warnings.push(`${m.path}: Avoid dynamic eval/new Function execution.`);
    }
    if (/(sk_live_|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,})/.test(c)) {
      warnings.push(`${m.path}: Possible hardcoded secret/key detected — move secrets to env vars.`);
    }
    if (/(SELECT|INSERT|UPDATE|DELETE)\b[^;\n]*\$\{[^}]+\}/i.test(c)) {
      warnings.push(`${m.path}: Possible unparameterized SQL template interpolation — use bound parameters.`);
    }
  }
  return { warnings, passed: warnings.length === 0 };
}

export class ExecutionMetricsTracker {
  private readonly startedAt = Date.now();
  private modelCallCount = 0;
  private retryCount = 0;
  private validationDurationMs = 0;
  private promptTokens = 0;
  private completionTokens = 0;
  private totalTokens = 0;
  private estimatedCostUsd = 0;
  private readonly agentDurationsMs: Record<string, number> = {};
  private readonly modelResponseTimesMs: number[] = [];
  private status: AIExecutionMetrics['buildStatus'] = 'running';
  private lastStage: AIExecutionStageId = 'understanding';

  recordAgentDuration(agentName: string, durationMs: number): void {
    this.agentDurationsMs[agentName] = (this.agentDurationsMs[agentName] ?? 0) + Math.max(0, Math.round(durationMs));
  }

  recordModelCall(params: {
    model: string;
    durationMs: number;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  }): void {
    this.modelCallCount += 1;
    this.modelResponseTimesMs.push(Math.max(0, Math.round(params.durationMs)));
    const p = params.promptTokens ?? 0;
    const c = params.completionTokens ?? 0;
    const t = params.totalTokens ?? p + c;
    this.promptTokens += p;
    this.completionTokens += c;
    this.totalTokens += t;
    this.estimatedCostUsd += estimateModelCostUsd(params.model, p, c);
  }

  recordRetry(count = 1): void {
    this.retryCount += Math.max(0, count);
  }

  recordValidationDuration(durationMs: number): void {
    this.validationDurationMs += Math.max(0, Math.round(durationMs));
  }

  setStage(stage: AIExecutionStageId): void {
    this.lastStage = stage;
  }

  setStatus(status: AIExecutionMetrics['buildStatus']): void {
    this.status = status;
  }

  snapshot(contextStats?: {
    filesInspected: number;
    totalProjectFiles: number;
    historyCompressed: boolean;
    analysisCacheHit: boolean;
  }): AIExecutionMetrics {
    const avgModelMs =
      this.modelResponseTimesMs.length > 0
        ? Math.round(
            this.modelResponseTimesMs.reduce((a, b) => a + b, 0) / this.modelResponseTimesMs.length
          )
        : 0;
    return {
      totalDurationMs: Math.max(0, Date.now() - this.startedAt),
      agentDurationsMs: { ...this.agentDurationsMs },
      avgModelResponseMs: avgModelMs,
      modelCallCount: this.modelCallCount,
      retryCount: this.retryCount,
      validationDurationMs: this.validationDurationMs,
      promptTokens: this.promptTokens,
      completionTokens: this.completionTokens,
      totalTokens: this.totalTokens,
      estimatedCostUsd: Number(this.estimatedCostUsd.toFixed(6)),
      buildStatus: this.status,
      lastStage: this.lastStage,
      ...(contextStats ? { contextStats } : {}),
    };
  }
}
