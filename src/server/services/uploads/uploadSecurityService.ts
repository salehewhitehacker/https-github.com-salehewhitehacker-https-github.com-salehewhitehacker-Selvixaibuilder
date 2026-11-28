import crypto from 'crypto';
import path from 'path';
import JSZip from 'jszip';
import type { AttachmentCategory, CollaboratorRole } from '../../../shared/types/models.ts';
import { saveMediaBuffer } from '../ai/imageStudioService.ts';

export interface RawUploadFile {
  name: string;
  category: AttachmentCategory;
  mimeType: string;
  base64Data: string;
}

export interface VerifiedUploadFile {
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

interface StoredVaultRecord extends VerifiedUploadFile {
  userId: string;
  expiresAt: number;
}

// Ephemeral user-scoped server memory vault (never written to public web root)
const uploadVault = new Map<string, StoredVaultRecord>();
const VAULT_TTL_MS = 30 * 60 * 1000;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const MAX_CODE_BYTES = 1 * 1024 * 1024;
const MAX_DOCX_UNCOMPRESSED_BYTES = 10 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const DOC_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);
const CODE_EXTENSIONS = new Set([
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
  '.txt',
]);

function pruneVault(): void {
  const now = Date.now();
  for (const [id, item] of uploadVault.entries()) {
    if (item.expiresAt <= now) {
      uploadVault.delete(id);
    }
  }
}

export function checkUploadPermission(userId: string, role?: CollaboratorRole): { allowed: boolean; reason?: string } {
  if (!userId || userId.trim().length < 3) {
    return { allowed: false, reason: 'Valid workspace user identity is required to upload files.' };
  }
  if (role === 'viewer') {
    return {
      allowed: false,
      reason: 'Read-only collaborators (Can view) do not have upload permissions on this project.',
    };
  }
  return { allowed: true };
}

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'attachment').replace(/[^\w.\- ]+/g, '_').trim();
  return base.slice(0, 120) || 'attachment';
}

