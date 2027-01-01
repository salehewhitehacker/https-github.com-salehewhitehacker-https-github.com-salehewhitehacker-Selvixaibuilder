import { getPublicAuthBearerHeader } from './sessionTokenStore.ts';
import type {
  AIBuildRequest,
  AIBuildResponse,
  AttachmentCategory,
  CollaboratorRole,
  GeneratedMediaItem,
  PreviewBundleResult,
  ProjectStackId,
  RuntimeCapabilitiesResponseDTO,
  SandboxExecutionResult,
  StackStudioLogosConfigDTO,
} from '../../shared/types/models.ts';

async function buildApiAuthHeaders(json = false): Promise<Record<string, string>> {
  const auth = await getPublicAuthBearerHeader();
  return json ? { 'Content-Type': 'application/json', ...auth } : auth;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  aiConfigured: boolean;
}

export interface UploadedVerifiedFile {
  id: string;
  name: string;
  category: AttachmentCategory;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  base64Data?: string;
  extractedText?: string;
  assetUrl?: string;
  securityNote: string;
}

export async function checkServerHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Unable to reach Selvix server.');
  }
  return res.json();
}

export async function fetchAvailableAIProviders(): Promise<
  import('../../shared/types/models.ts').AvailableAIProvidersResponseDTO
> {
  const res = await fetch('/api/ai/providers');
  if (!res.ok) {
    throw new Error('Unable to load configured AI providers.');
  }
  return res.json();
}

export function uploadAndScanAttachments(
  params: {
    userId: string;
    userRole?: CollaboratorRole;
    files: Array<{
      name: string;
      category: AttachmentCategory;
      mimeType: string;
      base64Data: string;
    }>;
  },
  onProgress?: (percent: number) => void
): Promise<UploadedVerifiedFile[]> {
  return new Promise((resolve, reject) => {
    void getPublicAuthBearerHeader()
      .then((authHeaders) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/uploads/process');
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', 'application/json');
        if (authHeaders.Authorization) {
          xhr.setRequestHeader('Authorization', authHeaders.Authorization);
        }

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && onProgress) {
            const pct = Math.min(92, Math.round((event.loaded / event.total) * 90));
            onProgress(pct);
          }
        };

        xhr.onload = () => {
          onProgress?.(100);
          try {
            const parsed = JSON.parse(xhr.responseText || '{}') as {
              files?: UploadedVerifiedFile[];
              error?: string;
            };
            if (xhr.status >= 200 && xhr.status < 300 && Array.isArray(parsed.files)) {
              resolve(parsed.files);
            } else {
              reject(
                new Error(parsed.error || `Upload security check failed (${xhr.status}).`)
              );
            }
          } catch {
            reject(new Error('Invalid server response while scanning uploaded files.'));
          }
        };

        xhr.onerror = () => {
          reject(new Error('Network error while uploading files for security scanning.'));
        };

        xhr.send(JSON.stringify(params));
      })
      .catch(() => reject(new Error('Please sign in before uploading files.')));
  });
}

export async function generateProjectWithAI(
  payload: AIBuildRequest,
  signal?: AbortSignal
): Promise<AIBuildResponse> {
  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    credentials: 'include',
    headers: await buildApiAuthHeaders(true),
    body: JSON.stringify(payload),
    signal,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `AI request failed with status ${res.status}.`;
    throw new Error(message);
  }

  return data as AIBuildResponse;
}

export interface AIBuildJobSummaryDTO {
  runId: string;
  projectId: string | null;
  prompt: string;
  mode: AIBuildRequest['mode'];
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  liveStatusMessage: string;
  hasResult: boolean;
  error?: string;
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface AIBuildJobDetailDTO extends AIBuildJobSummaryDTO {
  events: import('../../shared/types/models.ts').AIExecutionStreamEvent[];
  thoughtText: string;
  thoughtDurationMs: number;
  result?: AIBuildResponse;
  errorStatus?: number;
}

async function consumeAIBuildSseStream(
  res: Response,
  onEvent: (event: import('../../shared/types/models.ts').AIExecutionStreamEvent) => void,
  onStarted?: (runId: string) => void
): Promise<AIBuildResponse> {
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : `AI stream failed with status ${res.status}.`
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: AIBuildResponse | null = null;
  let streamError: string | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine);
        if (eventName === 'started' && typeof parsed?.runId === 'string') {
          onStarted?.(parsed.runId);
        } else if (eventName === 'step') {
          onEvent(parsed);
        } else if (eventName === 'result') {
          finalResult = parsed as AIBuildResponse;
        } else if (eventName === 'error') {
          streamError = typeof parsed?.error === 'string' ? parsed.error : 'AI build failed.';
        }
      } catch {
        // Ignore partial or malformed keepalive chunks
      }
    }
  }

  if (streamError) throw new Error(streamError);
  if (!finalResult) {
    const err = new Error('AI execution stream disconnected before returning a result.');
    err.name = 'StreamDisconnectedError';
    throw err;
  }
  return finalResult;
}

