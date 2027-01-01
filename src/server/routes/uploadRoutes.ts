import { Router } from 'express';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  checkUploadPermission,
  processAndScanUpload,
  type RawUploadFile,
} from '../services/uploads/uploadSecurityService.ts';
import type { AttachmentCategory } from '../../shared/types/models.ts';

export const uploadRouter = Router();

const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 45,
  message: 'Upload rate limit reached. Please wait a few minutes before uploading more files.',
});

const VALID_CATEGORIES = new Set<AttachmentCategory>([
  'image',
  'screenshot',
  'document',
  'code',
]);

uploadRouter.post('/process', uploadRateLimiter, async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized: Please sign in before uploading files.' });
      return;
    }

    const body = req.body as {
      files?: Array<{
        name?: string;
        category?: AttachmentCategory;
        mimeType?: string;
        base64Data?: string;
      }>;
    } | null;

    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid upload request payload.' });
      return;
    }

    const userId = caller.uid;
    const permission = checkUploadPermission(userId, 'owner');
    if (!permission.allowed) {
      res.status(403).json({ error: permission.reason });
      return;
    }

    if (!Array.isArray(body.files) || body.files.length === 0) {
      res.status(400).json({ error: 'Please select at least one file to upload.' });
      return;
    }

    if (body.files.length > 6) {
      res.status(400).json({ error: 'Maximum 6 attachments per message.' });
      return;
    }

    const verifiedFiles = [];
    for (const item of body.files) {
      if (
        !item ||
        typeof item.name !== 'string' ||
        typeof item.base64Data !== 'string' ||
        !item.category ||
        !VALID_CATEGORIES.has(item.category)
      ) {
        res.status(400).json({ error: 'Malformed file entry in upload batch.' });
        return;
      }

      const raw: RawUploadFile = {
        name: item.name,
        category: item.category,
        mimeType: typeof item.mimeType === 'string' ? item.mimeType : 'application/octet-stream',
        base64Data: item.base64Data,
      };

      const verified = await processAndScanUpload(userId, raw);
      verifiedFiles.push(verified);
    }

    res.json({ files: verifiedFiles });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'File upload security verification failed.';
    res.status(400).json({ error: message });
  }
});
