import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { SELVIX_FAVICON_DATA_URI } from '../../shared/watermark/selvixBadge.ts';
import { getClientDomainConfig } from '../services/domainRuntime.ts';

interface SelvixWatermarkBadgeProps {
  onRequestUpgrade?: () => void;
  previewOnly?: boolean;
  studioUrl?: string;
}

/**
 * Compact Selvix AI Favicon-style watermark badge: "[Selvix Favicon] Built with Selvix AI | ×".
 * Only shown after a user builds/creates a website or web app (never upfront on blank state).
 * Clicking "×" dismisses the badge temporarily for that single current view in memory only —
 * it reappears on refresh, publish, or share until Pro ($25/mo)+ or Admin disables it.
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
            <span>Selvix AI Watermark &amp; Favicon</span>
          </div>
          <p className="text-slate-300">
            Hii badge &amp; favicon ya Selvix AI huonekana baada ya kutengeneza website/app, na haifutiki hadi ulipie{' '}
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
        className="inline-flex items-center gap-1.5 pl-1.5 pr-2 h-7 rounded-[10px] text-white transition-transform hover:scale-[1.02]"
        style={{
          background: 'linear-gradient(180deg, #08152C 0%, #030814 100%)',
          border: '1px solid rgba(14, 165, 233, 0.78)',
          boxShadow:
            '0 0 12px rgba(14, 165, 233, 0.34), 0 4px 14px rgba(0, 0, 0, 0.58)',
        }}
        title="Built with Selvix AI — Pro ($25/mo)+ removes watermark & favicon permanently"
      >
        <a
          href={resolvedStudioUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[11px] leading-none tracking-tight no-underline whitespace-nowrap"
        >
          <img
            src={SELVIX_FAVICON_DATA_URI}
            alt="Selvix AI Favicon"
            width={18}
            height={18}
            className="w-[18px] h-[18px] rounded-[5px] shrink-0"
          />
          <span className="font-medium text-slate-300">Built with</span>
          <span className="font-bold inline-flex items-baseline gap-0.5">
            <span className="text-white">Selvix</span>
            <span className="text-[#38BDF8]">AI</span>
          </span>
        </a>

        <span className="w-px h-3 bg-white/20 shrink-0" />

        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Close watermark for this view"
          title="Close for this view (still included when published until Pro $25/mo)"
          className="inline-flex items-center justify-center w-4 h-4 rounded-md text-slate-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <X className="w-2.5 h-2.5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
};
