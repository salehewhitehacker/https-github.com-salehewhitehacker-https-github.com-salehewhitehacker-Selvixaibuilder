import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { getClientDomainConfig } from '../services/domainRuntime.ts';

interface SelvixWatermarkBadgeProps {
  onRequestUpgrade?: () => void;
  previewOnly?: boolean;
  studioUrl?: string;
}

/**
 * Compact "Edit with [S] Selvix AI | ×" glowing neon-blue pill badge.
 * Clicking "×" in the live preview only dismisses the badge temporarily for that
 * single current view in memory (it never modifies project state, exports, or
 * published deployments — and reappears on refresh, publish, or for any visitor).
 */
export const SelvixWatermarkBadge: React.FC<SelvixWatermarkBadgeProps> = ({
  onRequestUpgrade,
  previewOnly = false,
  studioUrl,
}) => {
  const resolvedStudioUrl = studioUrl || getClientDomainConfig().studioUrl;
  const [dismissedForView, setDismissedForView] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);

  if (dismissedForView && !previewOnly) {
    return null;
  }

  const handleCloseClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (previewOnly) {
      setTipOpen((prev) => !prev);
      return;
    }
    setDismissedForView(true);
  };

  return (
    <div
      className={
        previewOnly
          ? 'relative inline-flex flex-col items-end gap-1.5 select-none'
          : 'absolute bottom-2.5 right-2.5 z-20 inline-flex flex-col items-end gap-1.5 select-none'
      }
    >
      {tipOpen && (
        <div
          className="max-w-[240px] rounded-xl bg-[#040B1A] border border-sky-500/65 p-2.5 text-left text-[11px] leading-snug text-slate-200"
          style={{
            boxShadow: '0 0 14px rgba(14, 165, 233, 0.3), 0 10px 24px rgba(0, 0, 0, 0.72)',
          }}
        >
          <div className="font-bold text-white mb-0.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-sky-400 shrink-0" />
            <span>Watermark Protected</span>
          </div>
          <p className="text-slate-300">
            Hii badge haifutiki hadi ulipie kifurushi cha{' '}
            <span className="font-bold text-white">Pro ($25/mo)</span> au kikubwa zaidi.
          </p>
          {onRequestUpgrade && (
            <button
              type="button"
              onClick={() => {
                setTipOpen(false);
                onRequestUpgrade();
              }}
              className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#155EEF] hover:bg-blue-600 text-white text-[10.5px] font-bold transition-colors"
            >
              Upgrade to Pro ($25/mo) &rarr;
            </button>
          )}
        </div>
      )}

      <div
        className="inline-flex items-center gap-[5px] px-2 h-6 rounded-full text-white transition-transform hover:scale-[1.02]"
        style={{
          background: 'linear-gradient(180deg, #08152C 0%, #030814 100%)',
          border: '1px solid rgba(14, 165, 233, 0.78)',
          boxShadow:
            '0 0 10px rgba(14, 165, 233, 0.38), 0 4px 12px rgba(0, 0, 0, 0.58)',
        }}
        title="Edit with Selvix AI — Pro ($25/mo)+ removes watermark permanently"
      >
        <a
          href={resolvedStudioUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[10.5px] leading-none tracking-tight no-underline whitespace-nowrap"
        >
          <span className="font-medium text-slate-200">Edit with</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <defs>
              <linearGradient id="svxBadgeTop" x1="12" y1="6" x2="52" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="55%" stopColor="#0EA5E9" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
              <linearGradient id="svxBadgeBot" x1="12" y1="30" x2="52" y2="58" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFA726" />
                <stop offset="55%" stopColor="#FF7A00" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
            </defs>
            <path
              d="M47 11H27C18.5 11 13 15.8 13 22.6C13 28.8 17.8 32.5 26.8 34.4L34.5 36C38.5 36.8 40.5 38.2 40.5 40.2C40.5 42.5 37.8 44 33 44H18L12 52.5C15.8 54.4 20.6 55.2 26.2 55.2H36.5C45.8 55.2 51.5 50 51.5 42.8C51.5 36.2 46.6 32.4 37.2 30.5L29.5 28.9C25.5 28.1 23.6 26.7 23.6 24.7C23.6 22.4 26.2 21 31 21H42.5L47 11Z"
              fill="url(#svxBadgeTop)"
            />
            <path
              d="M35.5 30.2C45.8 32.1 51.5 36.1 51.5 42.8C51.5 50 45.8 55.2 36.5 55.2H24.5C18.8 55.2 14.4 53.6 11.5 51L17.5 42.8C20.2 44.5 23.5 45.3 27.5 45.3H34.5C38.8 45.3 41.2 43.8 41.2 41.3C41.2 38.9 38.9 37.4 34 36.4L27 35C22.5 34.1 19 32.4 16.8 29.8L35.5 30.2Z"
              fill="url(#svxBadgeBot)"
            />
          </svg>
          <span className="font-bold inline-flex items-baseline gap-0.5">
            <span className="text-white">Selvix</span>
            <span className="text-[#38BDF8]">AI</span>
          </span>
        </a>

        <span className="w-px h-2.5 bg-white/20 shrink-0" />

        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Close watermark for this view"
          title="Close for this view (still included when published until Pro $25/mo)"
          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-slate-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <X className="w-2.5 h-2.5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
};
