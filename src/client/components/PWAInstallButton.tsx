import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'sidebar';
  collapsed?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'navbar',
  collapsed = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'sidebar') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          title={collapsed ? 'Install Selvix AI App' : undefined}
          className={`w-full flex items-center ${
            collapsed ? 'justify-center px-0' : 'justify-between gap-2.5 px-2.5'
          } py-2 rounded-xl border border-[#0B57D0]/30 bg-[#0B57D0]/[0.08] hover:bg-[#0B57D0]/[0.14] text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA] transition-colors cursor-pointer`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Download className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Install Selvix App</span>}
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void install()}
        className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-slate-300/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Install Selvix AI Builder app"
      >
        <Download className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'sidebar' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            title={collapsed ? 'Add to Home Screen' : undefined}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-0' : 'justify-between gap-2.5 px-2.5'
            } py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] hover:border-[#0B57D0]/50 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Smartphone className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
              {!collapsed && <span className="truncate">Install on iOS</span>}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-slate-300/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Install Selvix AI Builder on iPhone or iPad"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
            <span className="hidden xs:inline">Install App</span>
          </button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BrandLogo size={28} />
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Install Selvix AI Builder
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Add to your iPhone or iPad Home Screen
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-3">
                  <span className="w-5 h-5 rounded-full bg-[#0B57D0] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                      <Share className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" /> Share
                    </span>{' '}
                    button in your Safari browser bar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-3">
                  <span className="w-5 h-5 rounded-full bg-[#0B57D0] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and tap{' '}
                    <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:bg-[#0B57D0] dark:hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('selvix_pwa_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem('selvix_pwa_banner_dismissed', '1');
    } catch {}
  };

  return (
    <>
      <div className="relative z-[55] w-full bg-[#0B57D0] text-white border-b border-blue-400/30 shadow-sm">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs">
              <BrandLogo size={22} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-tight truncate">
                Selvix AI Builder App
              </div>
              <div className="text-[11px] text-blue-100 leading-tight truncate">
                Install for the dedicated app experience
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else {
                  setShowIOSGuide(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#0B57D0] hover:bg-blue-50 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="p-1 rounded-full text-blue-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={28} />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Install Selvix AI Builder
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Add to your iPhone or iPad Home Screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0B57D0] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Tap the{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                    <Share className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" /> Share
                  </span>{' '}
                  button in your Safari browser bar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0B57D0] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#0B57D0] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[65] flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#0B1222]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Cached workspace is active.</span>
    </div>
  );
};
