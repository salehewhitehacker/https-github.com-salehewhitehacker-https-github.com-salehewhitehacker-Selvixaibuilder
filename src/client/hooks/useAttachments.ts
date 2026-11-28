import { useCallback, useState } from 'react';
import type {
  AttachmentCategory,
  CollaboratorRole,
  PromptAttachment,
} from '../../shared/types/models.ts';
import { uploadAndScanAttachments } from '../services/apiClient.ts';

const MAX_ATTACHMENTS = 6;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const MAX_CODE_BYTES = 1 * 1024 * 1024;

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const DOC_EXTS = ['.pdf', '.docx', '.txt'];
const CODE_EXTS = [
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '.mjs',
  '.css',
  '.html',
  '.json',
  '.md',
  '.py',
  '.sql',
];

function getExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

export function classifyFileCategory(file: File): AttachmentCategory | null {
  const ext = getExt(file.name);
  if (IMAGE_EXTS.includes(ext)) return 'image';
  if (ext === '.pdf' || ext === '.docx') return 'document';
  if (CODE_EXTS.includes(ext)) return 'code';
  if (ext === '.txt') return 'document';
  return null;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function createCompactThumbnail(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } else {
          resolve(undefined);
        }
      } catch {
        resolve(undefined);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(undefined);
    };
    img.src = objectUrl;
  });
}

export function serializeAttachmentsForHistory(
  items: PromptAttachment[]
): PromptAttachment[] {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    previewUrl: item.assetUrl || item.previewUrl,
    assetUrl: item.assetUrl,
    scanStatus: item.scanStatus,
    securityNote: item.securityNote,
  }));
}

export function useAttachments(userId: string, userRole: CollaboratorRole = 'owner') {
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const processFiles = useCallback(
    async (fileList: FileList | File[], forcedCategory?: AttachmentCategory) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      if (userRole === 'viewer') {
        setUploadError('Read-only collaborators (Can view) cannot upload files.');
        return;
      }

      if (attachments.length + incoming.length > MAX_ATTACHMENTS) {
        setUploadError(`You can attach up to ${MAX_ATTACHMENTS} files per prompt.`);
        return;
      }

      setUploadError(null);
      setUploading(true);
      setUploadProgress(8);

      try {
        const prepared: Array<{
          name: string;
          category: AttachmentCategory;
          mimeType: string;
          base64Data: string;
          previewUrl?: string;
        }> = [];

        for (const file of incoming) {
          const ext = getExt(file.name);
          const category = forcedCategory ?? classifyFileCategory(file);
          if (!category) {
            throw new Error(
              `Unsupported file type "${file.name}". Allowed: PNG/JPG/JPEG/WEBP, PDF/DOCX/TXT, or code files.`
            );
          }

          if ((category === 'image' || category === 'screenshot') && !IMAGE_EXTS.includes(ext)) {
            throw new Error(`"${file.name}" must be PNG, JPG, JPEG, or WEBP.`);
          }
          if (category === 'document' && !DOC_EXTS.includes(ext)) {
            throw new Error(`"${file.name}" must be PDF, DOCX, or TXT.`);
          }
          if (category === 'code' && !CODE_EXTS.includes(ext) && ext !== '.txt') {
            throw new Error(`Unsupported code file extension for "${file.name}".`);
          }

          const maxBytes =
            category === 'code'
              ? MAX_CODE_BYTES
              : category === 'document'
              ? MAX_DOC_BYTES
              : MAX_IMAGE_BYTES;

          if (file.size > maxBytes) {
            const mb = (maxBytes / (1024 * 1024)).toFixed(0);
            throw new Error(`"${file.name}" exceeds the ${mb} MB size limit.`);
          }

          const [base64Data, previewUrl] = await Promise.all([
            readFileAsBase64(file),
            createCompactThumbnail(file),
          ]);

          const fallbackMime =
            ext === '.png'
              ? 'image/png'
              : ext === '.webp'
              ? 'image/webp'
              : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.pdf'
              ? 'application/pdf'
              : ext === '.docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'text/plain';

          prepared.push({
            name: file.name,
            category,
            mimeType: file.type || fallbackMime,
            base64Data,
            previewUrl,
          });
        }

        const verified = await uploadAndScanAttachments(
          {
            userId,
            userRole,
            files: prepared.map((p) => ({
              name: p.name,
              category: p.category,
              mimeType: p.mimeType,
              base64Data: p.base64Data,
            })),
          },
          (pct) => setUploadProgress(pct)
        );

        const nextItems: PromptAttachment[] = verified.map((v, idx) => ({
          id: v.id,
          name: v.name,
          category: v.category,
          mimeType: v.mimeType,
          sizeBytes: v.sizeBytes,
          base64Data: v.base64Data,
          extractedText: v.extractedText,
          previewUrl: v.assetUrl || prepared[idx]?.previewUrl,
          assetUrl: v.assetUrl,
          scanStatus: 'verified',
          securityNote: v.securityNote,
        }));

        setAttachments((prev) => [...prev, ...nextItems].slice(0, MAX_ATTACHMENTS));
      } catch (err: unknown) {
        setUploadError(
          err instanceof Error ? err.message : 'Failed to validate and scan upload.'
        );
      } finally {
        setUploading(false);
        setTimeout(() => setUploadProgress(0), 400);
      }
    },
    [attachments.length, userId, userRole]
  );

  const attachDataUrl = useCallback(
    async (dataUrl: string, fileName: string, category: AttachmentCategory = 'screenshot') => {
      try {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        await processFiles([file], category);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to attach image.');
      }
    },
    [processFiles]
  );

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments([]);
    setUploadError(null);
  }, []);

  return {
    attachments,
    uploading,
    uploadProgress,
    uploadError,
    clearUploadError: () => setUploadError(null),
    processFiles,
    attachDataUrl,
    removeAttachment,
    clearAttachments,
  };
}
