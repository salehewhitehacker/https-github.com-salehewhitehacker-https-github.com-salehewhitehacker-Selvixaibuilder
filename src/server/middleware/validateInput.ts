import type { NextFunction, Request, Response } from 'express';
import type {
  AIBuildAttachmentInput,
  AIBuildRequest,
  AttachmentCategory,
} from '../../shared/types/models.ts';

const MAX_PROMPT_LENGTH = 16000;
const MAX_FILES_COUNT = 80;
const MAX_FILE_BYTES = 150_000;
const MAX_ATTACHMENTS_COUNT = 6;
const MAX_ATTACHMENT_BASE64_CHARS = 7_500_000;
const MAX_ATTACHMENT_TEXT_CHARS = 85_000;
const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_ATTACHMENT_CATEGORIES = new Set<AttachmentCategory>([
  'image',
  'screenshot',
  'document',
  'code',
]);

export function sanitizeVirtualPath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!trimmed || trimmed.length > 200) return null;
  if (trimmed.includes('\0')) return null;

  const segments = trimmed.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    return null;
  }

  return trimmed;
}

export function validateAIBuildRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const body = req.body as Partial<AIBuildRequest> | undefined;

  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Request body must be a valid JSON object.' });
    return;
  }

  const rawAttachments = Array.isArray(body.attachments) ? body.attachments : [];
  if (rawAttachments.length > MAX_ATTACHMENTS_COUNT) {
    res.status(400).json({
      error: `Too many attachments (max ${MAX_ATTACHMENTS_COUNT} per prompt).`,
    });
    return;
  }

  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (rawPrompt.length < 2 && rawAttachments.length === 0) {
    res.status(400).json({ error: 'Please provide a descriptive prompt or attach a reference file.' });
    return;
  }

  if (rawPrompt.length > MAX_PROMPT_LENGTH) {
    res.status(400).json({
      error: `Prompt exceeds maximum length of ${MAX_PROMPT_LENGTH} characters.`,
    });
    return;
  }

  const mode = body.mode ?? 'build';
  if (mode !== 'build' && mode !== 'chat' && mode !== 'plan' && mode !== 'fix') {
    res.status(400).json({ error: 'Invalid mode. Must be "build", "chat", "plan", or "fix".' });
    return;
  }

  const normalizedAttachments: AIBuildAttachmentInput[] = [];
  for (const att of rawAttachments) {
    if (
      !att ||
      typeof att.id !== 'string' ||
      typeof att.name !== 'string' ||
      typeof att.mimeType !== 'string' ||
      !ALLOWED_ATTACHMENT_CATEGORIES.has(att.category)
    ) {
      res.status(400).json({ error: 'Invalid attachment metadata.' });
      return;
    }
    if (!ALLOWED_ATTACHMENT_MIMES.has(att.mimeType)) {
      res.status(400).json({ error: `Unsupported attachment MIME type: ${att.mimeType}` });
      return;
    }
    if (
      typeof att.base64Data === 'string' &&
      att.base64Data.length > MAX_ATTACHMENT_BASE64_CHARS
    ) {
      res.status(400).json({ error: `Attachment "${att.name}" exceeds size limit.` });
      return;
    }
    normalizedAttachments.push({
      id: att.id.slice(0, 80),
      name: att.name.slice(0, 120),
      category: att.category,
      mimeType: att.mimeType,
      base64Data: typeof att.base64Data === 'string' ? att.base64Data : undefined,
      extractedText:
        typeof att.extractedText === 'string'
          ? att.extractedText.slice(0, MAX_ATTACHMENT_TEXT_CHARS)
          : undefined,
    });
  }

  const existingFiles = Array.isArray(body.existingFiles) ? body.existingFiles : [];
  if (existingFiles.length > MAX_FILES_COUNT) {
    res.status(400).json({ error: `Too many files in project (max ${MAX_FILES_COUNT}).` });
    return;
  }

  const normalizedFiles: Array<{ path: string; content: string }> = [];
  for (const file of existingFiles) {
    if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') {
      res.status(400).json({ error: 'Each file entry must include string path and content.' });
      return;
    }
    const safePath = sanitizeVirtualPath(file.path);
    if (!safePath) {
      res.status(400).json({ error: `Invalid file path: ${file.path}` });
      return;
    }
    if (file.content.length > MAX_FILE_BYTES) {
      res.status(400).json({ error: `File "${safePath}" exceeds 150KB limit.` });
      return;
    }
    normalizedFiles.push({ path: safePath, content: file.content });
  }

  const history = Array.isArray(body.conversationHistory) ? body.conversationHistory : [];
  const normalizedHistory = history
    .slice(-14)
    .filter(
      (msg) =>
        msg &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string'
    )
    .map((msg) => ({
      role: msg.role,
      content: msg.content.slice(0, 3000),
    }));

  const rawSel = body.selectedElement;
  const selectedElement =
    rawSel &&
    typeof rawSel === 'object' &&
    typeof rawSel.tagName === 'string' &&
    typeof rawSel.selector === 'string'
      ? {
          tagName: rawSel.tagName.trim().slice(0, 32),
          textSnippet:
            typeof rawSel.textSnippet === 'string' ? rawSel.textSnippet.trim().slice(0, 300) : '',
          selector: rawSel.selector.trim().slice(0, 160),
          className:
            typeof rawSel.className === 'string' ? rawSel.className.trim().slice(0, 200) : undefined,
        }
      : undefined;

  const allowedProviders = new Set(['gemini', 'deepseek', 'openrouter', 'groq']);
  const preferredProvider =
    typeof body.preferredProvider === 'string' &&
    allowedProviders.has(body.preferredProvider.trim())
      ? (body.preferredProvider.trim() as AIBuildRequest['preferredProvider'])
      : undefined;

  const preferredModel =
    typeof body.preferredModel === 'string' && body.preferredModel.trim()
      ? body.preferredModel.trim().slice(0, 100)
      : undefined;

  const approvedPlan =
    typeof body.approvedPlan === 'string' && body.approvedPlan.trim()
      ? body.approvedPlan.trim().slice(0, 10_000)
      : undefined;

  req.body = {
    userId:
      typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim().slice(0, 120)
        : undefined,
    userPlanTier:
      typeof body.userPlanTier === 'string' && body.userPlanTier.trim()
        ? body.userPlanTier.trim().slice(0, 40)
        : undefined,
    projectId:
      typeof body.projectId === 'string' && body.projectId.trim()
        ? body.projectId.trim().slice(0, 120)
        : undefined,
    prompt:
      rawPrompt ||
      'Analyze the attached visual references, documents, or code files and build or update the application accordingly.',
    mode,
    projectName:
      typeof body.projectName === 'string' && body.projectName.trim()
        ? body.projectName.trim().slice(0, 80)
        : 'Untitled Project',
    targetStack:
      typeof body.targetStack === 'string' && body.targetStack.trim()
        ? (body.targetStack.trim().slice(0, 40) as AIBuildRequest['targetStack'])
        : undefined,
    targetDatabase:
      typeof body.targetDatabase === 'string' && body.targetDatabase.trim()
        ? (body.targetDatabase.trim().slice(0, 30) as AIBuildRequest['targetDatabase'])
        : undefined,
    preferredProvider,
    preferredModel,
    approvedPlan,
    existingFiles: normalizedFiles,
    conversationHistory: normalizedHistory,
    attachments: normalizedAttachments,
    selectedElement,
    errorContext:
      typeof body.errorContext === 'string' ? body.errorContext.slice(0, 4000) : undefined,
  } satisfies AIBuildRequest;

  next();
}

