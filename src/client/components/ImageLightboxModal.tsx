import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Minus,
  Moon,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Sun,
  Trash2,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';

export interface LightboxImageItem {
  id: string;
  url: string;
  name: string;
  subtitle?: string;
  sizeBytes?: number;
  prompt?: string;
  mimeType?: string;
  isPendingAttachment?: boolean;
}

interface ImageLightboxModalProps {
  open: boolean;
  images: LightboxImageItem[];
  initialIndex?: number;
  onClose: () => void;
  onAttachToChat?: (item: LightboxImageItem) => Promise<void> | void;
  onAskAIAboutImage?: (item: LightboxImageItem) => Promise<void> | void;
  onSaveAnnotatedImage?: (dataUrl: string, filename: string) => Promise<void> | void;
  onRemovePending?: (id: string) => void;
}

interface Stroke {
  color: string;
  points: Array<{ x: number; y: number }>;
}

const PEN_COLORS = ['#FF9500', '#155EEF', '#EF4444', '#10B981'];

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  open,
  images,
  initialIndex = 0,
  onClose,
  onAttachToChat,
  onAskAIAboutImage,
  onSaveAnnotatedImage,
  onRemovePending,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [backdrop, setBackdrop] = useState<'light' | 'dark' | 'grid'>('light');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [attachedNotice, setAttachedNotice] = useState(false);

  // Annotation drawing state
  const [annotateMode, setAnnotateMode] = useState(false);
  const [penColor, setPenColor] = useState('#FF9500');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [savingAnnotated, setSavingAnnotated] = useState(false);

  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)));
      setZoom(100);
      setRotation(0);
      setPan({ x: 0, y: 0 });
      setAnnotateMode(false);
      setStrokes([]);
      setNaturalSize(null);
    }
  }, [open, initialIndex, images.length]);

  useEffect(() => {
    setZoom(100);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setStrokes([]);
    setNaturalSize(null);
  }, [index]);

  const activeItem = images[index] ?? null;

  const goPrev = useCallback(() => {
    if (images.length <= 1) return;
    setIndex((i) => (i - 1 + images.length) % images.length);
  }, [images.length]);

  const goNext = useCallback(() => {
    if (images.length <= 1) return;
    setIndex((i) => (i + 1) % images.length);
  }, [images.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(300, z + 25));
      else if (e.key === '-') setZoom((z) => Math.max(50, z - 25));
      else if (e.key === '0') {
        setZoom(100);
        setRotation(0);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, goPrev, goNext]);

  // Redraw annotation strokes whenever strokes or canvas dimensions update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = Math.max(3, Math.round(canvas.width / 160));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height);
      }
      ctx.stroke();
    }
  }, [strokes, annotateMode, naturalSize]);

  if (!open || !activeItem) return null;

  const handleDownload = async () => {
    try {
      const res = await fetch(activeItem.url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      link.download = activeItem.name || 'selvix-image.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
    } catch {
      const link = document.createElement('a');
      link.href = activeItem.url;
      link.download = activeItem.name || 'selvix-image.png';
      link.click();
    }
  };

  const handleCopyImage = async () => {
    try {
      const res = await fetch(activeItem.url);
      const blob = await res.blob();
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const pngBlob =
          blob.type === 'image/png'
            ? blob
            : await new Promise<Blob>((resolve) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                  const c = document.createElement('canvas');
                  c.width = img.naturalWidth || 800;
                  c.height = img.naturalHeight || 800;
                  c.getContext('2d')?.drawImage(img, 0, 0);
                  c.toBlob((b) => resolve(b || blob), 'image/png');
                };
                img.onerror = () => resolve(blob);
                img.src = URL.createObjectURL(blob);
              });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
        return;
      }
    } catch {
      // Fallback to copying URL/prompt
    }
    try {
      await navigator.clipboard.writeText(activeItem.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!annotateMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => [...prev, { color: penColor, points: [pt] }]);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!annotateMode || !drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const last = next[next.length - 1];
      next[next.length - 1] = { ...last, points: [...last.points, pt] };
      return next;
    });
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current = false;
  };

  const handleSaveAnnotated = async () => {
    if (!onSaveAnnotatedImage || !imgRef.current || strokes.length === 0) return;
    setSavingAnnotated(true);
    try {
      const img = imgRef.current;
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 1024;
      const merged = document.createElement('canvas');
      merged.width = w;
      merged.height = h;
      const ctx = merged.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        for (const stroke of strokes) {
          if (stroke.points.length < 2) continue;
          ctx.strokeStyle = stroke.color;
          ctx.lineWidth = Math.max(4, Math.round(w / 140));
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(stroke.points[0].x * w, stroke.points[0].y * h);
          for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(stroke.points[i].x * w, stroke.points[i].y * h);
          }
          ctx.stroke();
        }
        const dataUrl = merged.toDataURL('image/png');
        const baseName = activeItem.name.replace(/\.[^.]+$/, '') || 'reference';
        await onSaveAnnotatedImage(dataUrl, `${baseName}-annotated.png`);
        setAnnotateMode(false);
        setStrokes([]);
        setAttachedNotice(true);
        setTimeout(() => setAttachedNotice(false), 1800);
      }
    } finally {
      setSavingAnnotated(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(300, Math.max(50, z + (e.deltaY < 0 ? 15 : -15))));
  };

  const backdropClass =
    backdrop === 'dark'
      ? 'bg-[#050811]'
      : backdrop === 'grid'
      ? 'bg-slate-200 dark:bg-[#0D1426] bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px]'
      : 'bg-slate-50 dark:bg-[#0B1221]';

  const sizeLabel = activeItem.sizeBytes
    ? `${Math.max(1, Math.round(activeItem.sizeBytes / 1024))} KB`
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Image preview: ${activeItem.name}`}
    >
      <div
        className="w-full max-w-4xl h-[90vh] max-h-[820px] rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0A1020] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar (Screenshot 3 Layout + Upgraded Metadata) */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#0A1020]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-[140px] sm:max-w-[260px]">
                {activeItem.name}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{activeItem.subtitle || 'Image'}</span>
                {naturalSize && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {naturalSize.w}×{naturalSize.h}
                    </span>
                  </>
                )}
                {sizeLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{sizeLabel}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {images.length > 1 && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums mr-1.5">
                {index + 1} of {images.length}
              </span>
            )}

            {onSaveAnnotatedImage && (
              <button
                type="button"
                onClick={() => setAnnotateMode((v) => !v)}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                  annotateMode
                    ? 'bg-orange-500 text-white border-orange-500'
                    : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
                title="Draw / annotate area for AI to edit"
                aria-label="Annotate image"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {onAttachToChat && (
              <button
                type="button"
                onClick={async () => {
                  await onAttachToChat(activeItem);
                  setAttachedNotice(true);
                  setTimeout(() => setAttachedNotice(false), 1800);
                }}
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                title="Attach to chat prompt"
                aria-label="Attach to chat prompt"
              >
                {attachedNotice ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              title="Download image"
              aria-label="Download image"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCopyImage}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              title={copied ? 'Copied!' : 'Copy image'}
              aria-label="Copy image"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              title="Close preview (Esc)"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Annotation Toolbar when Pencil mode is active */}
        {annotateMode && (
          <div className="px-4 py-2 border-b border-orange-500/20 bg-orange-500/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs text-orange-800 dark:text-orange-200 font-medium">
              <span>Circle or mark UI changes on the image:</span>
              <div className="flex items-center gap-1.5">
                {PEN_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setPenColor(color)}
                    className={`w-5 h-5 rounded-full border-2 transition-transform ${
                      penColor === color ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Select color ${color}`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes([])}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={strokes.length === 0 || savingAnnotated}
                onClick={handleSaveAnnotated}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                {savingAnnotated ? 'Attaching...' : 'Attach Annotated'}
              </button>
            </div>
          </div>
        )}

        {/* Main Image Stage */}
        <div
          className={`relative flex-1 overflow-hidden flex items-center justify-center select-none ${backdropClass}`}
          onWheel={handleWheel}
          onMouseDown={(e) => {
            if (annotateMode || zoom <= 100) return;
            setIsPanning(true);
            panStartRef.current = {
              x: e.clientX,
              y: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }}
          onMouseMove={(e) => {
            if (!isPanning || !panStartRef.current) return;
            setPan({
              x: panStartRef.current.origX + (e.clientX - panStartRef.current.x),
              y: panStartRef.current.origY + (e.clientY - panStartRef.current.y),
            });
          }}
          onMouseUp={() => setIsPanning(false)}
          onMouseLeave={() => setIsPanning(false)}
        >
          {/* Left / Right Navigation Arrows (Screenshot 3) */}
          {images.length > 1 && (
            <button
              type="button"
              onClick={goPrev}
              className="absolute left-3 z-20 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105"
              title="Previous image"
              aria-label="Previous image"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div
            className="relative inline-flex items-center justify-center transition-transform duration-150"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100}) rotate(${rotation}deg)`,
              cursor: annotateMode ? 'crosshair' : zoom > 100 ? (isPanning ? 'grabbing' : 'grab') : 'default',
            }}
          >
            <img
              ref={imgRef}
              src={activeItem.url}
              alt={activeItem.name}
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth && el.naturalHeight) {
                  setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                }
              }}
              className="max-h-[64vh] max-w-[82vw] sm:max-w-[720px] rounded-xl object-contain shadow-lg border border-slate-200/70 dark:border-white/10"
            />

            {annotateMode && (
              <canvas
                ref={canvasRef}
                width={naturalSize?.w || 1000}
                height={naturalSize?.h || 1000}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                className="absolute inset-0 w-full h-full rounded-xl touch-none"
              />
            )}
          </div>

          {images.length > 1 && (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-3 z-20 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105"
              title="Next image"
              aria-label="Next image"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {activeItem.prompt && (
            <div className="absolute top-3 left-3 right-3 pointer-events-none flex justify-center">
              <div className="max-w-xl px-3 py-1.5 rounded-xl bg-slate-950/75 text-white text-[11px] backdrop-blur-md truncate">
                {activeItem.prompt}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Floating Control Pill + Thumbnail Filmstrip */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0A1020] flex flex-col items-center gap-2.5 shrink-0">
          {images.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5">
              {images.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIndex(idx)}
                  className={`w-11 h-11 rounded-lg overflow-hidden border-2 transition-all shrink-0 ${
                    idx === index
                      ? 'border-[#0B57D0] ring-2 ring-[#2589FF]/30 scale-105'
                      : 'border-slate-200 dark:border-white/10 opacity-65 hover:opacity-100'
                  }`}
                  title={item.name}
                >
                  <img
                    src={item.url}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            {/* Screenshot 3 Bottom Zoom Pill + Extra Controls */}
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#11192E] shadow-sm">
              {onSaveAnnotatedImage && (
                <>
                  <button
                    type="button"
                    onClick={() => setAnnotateMode((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      annotateMode
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                    }`}
                    title="Annotate / draw reference"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-px h-4 bg-slate-200 dark:bg-white/15 mx-0.5" />
                </>
              )}

              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(50, z - 25))}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoom(100);
                  setRotation(0);
                  setPan({ x: 0, y: 0 });
                }}
                className="px-2 py-0.5 rounded-md text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums hover:bg-slate-200/60 dark:hover:bg-white/10 min-w-[48px] text-center"
                title="Click to reset zoom & position"
              >
                {zoom}%
              </button>

              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(300, z + 25))}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              <div className="w-px h-4 bg-slate-200 dark:bg-white/15 mx-0.5" />

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Rotate 90°"
                aria-label="Rotate 90 degrees"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setBackdrop((b) => (b === 'light' ? 'dark' : b === 'dark' ? 'grid' : 'light'))
                }
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title={`Switch preview canvas (${backdrop})`}
                aria-label="Switch preview backdrop"
              >
                {backdrop === 'dark' ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : backdrop === 'grid' ? (
                  <Layers className="w-3.5 h-3.5" />
                ) : (
                  <Sun className="w-3.5 h-3.5" />
                )}
              </button>

              {(zoom !== 100 || rotation !== 0 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(100);
                    setRotation(0);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                  title="Reset view"
                  aria-label="Reset view"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {onAskAIAboutImage && (
              <button
                type="button"
                onClick={async () => {
                  await onAskAIAboutImage(activeItem);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Use in App / Ask AI</span>
              </button>
            )}

            {activeItem.isPendingAttachment && onRemovePending && (
              <button
                type="button"
                onClick={() => {
                  onRemovePending(activeItem.id);
                  if (images.length <= 1) onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
