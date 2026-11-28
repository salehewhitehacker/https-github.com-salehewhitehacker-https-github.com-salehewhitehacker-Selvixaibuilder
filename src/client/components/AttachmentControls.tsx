import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileCode2,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AttachmentCategory, PromptAttachment } from '../../shared/types/models.ts';

interface AttachmentPlusButtonProps {
  disabled?: boolean;
  onSelectFiles: (files: FileList, category: AttachmentCategory) => void;
  onOpenTemplates?: () => void;
  onOpenImageGenerator?: () => void;
}

export const AttachmentPlusButton: React.FC<AttachmentPlusButtonProps> = ({
  disabled = false,
  onSelectFiles,
  onOpenTemplates,
  onOpenImageGenerator,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const screenshotInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    category: AttachmentCategory
  ) => {
    if (e.target.files && e.target.files.length > 0) {
      onSelectFiles(e.target.files, category);
    }
    e.target.value = '';
    setMenuOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setMenuOpen((v) => !v)}
        className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
          menuOpen
            ? 'border-[#0B57D0] bg-[#0B57D0] text-white'
            : 'border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:border-orange-500 text-slate-700 dark:text-slate-200'
        } disabled:opacity-40`}
        title="Attach images, documents, code, or UI screenshots"
        aria-label="Open attachment menu"
      >
        <Plus className="w-4 h-4" />
      </button>

      {/* Hidden Functional File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'image')}
      />
      <input
        ref={docInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'document')}
      />
      <input
        ref={codeInputRef}
        type="file"
        multiple
        accept=".tsx,.ts,.jsx,.js,.mjs,.css,.html,.json,.md,.py,.sql,.txt"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'code')}
      />
      <input
        ref={screenshotInputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'screenshot')}
      />

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-20"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute left-0 bottom-10 w-72 rounded-2xl p-[1px] bg-gradient-to-br from-[#2589FF]/60 via-slate-200 dark:via-white/10 to-[#F97316]/60 shadow-2xl z-30">
            <div className="rounded-[15px] bg-white dark:bg-[#0B1222] p-2 space-y-1 text-left">
              <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                <span>Add to Selvix Prompt</span>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              </div>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0 mt-0.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Upload Image
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    PNG, JPG, JPEG, WEBP (multi-image)
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Upload Documents
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    PDF, DOCX, TXT specs &amp; briefs
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => codeInputRef.current?.click()}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <FileCode2 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Import Code
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    TSX, TS, JS, CSS, HTML, JSON, PY
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => screenshotInputRef.current?.click()}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Camera className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Screenshot Reference
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    UI designs &amp; sites for Vision AI
                  </div>
                </div>
              </button>

              {onOpenImageGenerator && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenImageGenerator();
                  }}
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                >
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                    <ImagePlus className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Generate AI Images
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Create 1–4 photos, logos &amp; banners
                    </div>
                  </div>
                </button>
              )}

              {onOpenTemplates && (
                <div className="pt-1 mt-1 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenTemplates();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#0B57D0]" />
                    <span>Browse Starter Templates</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

interface AttachmentPreviewStripProps {
  attachments: PromptAttachment[];
  uploading: boolean;
  uploadProgress: number;
  uploadError: string | null;
  onRemove: (id: string) => void;
  onClearError: () => void;
  onPreviewImage?: (attachmentId: string) => void;
}

export const AttachmentPreviewStrip: React.FC<AttachmentPreviewStripProps> = ({
  attachments,
  uploading,
  uploadProgress,
  uploadError,
  onRemove,
  onClearError,
  onPreviewImage,
}) => {
  if (attachments.length === 0 && !uploading && !uploadError) return null;

  return (
    <div className="space-y-2 pb-2">
      {/* Progress Bar */}
      {uploading && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/80 dark:bg-blue-950/30 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#0B57D0] dark:text-[#60A5FA]">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              Scanning &amp; verifying upload...
            </span>
            <span className="tabular-nums font-mono">{uploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-blue-200/70 dark:bg-blue-900/40 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0B57D0] to-orange-500 transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Upload Error Banner */}
      {uploadError && (
        <div className="rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-300">
          <span className="inline-flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </span>
          <button
            type="button"
            onClick={onClearError}
            className="text-red-600 dark:text-red-300 hover:opacity-80 shrink-0"
            aria-label="Dismiss upload error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Attached File Thumbnails & Chips */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att) => {
            const isVisual =
              (att.category === 'image' || att.category === 'screenshot') &&
              (att.assetUrl || att.previewUrl);
            const imgSrc = att.assetUrl || att.previewUrl;

            return (
              <div
                key={att.id}
                className="relative group flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0A101E] pr-7 pl-1.5 py-1.5 max-w-[210px]"
              >
                {isVisual && imgSrc ? (
                  <button
                    type="button"
                    onClick={() => onPreviewImage?.(att.id)}
                    className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 shrink-0 group/thumb focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0]"
                    title="Click to preview, zoom, or annotate image"
                  >
                    <img
                      src={imgSrc}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center text-white">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0">
                    {att.category === 'code' ? (
                      <FileCode2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <FileText className="w-4 h-4 text-orange-500" />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {att.name}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      {att.category === 'screenshot'
                        ? 'UI Screenshot'
                        : att.category === 'image'
                        ? 'Image'
                        : att.category === 'code'
                        ? 'Code'
                        : 'Doc'}{' '}
                      · {Math.max(1, Math.round(att.sizeBytes / 1024))}KB
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemove(att.id)}
                  className="absolute top-1 right-1 p-0.5 rounded-full bg-white dark:bg-[#182238] border border-slate-200 dark:border-white/15 text-slate-500 hover:text-red-500 transition-colors"
                  title="Remove attachment"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