export function validateBundleRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const body = req.body as { files?: Array<{ path: string; content: string }> } | undefined;
  if (!body || !Array.isArray(body.files)) {
    res.status(400).json({ error: 'Request must include a files array.' });
    return;
  }
  if (body.files.length > MAX_FILES_COUNT) {
    res.status(400).json({ error: `Too many files (max ${MAX_FILES_COUNT}).` });
    return;
  }

  const cleanFiles: Array<{ path: string; content: string }> = [];
  for (const file of body.files) {
    if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') {
      res.status(400).json({ error: 'Invalid file entry.' });
      return;
    }
    const safePath = sanitizeVirtualPath(file.path);
    if (!safePath) {
      res.status(400).json({ error: `Unsafe file path: ${file.path}` });
      return;
    }
    if (file.content.length > MAX_FILE_BYTES) {
      res.status(400).json({ error: `File "${safePath}" exceeds size limit.` });
      return;
    }
    cleanFiles.push({ path: safePath, content: file.content });
  }

  req.body = { files: cleanFiles };
  next();
}

export function validateSandboxRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const body = req.body as
    | {
        files?: Array<{ path: string; content: string }>;
        action?: string;
        targetStack?: string;
      }
    | undefined;
  if (!body || !Array.isArray(body.files) || body.files.length === 0) {
    res.status(400).json({ error: 'Request must include a non-empty files array.' });
    return;
  }
  if (body.files.length > MAX_FILES_COUNT) {
    res.status(400).json({ error: `Too many files (max ${MAX_FILES_COUNT}).` });
    return;
  }

  const cleanFiles: Array<{ path: string; content: string }> = [];
  for (const file of body.files) {
    if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') {
      res.status(400).json({ error: 'Invalid file entry.' });
      return;
    }
    const safePath = sanitizeVirtualPath(file.path);
    if (!safePath) {
      res.status(400).json({ error: `Unsafe file path: ${file.path}` });
      return;
    }
    if (file.content.length > MAX_FILE_BYTES) {
      res.status(400).json({ error: `File "${safePath}" exceeds size limit.` });
      return;
    }
    cleanFiles.push({ path: safePath, content: file.content });
  }

  const action =
    body.action === 'validate' || body.action === 'test' || body.action === 'run'
      ? body.action
      : 'run';

  req.body = {
    files: cleanFiles,
    action,
    targetStack:
      typeof body.targetStack === 'string' && body.targetStack.trim()
        ? body.targetStack.trim().slice(0, 40)
        : undefined,
  };
  next();
}
