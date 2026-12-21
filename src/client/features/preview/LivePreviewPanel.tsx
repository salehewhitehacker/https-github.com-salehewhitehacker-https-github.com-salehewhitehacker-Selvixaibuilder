import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  FlaskConical,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  detectProjectStack,
  getStackCatalogEntry,
} from '../../../shared/runtime/stackCatalog.ts';
import type {
  GeneratedFile,
  PreviewBundleResult,
  ProjectStackId,
  SandboxExecutionResult,
  SelectedPreviewElement,
} from '../../../shared/types/models.ts';
import {
  bundleProjectForPreview,
  executeProjectSandboxApi,
} from '../../services/apiClient.ts';
import { getClientWatermarkTargetUrl } from '../../services/domainRuntime.ts';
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
  targetStack?: ProjectStackId;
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

function buildBridgeScripts(clickToEditActive: boolean): string {
  return `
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
    </script>`;
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  projectName = 'Selvix App',
  studioUrl,
  files,
  targetStack,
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

  const [consoleOpen, setConsoleOpen] = useState(false);
  const [sandboxRunning, setSandboxRunning] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<SandboxExecutionResult | null>(null);
  const [sandboxRequestError, setSandboxRequestError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  const fileList = useMemo(
    () =>
      Object.values(files).map((f) => ({
        path: f.path,
        content: f.content,
      })),
    [files]
  );

  const hasAnyFiles = useMemo(
    () => !isPlaceholderStarterFiles(files) && fileList.length > 0,
    [files, fileList.length]
  );

  const hasBrowserEntry = useMemo(() => {
    if (isPlaceholderStarterFiles(files)) return false;
    return Boolean(
      files['src/App.tsx'] ||
        files['src/App.jsx'] ||
        files['App.tsx'] ||
        files['index.html']
    );
  }, [files]);

  const detectedStack = useMemo(
    () => (hasAnyFiles ? detectProjectStack(fileList, targetStack) : 'react-vite'),
    [fileList, hasAnyFiles, targetStack]
  );
  const stackInfo = useMemo(() => getStackCatalogEntry(detectedStack), [detectedStack]);

  const runBundle = useCallback(async () => {
    if (!hasBrowserEntry) {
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
  }, [fileList, hasBrowserEntry]);

  const runSandboxAction = useCallback(
    async (action: 'validate' | 'run' | 'test') => {
      if (!hasAnyFiles || sandboxRunning) return;
      setSandboxRunning(true);
      setSandboxRequestError(null);
      if (!hasBrowserEntry) {
        setConsoleOpen(true);
      } else if (action !== 'validate') {
        setConsoleOpen(true);
      }
      try {
        const res = await executeProjectSandboxApi({
          files: fileList,
          action,
          targetStack: detectedStack,
        });
        setSandboxResult(res);
      } catch (err) {
        setSandboxRequestError(
          err instanceof Error ? err.message : 'Sandbox execution failed.'
        );
      } finally {
        setSandboxRunning(false);
      }
    },
    [detectedStack, fileList, hasAnyFiles, hasBrowserEntry, sandboxRunning]
  );

  useEffect(() => {
    if (!hasBrowserEntry) {
      setBundling(false);
      setBundleResult(null);
      setRuntimeError(null);
      setIframeRendered(false);
      return;
    }
    if (!autoRefresh) {
      runBundle();
      return;
    }
    const timer = setTimeout(() => {
      runBundle();
    }, 350);
    return () => clearTimeout(timer);
  }, [autoRefresh, hasBrowserEntry, refreshTick, runBundle]);

  // Automatically validate non-browser codebases when files arrive or change
  useEffect(() => {
    if (!hasAnyFiles || hasBrowserEntry || isGenerating) return;
    const timer = setTimeout(() => {
      executeProjectSandboxApi({
        files: fileList,
        action: 'validate',
        targetStack: detectedStack,
      })
        .then((res) => {
          setSandboxResult(res);
          setSandboxRequestError(null);
        })
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [detectedStack, fileList, hasAnyFiles, hasBrowserEntry, isGenerating]);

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
    if (!bundleResult?.success) return '';
    const origin = window.location.origin;
    const faviconTag =
      showWatermark && !isGenerating ? `\n    ${SELVIX_FAVICON_HEAD_TAG}` : '';
    const hoverStyle = `
      <style>
        [data-selvix-hover="1"] {
          outline: 2px dashed #FF9500 !important;
          outline-offset: 2px !important;
          cursor: crosshair !important;
        }
      </style>`;
    const bridgeScripts = buildBridgeScripts(clickToEditActive);
    const renderedNotifyScript = `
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
          if (root && root.childNodes && root.childNodes.length > 0) return true;
          if (document.body) {
            for (var i = 0; i < document.body.children.length; i++) {
              var ch = document.body.children[i];
              if (ch && ch.id !== 'root' && ch.tagName !== 'SCRIPT') return true;
            }
          }
          return false;
        }
        function checkAndNotify() {
          if (hasRenderedContent()) {
            setTimeout(function () { requestAnimationFrame(notifyRendered); }, 120);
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
    </script>`;

    if (bundleResult.previewType === 'static-web' && bundleResult.htmlDocument) {
      let doc = bundleResult.htmlDocument;
      doc = doc.replace(
        /(["'`])(\/api\/media\/generated\/[^"'`]+)\1/g,
        (_m, q: string, p: string) => `${q}${origin}${p}${q}`
      );
      if (doc.includes('</head>')) {
        doc = doc.replace('</head>', `${faviconTag}${hoverStyle}\n</head>`);
      } else {
        doc = `${faviconTag}${hoverStyle}\n${doc}`;
      }
      if (doc.includes('</body>')) {
        doc = doc.replace('</body>', `${bridgeScripts}${renderedNotifyScript}\n</body>`);
      } else {
        doc = `${doc}\n${bridgeScripts}${renderedNotifyScript}`;
      }
      return doc;
    }

    if (!bundleResult.code) return '';
    const safeCss = (bundleResult.css ?? '').replace(/<\/style>/gi, '<\\/style>');
    const resolvedCode = bundleResult.code.replace(
      /(["'`])(\/api\/media\/generated\/[^"'`]+)\1/g,
      (_m, q: string, p: string) => `${q}${origin}${p}${q}`
    );
    const safeCode = resolvedCode.replace(/<\/script>/gi, '<\\/script>');

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>${faviconTag}
    <script src="https://cdn.tailwindcss.com"></script>
    <style>${safeCss}</style>${hoverStyle}
  </head>
  <body>
    <div id="root"></div>
    ${bridgeScripts}
    <script src="${origin}/api/preview/vendor.js"></script>
    <script>${safeCode}</script>
    ${renderedNotifyScript}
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

  const sandboxFailureText = useMemo(() => {
    if (!sandboxResult || sandboxResult.success) return null;
    const diagLines = sandboxResult.diagnostics
      .filter((d) => d.severity === 'error')
      .map((d) => `${d.file || 'project'}${d.line ? `:${d.line}` : ''}: ${d.message}`);
    const combined = [...diagLines, sandboxResult.stderr].filter(Boolean).join('\n').trim();
    return combined || `Command exited with code ${sandboxResult.exitCode ?? 1}.`;
  }, [sandboxResult]);

  const showConsoleSurface = hasAnyFiles && (!hasBrowserEntry || consoleOpen);

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#05070D]'
          : 'flex flex-col h-full w-full bg-white dark:bg-[#070B14]'
      }
    >
      {/* Preview & Runtime Toolbar */}
      <div className="h-10 px-3 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B101D] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
            {isFullscreen ? projectName : hasBrowserEntry ? 'Preview' : 'Sandbox Runtime'}
          </span>

          {hasAnyFiles && (
            <span className="hidden sm:inline-block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              · {stackInfo.shortLabel}
            </span>
          )}

          {(bundling || sandboxRunning) && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#2589FF] shrink-0">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span className="hidden md:inline">
                {sandboxRunning ? 'Running' : 'Compiling'}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasAnyFiles && (
            <>
              <button
                type="button"
                disabled={sandboxRunning}
                onClick={() => runSandboxAction('validate')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 transition-colors"
                title="Validate syntax & compiler checks"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden lg:inline">Validate</span>
              </button>

              <button
                type="button"
                disabled={sandboxRunning}
                onClick={() => runSandboxAction('run')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                title="Compile & execute inside isolated sandbox"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Run</span>
              </button>

              <button
                type="button"
                disabled={sandboxRunning}
                onClick={() => runSandboxAction('test')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 transition-colors"
                title="Run automated unit tests in sandbox"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                <span className="hidden sm:inline">Test</span>
              </button>

              {hasBrowserEntry && (
                <button
                  type="button"
                  onClick={() => setConsoleOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-colors ${
                    consoleOpen
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                      : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                  title="Toggle sandbox compiler & test console"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Console</span>
                </button>
              )}
            </>
          )}

          {hasBrowserEntry && !showConsoleSurface && onToggleClickToEdit && (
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
                {clickToEditActive ? 'Select...' : 'Click-to-Edit'}
              </span>
            </button>
          )}

          {hasBrowserEntry && !showConsoleSurface && (
            <button
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              title="Refresh preview"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${bundling ? 'animate-spin' : ''}`} />
            </button>
          )}

          {hasBrowserEntry && onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold transition-colors ${
                isFullscreen
                  ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                  : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen preview'}
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen preview'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Click-to-Edit Hint Strip */}
      {hasBrowserEntry && !showConsoleSurface && clickToEditActive && (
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

      {/* Browser Bundle/Runtime Error Banner */}
      {hasBrowserEntry && !showConsoleSurface && combinedErrorText && (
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

      {/* Main Content Area: Empty State, Browser Preview Iframe, or Sandbox Execution Console */}
      <div className="relative flex-1 overflow-auto bg-[#FAF9F6] dark:bg-[#05070D]">
        {!hasAnyFiles ? (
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
                    Designing architecture, writing code, and verifying against the compiler.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wide uppercase text-slate-400 dark:text-slate-500">
                    Preview &amp; Execution Canvas
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Describe any web app, API, SQL schema, script, or mobile architecture in the chat.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : showConsoleSurface ? (
          <div className="p-4 sm:p-5 space-y-4 max-w-4xl mx-auto">
            {/* Console Summary Header */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  {sandboxRunning ? (
                    <Loader2 className="w-4 h-4 text-[#0B57D0] animate-spin shrink-0" />
                  ) : sandboxResult?.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : sandboxResult ? (
                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  ) : (
                    <Terminal className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {stackInfo.label}
                  </h3>
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {sandboxResult
                    ? `${sandboxResult.runtimeUsed} · ${sandboxResult.commandRun}`
                    : `Ready to validate, run, or test ${fileList.length} project file(s)`}
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums shrink-0">
                {sandboxResult && (
                  <>
                    <span className="text-slate-500 dark:text-slate-400">
                      {sandboxResult.durationMs}ms
                    </span>
                    <span
                      className={
                        sandboxResult.success
                          ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                          : 'font-semibold text-red-600 dark:text-red-400'
                      }
                    >
                      {sandboxResult.executionStatus === 'runtime_unavailable_on_host'
                        ? 'Static Check Only'
                        : `Exit ${sandboxResult.exitCode ?? 0}`}
                    </span>
                  </>
                )}
              </div>
            </div>

            {sandboxRequestError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {sandboxRequestError}
              </div>
            )}

            {sandboxResult?.installHint && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/25 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <span className="font-bold">Host Runtime Notice: </span>
                {sandboxResult.installHint}
              </div>
            )}

            {sandboxFailureText && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs font-semibold text-red-800 dark:text-red-300">
                  Compiler / Runtime diagnostics detected errors in this build.
                </div>
                <button
                  type="button"
                  onClick={() => onRequestAIFix(sandboxFailureText)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Free Auto-Fix (0 credits)
                </button>
              </div>
            )}

            {/* Diagnostics List */}
            {sandboxResult && sandboxResult.diagnostics.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Diagnostics ({sandboxResult.diagnostics.length})
                </div>
                <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-56 overflow-y-auto">
                  {sandboxResult.diagnostics.map((d, idx) => (
                    <div key={idx} className="px-4 py-2 text-xs font-mono flex items-start gap-2.5">
                      <span
                        className={`uppercase text-[10px] font-bold shrink-0 mt-0.5 ${
                          d.severity === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : d.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[#0B57D0] dark:text-[#60A5FA]'
                        }`}
                      >
                        {d.severity}
                      </span>
                      <div className="min-w-0 flex-1 text-slate-700 dark:text-slate-200 break-words">
                        {d.file && (
                          <span className="text-slate-500 dark:text-slate-400 mr-1.5">
                            {d.file}
                            {d.line ? `:${d.line}` : ''}
                            {d.column ? `:${d.column}` : ''}
                          </span>
                        )}
                        <span>{d.message}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{d.tool}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Terminal Output (stdout / stderr) */}
            {sandboxResult && (sandboxResult.stdout || sandboxResult.stderr) && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-[#070B14] text-slate-100 overflow-hidden">
                <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Sandbox Output</span>
                  <span>{sandboxResult.action.toUpperCase()}</span>
                </div>
                <pre className="p-4 text-xs font-mono whitespace-pre-wrap overflow-x-auto max-h-80 leading-relaxed">
                  {sandboxResult.stdout}
                  {sandboxResult.stdout && sandboxResult.stderr ? '\n' : ''}
                  {sandboxResult.stderr && (
                    <span className="text-red-400">{sandboxResult.stderr}</span>
                  )}
                </pre>
              </div>
            )}

            {/* SQL Query & Schema Results Tables */}
            {sandboxResult?.sqlTables && sandboxResult.sqlTables.length > 0 && (
              <div className="space-y-3">
                {sandboxResult.sqlTables.map((tbl, tIdx) => (
                  <div
                    key={tIdx}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] overflow-hidden"
                  >
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-700 dark:text-slate-200 truncate">
                        {tbl.statement}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {tbl.rowCount} row(s)
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14]">
                            {tbl.columns.map((col, cIdx) => (
                              <th
                                key={cIdx}
                                className="px-3.5 py-2 font-mono font-semibold text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap"
                              >
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                          {tbl.rows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={Math.max(1, tbl.columns.length)}
                                className="px-3.5 py-3 text-slate-400 text-center"
                              >
                                Empty result set
                              </td>
                            </tr>
                          ) : (
                            tbl.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="px-3.5 py-2 font-mono text-[11.5px] tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap"
                                  >
                                    {cell === null ? (
                                      <span className="text-slate-400 italic">NULL</span>
                                    ) : (
                                      String(cell)
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : bundleResult?.success && srcDoc ? (
          <iframe
            ref={iframeRef}
            key={`${refreshTick}-${bundleResult.code?.length ?? bundleResult.htmlDocument?.length ?? 0}`}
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

        {/* Tamper-Proof Viral Watermark Badge shown only once website build, compile, and render finish cleanly */}
        {hasBrowserEntry &&
          !showConsoleSurface &&
          showWatermark &&
          !isGenerating &&
          !bundling &&
          !combinedErrorText &&
          bundleResult?.success &&
          iframeRendered && (
            <SelvixWatermarkBadge
              key={`${refreshTick}-${bundleResult?.code?.length ?? 0}`}
              studioUrl={studioUrl || getClientWatermarkTargetUrl()}
              onRequestUpgrade={onRequestUpgrade}
            />
          )}
      </div>
    </div>
  );
};
