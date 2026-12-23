import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { LanguageProvider } from './client/i18n/LanguageContext.tsx';
import { SeasonalThemeProvider } from './client/hooks/useSeasonalTheme.tsx';
import './index.css';

const RELOAD_GUARD_KEY = 'selvix_chunk_recovery_at';

function isRecoverableChunkOrHookError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('resolvedispatcher') ||
    msg.includes('invalid hook call') ||
    msg.includes('dynamically imported module') ||
    msg.includes('module script') ||
    msg.includes('chunkloaderror')
  );
}

function trySingleAutoReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (!Number.isFinite(last) || now - last > 10_000) {
      window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // ignore storage failures
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    trySingleAutoReload();
  });
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (isRecoverableChunkOrHookError(error)) {
      trySingleAutoReload();
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[#FAF9F6] dark:bg-[#05070D] p-6 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-lg font-bold">Application update ready</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              A newer version of Selvix AI Builder was loaded on the server. Reload once to sync your browser tab.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Reload Selvix AI Builder
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    try {
      registerSW({
        immediate: true,
        onRegisterError() {
          // Ignore service worker registration blocks in restricted iframe contexts
        },
      });
    } catch {
      // Ignore registration errors in unsupported environments
    }
  } else {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const reg of registrations) {
          void reg.unregister();
        }
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <LanguageProvider>
      <SeasonalThemeProvider>
        <App />
      </SeasonalThemeProvider>
    </LanguageProvider>
  </RootErrorBoundary>
);
