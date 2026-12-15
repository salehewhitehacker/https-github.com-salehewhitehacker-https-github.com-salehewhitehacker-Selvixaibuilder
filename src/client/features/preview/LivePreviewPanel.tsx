import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import type {
  GeneratedFile,
  PreviewBundleResult,
  SelectedPreviewElement,
} from '../../../shared/types/models.ts';
import { bundleProjectForPreview } from '../../services/apiClient.ts';
import { getClientDomainConfig } from '../../services/domainRuntime.ts';
import {
  isPlaceholderStarterFiles,
  SELVIX_FAVICON_HEAD_TAG,
} from '../../../shared/watermark/selvixBadge.ts';
import { BrandLogo } from '../../components/BrandLogo.tsx';
import { SelvixWatermarkBadge } from '../../components/SelvixWatermarkBadge.tsx';

interface LivePreviewPanelProps {
  projectName?: string;
  studioUrl?: string;
  files: Record<string, GeneratedFile>;
  autoRefresh: boolean;
  isFullscreen?: boolean;
  isGenerating?: boolean;
  showWatermark?: boolean;
  clickToEditActive?: boolean;
  onToggleClickToEdit?: () => void;
  onSelectElement?: (el: SelectedPreviewElement) => void;
  onToggleFullscreen?: () => void;
  onRequestUpgrade?: () => void;
  onRequestAIFix: (errorSummary: string) => void;
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  projectName = 'Selvix App',
  studioUrl,
  files,
  autoRefresh,
  isFullscreen = false,
  isGenerating = false,
  showWatermark = true,
  clickToEditActive = false,
  onToggleClickToEdit,
  onSelectElement,
  onToggleFullscreen,
  onRequestUpgrade,
  onRequestAIFix,
}) => {
  const [bundling, setBundling] = useState(false);
  const [bundleResult, setBundleResult] = useState<PreviewBundleResult | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [iframeRendered, setIframeRendered] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const hasPreviewableSource = useMemo(() => {
    if (isPlaceholderStarterFiles(files)) return false;
    return Boolean(
      files['src/App.tsx'] ||
        files['src/App.jsx'] ||
        files['App.tsx'] ||
        files['index.html']
    );
  }, [files]);

  const fileList = useMemo(
    () =>
      Object.values(files).map((f) => ({
        path: f.path,
        content: f.content,
      })),
    [files]
  );

  const runBundle = useCallback(async () => {
    if (!hasPreviewableSource) {
      setBundling(false);
      setBundleResult(null);
      setRuntimeError(null);
      setIframeRendered(false);
      return;
    }
    setBundling(true);
    setRuntimeError(null);
    setIframeRendered(false);
    try {
      const res = await bundleProjectForPreview(fileList);
      setBundleResult(res);
    } catch (err: unknown) {
      setBundleResult({
        success: false,
        errors: [
          {
            text: err instanceof Error ? err.message : 'Failed to bundle preview.',
          },
        ],
      });
    } finally {
      setBundling(false);
    }
  }, [fileList, hasPreviewableSource]);

  useEffect(() => {
    if (!hasPreviewableSource) {
      setBundling(false);
      setBundleResult(null);
      setRuntimeError(null);
      setIframeRendered(false);
      return;
    }
    if (!autoRefresh && refreshTick === 0) {
      runBundle();
      return;
    }
    if (!autoRefresh && refreshTick > 0) {
      runBundle();
      return;
    }
    const timer = setTimeout(() => {
      runBundle();
    }, 350);
    return () => clearTimeout(timer);
  }, [autoRefresh, hasPreviewableSource, refreshTick, runBundle]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as {
        type?: string;
        message?: string;
        element?: SelectedPreviewElement;
      } | null;
      if (!data) return;
      if (data.type === 'SELVIX_PREVIEW_ERROR' && typeof data.message === 'string') {
        setRuntimeError(data.message);
        setIframeRendered(false);
      } else if (data.type === 'SELVIX_PREVIEW_RENDERED') {
        setIframeRendered(true);
      } else if (data.type === 'SELVIX_ELEMENT_SELECTED' && data.element && onSelectElement) {
        onSelectElement(data.element);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectElement]);

  useEffect(() => {
    if (isGenerating || bundling) {
      setIframeRendered(false);
    }
  }, [isGenerating, bundling]);

  // Sync Click-to-Edit toggle into sandboxed iframe without full reload
  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'SELVIX_CLICK_TO_EDIT_MODE', active: clickToEditActive },
        '*'
      );
    } catch {
      // ignore iframe not ready
    }
  }, [clickToEditActive, bundleResult]);

  useEffect(() => {
    if (!isFullscreen || !onToggleFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, onToggleFullscreen]);

  const srcDoc = useMemo(() => {
    if (!bundleResult?.success || !bundleResult.code) return '';
    const origin = window.location.origin;
    const safeCss = (bundleResult.css ?? '').replace(/<\/style>/gi, '<\\/style>');
    const resolvedCode = bundleResult.code.replace(
      /(["'`])(\/api\/media\/generated\/[^"'`]+)\1/g,
      (_m, q: string, p: string) => `${q}${origin}${p}${q}`
    );
    const safeCode = resolvedCode.replace(/<\/script>/gi, '<\\/script>');

    const faviconTag =
      showWatermark && !isGenerating ? `\n    ${SELVIX_FAVICON_HEAD_TAG}` : '';

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>${faviconTag}
    <script src="https://cdn.tailwindcss.com"></script>
    <style>${safeCss}
      [data-selvix-hover="1"] {
        outline: 2px dashed #FF9500 !important;
        outline-offset: 2px !important;
        cursor: crosshair !important;
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      window.addEventListener('error', function(e) {
        try {
          window.parent.postMessage({ type: 'SELVIX_PREVIEW_ERROR', message: e.message || 'Runtime error' }, '*');
        } catch {}
      });
      window.addEventListener('unhandledrejection', function(e) {
        try {
          var msg = (e.reason && e.reason.message) ? e.reason.message : String(e.reason || 'Unhandled promise rejection');
          window.parent.postMessage({ type: 'SELVIX_PREVIEW_ERROR', message: msg }, '*');
        } catch {}
      });

      (function() {
        var editMode = ${clickToEditActive ? 'true' : 'false'};
        var lastHovered = null;

        function clearHover() {
          if (lastHovered) {
            try { lastHovered.removeAttribute('data-selvix-hover'); } catch {}
            lastHovered = null;
          }
        }

        function buildSelector(el) {
          if (!el || !el.tagName) return 'div';
          var tag = el.tagName.toLowerCase();
          if (el.id) return tag + '#' + el.id;
          var cls = (typeof el.className === 'string' ? el.className : '')
            .trim()
            .split(/\\s+/)
            .filter(Boolean)
            .slice(0, 3)
            .join('.');
          return cls ? (tag + '.' + cls) : tag;
        }

        window.addEventListener('message', function(ev) {
          if (ev.data && ev.data.type === 'SELVIX_CLICK_TO_EDIT_MODE') {
            editMode = !!ev.data.active;
            if (!editMode) clearHover();
          }
        });

        document.addEventListener('mouseover', function(e) {
          if (!editMode) return;
          var target = e.target;
          if (!target || target === document.body || target === document.documentElement) return;
          if (lastHovered && lastHovered !== target) clearHover();
          lastHovered = target;
          target.setAttribute('data-selvix-hover', '1');
        }, true);

        document.addEventListener('mouseout', function(e) {
          if (!editMode) return;
          if (e.target && e.target.removeAttribute) {
            e.target.removeAttribute('data-selvix-hover');
          }
        }, true);

        document.addEventListener('click', function(e) {
          if (!editMode) return;
          var target = e.target;
          if (!target || target === document.body || target === document.documentElement) return;
          e.preventDefault();
          e.stopPropagation();
          var txt = (target.innerText || target.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
          window.parent.postMessage({
            type: 'SELVIX_ELEMENT_SELECTED',
            element: {
              tagName: target.tagName.toLowerCase(),
              textSnippet: txt || target.tagName.toLowerCase(),
              selector: buildSelector(target),
              className: typeof target.className === 'string' ? target.className.slice(0, 140) : ''
            }
          }, '*');
        }, true);
      })();
    </script>
    <script src="${origin}/api/preview/vendor.js"></script>
    <script>${safeCode}</script>
    <script>
      (function () {
        var notified = false;
        function notifyRendered() {
          if (notified) return;
          notified = true;
          try {
            window.parent.postMessage({ type: 'SELVIX_PREVIEW_RENDERED' }, '*');
          } catch {}
        }
        function hasRenderedContent() {
          var root = document.getElementById('root');
          if (root && root.childNodes && root.childNodes.length > 0) {
            return true;
          }
          if (document.body) {
            for (var i = 0; i < document.body.children.length; i++) {
              var ch = document.body.children[i];
              if (ch && ch.id !== 'root' && ch.tagName !== 'SCRIPT') {
                return true;
              }
            }
          }
          return false;
        }
        function checkAndNotify() {
          if (hasRenderedContent()) {
            setTimeout(function () {
              requestAnimationFrame(notifyRendered);
            }, 120);
            return true;
          }
          return false;
        }
        if (!checkAndNotify()) {
          try {
            var rootEl = document.getElementById('root') || document.body || document.documentElement;
            var obs = new MutationObserver(function () {
              if (checkAndNotify()) obs.disconnect();
            });
            if (rootEl) obs.observe(rootEl, { childList: true, subtree: true });
          } catch {}
          window.addEventListener('load', function () {
            setTimeout(checkAndNotify, 150);
          });
        }
      })();
    </script>
  </body>
</html>`;
  }, [bundleResult, clickToEditActive, isGenerating, projectName, showWatermark]);

  const buildErrors = bundleResult && !bundleResult.success ? bundleResult.errors ?? [] : [];
  const combinedErrorText =
    buildErrors.length > 0
      ? buildErrors
          .map((e) => `${e.file ? `${e.file}${e.line ? `:${e.line}` : ''}: ` : ''}${e.text}`)
          .join('\n')
      : runtimeError;

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#05070D]'
          : 'flex flex-col h-full w-full bg-white dark:bg-[#070B14]'
      }
    >
      {/* Preview Toolbar */}
      <div className="h-10 px-3 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B101D] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
            {isFullscreen ? projectName : 'Preview'}
          </span>

          {bundling && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#2589FF] shrink-0">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span className="hidden md:inline">Compiling</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasPreviewableSource && onToggleClickToEdit && (
            <button
              type="button"
              onClick={onToggleClickToEdit}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors ${
                clickToEditActive
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Click any element in the preview to target edits"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {clickToEditActive ? 'Select Element...' : 'Click-to-Edit'}
              </span>
            </button>
          )}

          {hasPreviewableSource && (
            <button
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              title="Refresh preview"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${bundling ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {hasPreviewableSource && onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors ${
                isFullscreen
                  ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                  : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen preview'}
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen preview'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Exit Full</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Full</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Click-to-Edit Hint Strip */}
      {hasPreviewableSource && clickToEditActive && (
        <div className="px-3 py-1.5 bg-orange-500/10 border-b border-orange-500/25 text-[11px] font-medium text-orange-700 dark:text-orange-300 flex items-center justify-between gap-2 shrink-0">
          <span>Click any button, heading, card, or section inside the preview to edit just that part.</span>
          {onToggleClickToEdit && (
            <button
              type="button"
              onClick={onToggleClickToEdit}
              className="text-[11px] font-bold underline"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Error Banner if build or runtime error occurred */}
      {hasPreviewableSource && combinedErrorText && (
        <div className="m-3 rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 p-4 space-y-2.5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-red-800 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{buildErrors.length > 0 ? 'Build Error Detected' : 'Runtime Error Detected'}</span>
            </div>
            <button
              onClick={() => onRequestAIFix(combinedErrorText)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              Free Auto-Fix (0 credits)
            </button>
          </div>
          <pre className="text-xs font-mono text-red-900 dark:text-red-200 whitespace-pre-wrap overflow-x-auto max-h-40">
            {combinedErrorText}
          </pre>
        </div>
      )}

      {/* Auto-Responsive Sandboxed Preview */}
      <div className="relative flex-1 overflow-auto bg-[#FAF9F6] dark:bg-[#05070D]">
        <div className="w-full h-full overflow-hidden">
          {!hasPreviewableSource ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center select-none bg-[#FAF9F6] dark:bg-[#05070D]">
              <div className="max-w-sm space-y-4">
                <div className="relative mx-auto w-14 h-14 flex items-center justify-center">
                  {isGenerating && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl bg-[#0B57D0]/15 dark:bg-[#2589FF]/20 animate-ping"
                    />
                  )}
                  <div className="relative w-14 h-14 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0B1120] shadow-sm flex items-center justify-center">
                    <BrandLogo size={32} />
                  </div>
                </div>

                {isGenerating ? (
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Building your application...</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Designing layout and wiring components. Live preview appears automatically once ready.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold tracking-wide uppercase text-slate-400 dark:text-slate-500">
                      Preview Canvas
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Describe what you want to build in the chat to see your live application here.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : bundleResult?.success && srcDoc ? (
            <iframe
              ref={iframeRef}
              key={`${refreshTick}-${bundleResult.code?.length ?? 0}`}
              title="Selvix Live Application Preview"
              sandbox="allow-scripts"
              srcDoc={srcDoc}
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 p-6 text-center bg-[#FAF9F6] dark:bg-[#05070D]">
              {bundling ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B57D0]" />
                  <span>Compiling preview...</span>
                </span>
              ) : (
                <span>Preparing preview...</span>
              )}
            </div>
          )}
        </div>

        {/* Tamper-Proof Viral Watermark Badge shown only once website build, compile, and render finish cleanly */}
        {hasPreviewableSource &&
          showWatermark &&
          !isGenerating &&
          !bundling &&
          !combinedErrorText &&
          bundleResult?.success &&
          iframeRendered && (
            <SelvixWatermarkBadge
              key={`${refreshTick}-${bundleResult?.code?.length ?? 0}`}
              studioUrl={studioUrl || getClientDomainConfig().studioUrl}
              onRequestUpgrade={onRequestUpgrade}
            />
          )}
      </div>
    </div>
  );
};