function hasPngMagic(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function hasJpegMagic(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function hasWebpMagic(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function hasPdfMagic(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function hasZipMagic(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)
  );
}

function scanPdfForActivePayloads(buf: Buffer): string | null {
  const ascii = buf.toString('latin1');
  if (/\/(JavaScript|JS|Launch|SubmitForm|ImportData)\b/i.test(ascii)) {
    return 'PDF rejected: active script or launch actions are not permitted.';
  }
  return null;
}

async function extractDocxTextSafely(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  let totalUncompressed = 0;

  for (const [entryName, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const lower = entryName.toLowerCase();
    if (lower.includes('vbaproject.bin') || lower.endsWith('.exe') || lower.endsWith('.dll')) {
      throw new Error('DOCX rejected: embedded macros or binary executables are not allowed.');
    }
    const contentBuf = await entry.async('nodebuffer');
    totalUncompressed += contentBuf.length;
    if (totalUncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new Error('DOCX rejected: archive exceeds safe uncompressed size limit (10MB).');
    }
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid DOCX file: missing word/document.xml.');
  }

  const xml = await docEntry.async('string');
  const plainText = xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return plainText.slice(0, 60_000);
}

function validateAndCleanText(buf: Buffer): string {
  if (buf.includes(0x00)) {
    throw new Error('File rejected: binary null bytes detected in text/code upload.');
  }
  return buf.toString('utf8').replace(/\r\n/g, '\n').slice(0, 80_000);
}

export async function processAndScanUpload(
  userId: string,
  raw: RawUploadFile
): Promise<VerifiedUploadFile> {
  pruneVault();

  const safeName = sanitizeFileName(raw.name);
  const ext = path.extname(safeName).toLowerCase();

  if (typeof raw.base64Data !== 'string' || !raw.base64Data.trim()) {
    throw new Error(`Upload "${safeName}" has empty payload.`);
  }

  const cleanBase64 = raw.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0) {
    throw new Error(`Upload "${safeName}" could not be decoded.`);
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const id = `upl-${crypto.randomUUID()}`;

  if (raw.category === 'image' || raw.category === 'screenshot') {
    if (!IMAGE_EXTENSIONS.has(ext) || !IMAGE_MIMES.has(raw.mimeType)) {
      throw new Error(
        `Unsupported image format "${safeName}". Allowed formats: PNG, JPG, JPEG, WEBP.`
      );
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error(`Image "${safeName}" exceeds the 5 MB per-file limit.`);
    }

    const validSignature =
      (ext === '.png' && hasPngMagic(buffer)) ||
      ((ext === '.jpg' || ext === '.jpeg') && hasJpegMagic(buffer)) ||
      (ext === '.webp' && hasWebpMagic(buffer));

    if (!validSignature) {
      throw new Error(
        `Security check failed for "${safeName}": file signature does not match ${ext.toUpperCase()}.`
      );
    }

    const finalMime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const mediaItem = saveMediaBuffer({
      buffer,
      mimeType: finalMime,
      prompt: `Uploaded ${raw.category}: ${safeName}`,
      name: safeName,
    });

    const record: StoredVaultRecord = {
      id,
      userId,
      name: safeName,
      category: raw.category,
      mimeType: finalMime,
      sizeBytes: buffer.length,
      sha256,
      base64Data: cleanBase64,
      assetUrl: mediaItem.url,
      securityNote: 'Signature verified & safe image payload',
      expiresAt: Date.now() + VAULT_TTL_MS,
    };
    uploadVault.set(id, record);
    const { userId: _uid, expiresAt: _exp, ...verified } = record;
    return verified;
  }

  if (raw.category === 'document') {
    if (!DOC_EXTENSIONS.has(ext)) {
      throw new Error(
        `Unsupported document "${safeName}". Allowed formats: PDF, DOCX, TXT.`
      );
    }
    if (buffer.length > MAX_DOC_BYTES) {
      throw new Error(`Document "${safeName}" exceeds the 5 MB limit.`);
    }

    if (ext === '.pdf') {
      if (!hasPdfMagic(buffer)) {
        throw new Error(`Security check failed: "${safeName}" is not a valid PDF document.`);
      }
      const pdfWarning = scanPdfForActivePayloads(buffer);
      if (pdfWarning) {
        throw new Error(pdfWarning);
      }

      const record: StoredVaultRecord = {
        id,
        userId,
        name: safeName,
        category: 'document',
        mimeType: 'application/pdf',
        sizeBytes: buffer.length,
        sha256,
        base64Data: cleanBase64,
        securityNote: 'PDF signature verified & scanned for active scripts',
        expiresAt: Date.now() + VAULT_TTL_MS,
      };
      uploadVault.set(id, record);
      const { userId: _uid, expiresAt: _exp, ...verified } = record;
      return verified;
    }

    if (ext === '.docx') {
      if (!hasZipMagic(buffer)) {
        throw new Error(`Security check failed: "${safeName}" is not a valid DOCX package.`);
      }
      const extractedText = await extractDocxTextSafely(buffer);
      const record: StoredVaultRecord = {
        id,
        userId,
        name: safeName,
        category: 'document',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: buffer.length,
        sha256,
        extractedText,
        securityNote: 'DOCX scanned for macros & text safely extracted',
        expiresAt: Date.now() + VAULT_TTL_MS,
      };
      uploadVault.set(id, record);
      const { userId: _uid, expiresAt: _exp, ...verified } = record;
      return verified;
    }

    const text = validateAndCleanText(buffer);
    const record: StoredVaultRecord = {
      id,
      userId,
      name: safeName,
      category: 'document',
      mimeType: 'text/plain',
      sizeBytes: buffer.length,
      sha256,
      extractedText: text,
      securityNote: 'UTF-8 plain text verified',
      expiresAt: Date.now() + VAULT_TTL_MS,
    };
    uploadVault.set(id, record);
    const { userId: _uid, expiresAt: _exp, ...verified } = record;
    return verified;
  }

  // Code import category
  if (!CODE_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported code file "${safeName}". Supported: .tsx, .ts, .jsx, .js, .css, .html, .json, .md, .py, .sql, .txt`
    );
  }
  if (buffer.length > MAX_CODE_BYTES) {
    throw new Error(`Code file "${safeName}" exceeds the 1 MB limit.`);
  }

  const codeText = validateAndCleanText(buffer);
  const record: StoredVaultRecord = {
    id,
    userId,
    name: safeName,
    category: 'code',
    mimeType: 'text/plain',
    sizeBytes: buffer.length,
    sha256,
    extractedText: codeText,
    securityNote: 'Source code verified & sanitized',
    expiresAt: Date.now() + VAULT_TTL_MS,
  };
  uploadVault.set(id, record);
  const { userId: _uid, expiresAt: _exp, ...verified } = record;
  return verified;
}
