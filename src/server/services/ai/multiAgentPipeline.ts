import { Type } from '@google/genai';
import type {
  AIBuildRequest,
  AIBuildResponse,
  AIFileMutation,
  GeneratedMediaItem,
  SandboxExecutionResult,
  ToolStepSummary,
} from '../../../shared/types/models.ts';
import { detectProjectStack } from '../../../shared/runtime/stackCatalog.ts';
import { sanitizeVirtualPath } from '../../middleware/validateInput.ts';
import { sanitizeAntiWatermarkCode } from '../../../shared/watermark/selvixBadge.ts';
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
import { getEffectiveDomainConfig } from '../deployment/domainManagementService.ts';
import { executeProjectInSandbox } from '../runtime/toolchainService.ts';
import { createGeminiClientWithKey, MaintenanceModeError, MissingApiKeyError } from './geminiClient.ts';
import { detectImageGenerationIntent, generateStudioImages } from './imageStudioService.ts';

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

interface ParsedAIOutput {
  assistantMessage?: string;
  plan?: string[];
  projectTitle?: string;
  suggestedFollowUps?: string[];
  files?: Array<{ path: string; action: string; content: string }>;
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

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500 && status !== 408) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function runOpenAICompatibleCoder(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
}): Promise<{ text: string; promptTokens: number; completionTokens: number; totalTokens: number }> {
  const res = await fetch(params.endpoint, {
    method: 'POST',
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
    throw new Error(data.error?.message || `External coder API failed with status ${res.status}`);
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
  for (const item of rawFiles) {
    const safePath = sanitizeVirtualPath(item.path);
    if (!safePath) continue;
    const action =
      item.action === 'delete' ? 'delete' : item.action === 'update' ? 'update' : 'create';
    sanitizedFiles.push({
      path: safePath,
      action,
      content: typeof item.content === 'string' ? item.content : '',
    });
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

export async function runMultiAgentAIBuilder(request: AIBuildRequest): Promise<AIBuildResponse> {
  const cfg = await getEffectiveGeminiRuntimeConfig();

  if (cfg.maintenanceMode) {
    throw new MaintenanceModeError(
      'AI Builder generation is temporarily paused for maintenance by the platform administrator.'
    );
  }

  if (!cfg.apiKey && !cfg.openrouterApiKey && !cfg.deepseekApiKey && !cfg.groqApiKey) {
    throw new MissingApiKeyError(
      'No AI API key configured on the server. Add GEMINI_API_KEY in Secrets or configure provider keys in the Admin Panel.'
    );
  }

  const isPaidPlan = ['Pro', 'Business', 'White-Label', 'Enterprise', 'Builder Pro'].includes(
    request.userPlanTier || ''
  );

  // Pick tier-aware Gemini model (always normalized against retired models)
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
  const debuggerModel = normalizeSupportedGeminiModel(
    cfg.debuggerModel,
    fallbackGeminiModel
  );

  const geminiClient = cfg.apiKey ? createGeminiClientWithKey(cfg.apiKey) : null;
  const effectiveTargetStack = inferTargetStackFromRequest(request);
  const promptPayload = buildUserPromptPayload(request, effectiveTargetStack);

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

  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalTokens = 0;
  let architectPlanNote = '';
  let usedCoderModel = tierGeminiModel;
  const toolSteps: ToolStepSummary[] = [];
  let generatedImages: GeneratedMediaItem[] = [];
  let imageWarningNote = '';

  // STAGE 0 (Optional): AI Image Studio when user asks to prepare/generate images
  const imgIntent = request.mode !== 'fix' ? detectImageGenerationIntent(request.prompt) : { wantsImages: false, count: 0, aspectRatio: '1:1' as const };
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
        detail: `Generated ${generatedImages.length} visual asset(s) via ${studioResult.provider}`,
        status: 'done',
      });
    } catch (imgErr) {
      imageWarningNote =
        imgErr instanceof Error
          ? imgErr.message
          : 'Image generation model requires a billing-enabled Gemini or OpenRouter key in Admin Panel.';
      toolSteps.push({
        tool: 'Image Studio',
        detail: imageWarningNote,
        status: 'skipped',
      });
    }
  }

  // STAGE 1: ARCHITECT (Gemini) — Understands Swahili/English/Swanglish & Multimodal References
  if (cfg.multiAgentEnabled && geminiClient && request.mode === 'build' && !request.selectedElement) {
    try {
      const archResponse = await geminiClient.models.generateContent({
        model: architectModel,
        contents: {
          parts: [
            ...multimodalParts,
            {
              text: `You are Agent 1 (Selvix Architect). Analyze the user request (Swahili, English, or Swanglish) and any attached images/documents. Produce a crisp 4-bullet technical architecture & UI layout specification in plain text.\n\n${promptPayload}`,
            },
          ],
        },
      });
      architectPlanNote = (archResponse.text ?? '').trim().slice(0, 2000);
      totalPromptTokens += archResponse.usageMetadata?.promptTokenCount ?? 0;
      totalCompletionTokens += archResponse.usageMetadata?.candidatesTokenCount ?? 0;
      totalTokens += archResponse.usageMetadata?.totalTokenCount ?? 0;
      toolSteps.push({
        tool: 'Architect',
        detail: `Analyzed requirements with ${architectModel}`,
        status: 'done',
      });
    } catch {
      architectPlanNote = '';
    }
  }

  const generatedMediaHint =
    generatedImages.length > 0
      ? `\n\nGENERATED IMAGE ASSETS READY TO EMBED IN <img src="..." />:\n${generatedImages
          .map((img, i) => `${i + 1}. URL: ${img.url} | Description: ${img.prompt}`)
          .join('\n')}`
      : '';

  const domainCfg = await getEffectiveDomainConfig().catch(() => null);
  const studioSystemInstruction = buildSelvixStudioSystemInstruction(domainCfg ?? undefined, {
    targetStack: effectiveTargetStack,
    targetDatabase: request.targetDatabase,
  });

  const enrichedPromptPayload =
    (architectPlanNote
      ? `${promptPayload}\n\nARCHITECT SPECIFICATION (Agent 1):\n${architectPlanNote}`
      : promptPayload) + generatedMediaHint;

  // STAGE 2: CODER — Routes to OpenRouter / DeepSeek / Groq if configured & appropriate, otherwise Gemini
  let parsed: ParsedAIOutput | null = null;
  const hasVisualAttachments = (request.attachments ?? []).some(
    (a) => Boolean(a.base64Data) && (a.mimeType.startsWith('image/') || a.mimeType === 'application/pdf')
  );

  // External text-only coders (OpenRouter DeepSeek V3 / Qwen 2.5 Coder / Direct DeepSeek / Groq)
  // For visual multimodal inputs, Gemini handles both vision and code directly.
  if (!hasVisualAttachments && cfg.multiAgentEnabled && request.mode !== 'plan') {
    const coderSpec = cfg.coderModel || '';
    if (cfg.deepseekApiKey && coderSpec.startsWith('deepseek-')) {
      try {
        const res = await runOpenAICompatibleCoder({
          endpoint: 'https://api.deepseek.com/chat/completions',
          apiKey: cfg.deepseekApiKey,
          model: coderSpec,
          systemPrompt: studioSystemInstruction,
          userPrompt: enrichedPromptPayload,
          maxTokens: cfg.maxTokensPerRequest,
        });
        parsed = parseJsonModelText(res.text);
        usedCoderModel = coderSpec;
        totalPromptTokens += res.promptTokens;
        totalCompletionTokens += res.completionTokens;
        totalTokens += res.totalTokens;
      } catch {
        parsed = null;
      }
    } else if (cfg.openrouterApiKey && coderSpec.includes('/')) {
      try {
        const res = await runOpenAICompatibleCoder({
          endpoint: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: cfg.openrouterApiKey,
          model: coderSpec,
          systemPrompt: studioSystemInstruction,
          userPrompt: enrichedPromptPayload,
          maxTokens: cfg.maxTokensPerRequest,
        });
        parsed = parseJsonModelText(res.text);
        usedCoderModel = coderSpec;
        totalPromptTokens += res.promptTokens;
        totalCompletionTokens += res.completionTokens;
        totalTokens += res.totalTokens;
      } catch {
        parsed = null;
      }
    } else if (cfg.groqApiKey && (coderSpec.includes('llama') || coderSpec.includes('qwen'))) {
      try {
        const res = await runOpenAICompatibleCoder({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: cfg.groqApiKey,
          model: coderSpec,
          systemPrompt: studioSystemInstruction,
          userPrompt: enrichedPromptPayload,
          maxTokens: cfg.maxTokensPerRequest,
        });
        parsed = parseJsonModelText(res.text);
        usedCoderModel = coderSpec;
        totalPromptTokens += res.promptTokens;
        totalCompletionTokens += res.completionTokens;
        totalTokens += res.totalTokens;
      } catch {
        parsed = null;
      }
    }
  }

  // Primary Gemini Coder / Multimodal Fallback
  if (!parsed) {
    if (!geminiClient) {
      throw new MissingApiKeyError(
        'Gemini fallback key is required when external coder fails or visual attachments are used.'
      );
    }
    let activeCoderModel = tierGeminiModel;
    let response;
    try {
      response = await withRetry(() =>
        geminiClient.models.generateContent({
          model: activeCoderModel,
          contents: { parts: [...multimodalParts, { text: enrichedPromptPayload }] },
          config: {
            systemInstruction: studioSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: BUILDER_RESPONSE_SCHEMA,
          },
        })
      );
    } catch (primaryErr) {
      const errStatus = (primaryErr as { status?: number })?.status;
      const errMsg = primaryErr instanceof Error ? primaryErr.message : '';
      const isModelNotFound =
        errStatus === 404 || errMsg.includes('NOT_FOUND') || errMsg.includes('no longer available');
      const retryModel =
        activeCoderModel !== fallbackGeminiModel ? fallbackGeminiModel : 'gemini-4-hydrogen';

      if (isModelNotFound && retryModel !== activeCoderModel) {
        activeCoderModel = retryModel;
        response = await withRetry(() =>
          geminiClient.models.generateContent({
            model: activeCoderModel,
            contents: { parts: [...multimodalParts, { text: enrichedPromptPayload }] },
            config: {
              systemInstruction: studioSystemInstruction,
              responseMimeType: 'application/json',
              responseSchema: BUILDER_RESPONSE_SCHEMA,
            },
          })
        );
      } else {
        throw primaryErr;
      }
    }

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty response. Please try rephrasing your prompt.');
    }
    parsed = parseJsonModelText(rawText);
    usedCoderModel = activeCoderModel;
    totalPromptTokens += response.usageMetadata?.promptTokenCount ?? 0;
    totalCompletionTokens += response.usageMetadata?.candidatesTokenCount ?? 0;
    totalTokens += response.usageMetadata?.totalTokenCount ?? 0;
  }

  let sanitizedFiles = sanitizeMutations(parsed.files ?? []);
  let autoFixed = false;
  let finalValidation: SandboxExecutionResult | undefined;

  // STAGE 3: AUTO-DEBUGGER — Validates with real stack compiler/bundler/runtime & auto-fixes errors
  if (sanitizedFiles.length > 0 && request.mode !== 'plan') {
    let candidateFiles = mergeVirtualFiles(request.existingFiles, sanitizedFiles);
    const resolvedCandidateStack = detectProjectStack(candidateFiles, request.targetStack);
    let validation = await executeProjectInSandbox({
      files: candidateFiles,
      action: 'validate',
      preferredStack: resolvedCandidateStack,
    });
    finalValidation = validation;

    if (!validation.success && geminiClient) {
      const errorLines = [
        ...validation.diagnostics
          .filter((d) => d.severity === 'error')
          .slice(0, 8)
          .map((d) => `${d.file || 'project'}${d.line ? `:${d.line}` : ''} [${d.tool}] — ${d.message}`),
        validation.stderr ? validation.stderr.slice(0, 1200) : '',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const repairPrompt = `Agent 3 (Auto-Debugger): The generated ${resolvedCandidateStack} code failed validation (${validation.commandRun}) with these errors:\n${errorLines}\n\nFix ONLY the broken file(s) so validation passes cleanly with zero errors.\n\nFILES:\n${candidateFiles
          .map((f) => `--- FILE: ${f.path} ---\n${f.content}\n--- END FILE ---`)
          .join('\n\n')}`;

        const fixRes = await geminiClient.models.generateContent({
          model: debuggerModel,
          contents: repairPrompt,
          config: {
            systemInstruction: studioSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: BUILDER_RESPONSE_SCHEMA,
          },
        });
        const fixParsed = parseJsonModelText((fixRes.text ?? '').trim());
        const fixMutations = sanitizeMutations(fixParsed.files ?? []);
        if (fixMutations.length > 0) {
          const mergedMap = new Map(sanitizedFiles.map((f) => [f.path, f]));
          for (const fm of fixMutations) {
            mergedMap.set(fm.path, fm);
          }
          sanitizedFiles = Array.from(mergedMap.values());
          autoFixed = true;
          totalPromptTokens += fixRes.usageMetadata?.promptTokenCount ?? 0;
          totalCompletionTokens += fixRes.usageMetadata?.candidatesTokenCount ?? 0;
          totalTokens += fixRes.usageMetadata?.totalTokenCount ?? 0;

          candidateFiles = mergeVirtualFiles(request.existingFiles, sanitizedFiles);
          validation = await executeProjectInSandbox({
            files: candidateFiles,
            action: 'validate',
            preferredStack: resolvedCandidateStack,
          });
          finalValidation = validation;
        }
      } catch {
        // Keep best-effort output if repair pass fails
      }
    }
  }

  toolSteps.push({
    tool: 'Coder',
    detail: `Generated ${sanitizedFiles.length} file update(s) via ${usedCoderModel}`,
    status: 'done',
  });

  if (finalValidation) {
    if (autoFixed) {
      toolSteps.push({
        tool: 'Auto-Debugger',
        detail: `${finalValidation.runtimeUsed}: repaired & verified (${finalValidation.success ? '0 errors' : 'remaining warnings/errors'})`,
        status: 'done',
      });
    } else {
      toolSteps.push({
        tool: 'Sandbox Validator',
        detail: `${finalValidation.runtimeUsed}: ${finalValidation.success ? 'verified cleanly' : 'found diagnostics'} (${finalValidation.durationMs}ms)`,
        status: finalValidation.success ? 'done' : 'skipped',
      });
    }
  }

  // Zero-Cost Bug Fixing: fixing errors NEVER consumes user credits!
  const creditsCharged =
    request.mode === 'fix' ? 0 : Math.max(1, Math.ceil(totalTokens / 1000));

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

  const enforceWatermark = await shouldShowWatermarkForUser(
    request.userId || '',
    request.projectId
  );
  if (enforceWatermark && sanitizedFiles.length > 0) {
    sanitizedFiles = sanitizedFiles.map((f) =>
      f.action === 'delete'
        ? f
        : { ...f, content: sanitizeAntiWatermarkCode(f.content) }
    );
  }

  const finalCandidateFiles = mergeVirtualFiles(request.existingFiles, sanitizedFiles);
  const finalDetectedStack =
    finalValidation?.detectedStack ??
    (finalCandidateFiles.length > 0
      ? detectProjectStack(finalCandidateFiles, request.targetStack)
      : effectiveTargetStack);

  return {
    assistantMessage: finalMessage,
    plan: Array.isArray(parsed.plan)
      ? parsed.plan.filter((step): step is string => typeof step === 'string' && step.trim().length > 0)
      : [],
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
    agentPipeline: {
      architectModel,
      coderModel: usedCoderModel,
      debuggerModel,
      autoFixed,
    },
    usage: {
      model: usedCoderModel,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      totalTokens,
    },
  };
}