export async function generateProjectWithAIStream(
  payload: AIBuildRequest,
  onEvent: (event: import('../../shared/types/models.ts').AIExecutionStreamEvent) => void,
  signal?: AbortSignal,
  onStarted?: (runId: string) => void
): Promise<AIBuildResponse> {
  const res = await fetch('/api/ai/generate/stream', {
    method: 'POST',
    credentials: 'include',
    headers: await buildApiAuthHeaders(true),
    body: JSON.stringify(payload),
    signal,
  });

  return consumeAIBuildSseStream(res, onEvent, onStarted);
}

export async function reconnectAIBuildJobStream(
  runId: string,
  onEvent: (event: import('../../shared/types/models.ts').AIExecutionStreamEvent) => void,
  signal?: AbortSignal
): Promise<AIBuildResponse> {
  const res = await fetch(`/api/ai/jobs/${encodeURIComponent(runId)}/stream`, {
    method: 'GET',
    credentials: 'include',
    headers: await buildApiAuthHeaders(false),
    signal,
  });

  return consumeAIBuildSseStream(res, onEvent);
}

export async function fetchRecentAIBuildJobs(projectId?: string): Promise<AIBuildJobSummaryDTO[]> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  const res = await fetch(`/api/ai/jobs${query}`, {
    method: 'GET',
    credentials: 'include',
    headers: await buildApiAuthHeaders(false),
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.jobs) ? (data.jobs as AIBuildJobSummaryDTO[]) : [];
}

export async function fetchAIBuildJob(runId: string): Promise<AIBuildJobDetailDTO | null> {
  if (!runId) return null;
  const res = await fetch(`/api/ai/jobs/${encodeURIComponent(runId)}`, {
    method: 'GET',
    credentials: 'include',
    headers: await buildApiAuthHeaders(false),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data?.job ? (data.job as AIBuildJobDetailDTO) : null;
}

export async function cancelAIBuildRun(runId: string): Promise<boolean> {
  if (!runId) return false;
  const res = await fetch('/api/ai/cancel', {
    method: 'POST',
    credentials: 'include',
    headers: await buildApiAuthHeaders(true),
    body: JSON.stringify({ runId }),
  });
  const data = await res.json().catch(() => ({}));
  return Boolean(res.ok && data?.cancelled);
}

export async function bundleProjectForPreview(
  files: Array<{ path: string; content: string }>
): Promise<PreviewBundleResult> {
  const res = await fetch('/api/preview/bundle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      success: false,
      errors: [
        {
          text:
            typeof data.error === 'string'
              ? data.error
              : `Preview bundler failed with status ${res.status}.`,
        },
      ],
    };
  }

  return data as PreviewBundleResult;
}

export async function fetchRuntimeCapabilities(
  refresh = false
): Promise<RuntimeCapabilitiesResponseDTO> {
  const res = await fetch(
    `/api/runtime/capabilities${refresh ? '?refresh=1' : ''}`,
    {
      credentials: 'include',
      headers: await buildApiAuthHeaders(false),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Failed to check runtime capabilities (${res.status}).`
    );
  }
  return data as RuntimeCapabilitiesResponseDTO;
}

export async function fetchPublicStackLogos(): Promise<StackStudioLogosConfigDTO> {
  const res = await fetch('/api/public/stack-logos');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Failed to load custom stack logos (${res.status}).`
    );
  }
  const logos = (data?.logos ?? {}) as Partial<StackStudioLogosConfigDTO>;
  return {
    stackLogos:
      logos.stackLogos && typeof logos.stackLogos === 'object' ? logos.stackLogos : {},
    databaseLogos:
      logos.databaseLogos && typeof logos.databaseLogos === 'object'
        ? logos.databaseLogos
        : {},
    updatedBy: logos.updatedBy ?? null,
    updatedAt: logos.updatedAt ?? null,
  };
}

export async function executeProjectSandboxApi(params: {
  files: Array<{ path: string; content: string }>;
  action: 'validate' | 'run' | 'test';
  targetStack?: ProjectStackId;
}): Promise<SandboxExecutionResult> {
  const res = await fetch('/api/runtime/execute', {
    method: 'POST',
    credentials: 'include',
    headers: await buildApiAuthHeaders(true),
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Sandbox execution failed (${res.status}).`
    );
  }
  return data as SandboxExecutionResult;
}

export async function generateStudioImagesApi(params: {
  prompt: string;
  count?: number;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  referenceImages?: Array<{ mimeType: string; base64Data: string }>;
}): Promise<{ images: GeneratedMediaItem[]; provider: string }> {
  const res = await fetch('/api/ai/generate-images', {
    method: 'POST',
    credentials: 'include',
    headers: await buildApiAuthHeaders(true),
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : `Image generation failed (${res.status}).`
    );
  }
  return data as { images: GeneratedMediaItem[]; provider: string };
}
