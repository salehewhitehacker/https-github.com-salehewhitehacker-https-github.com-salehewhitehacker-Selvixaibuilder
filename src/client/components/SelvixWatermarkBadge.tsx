import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  SELVIX_FAVICON_DATA_URI,
  sanitizeWatermarkTargetUrl,
} from '../../shared/watermark/selvixBadge.ts';
import { getClientWatermarkTargetUrl } from '../services/domainRuntime.ts';

interface SelvixWatermarkBadgeProps {
  onRequestUpgrade?: () => void;
  previewOnly?: boolean;
  studioUrl?: string;
}

/**
 * Compact Selvix AI black floating watermark badge like Lovable:
 * "[Selvix Favicon] Built with Selvix AI | ×" with zero blue border/line.
 * Only shown after a user builds/creates a website or web app (never upfront on blank state).
 * Clicking "×" dismisses the badge temporarily for that single current view in memory only —
 * it reappears on refresh, publish, or share until Pro ($25/mo)+ or Admin disables it.
 */
export const SelvixWatermarkBadge: React.FC<SelvixWatermarkBadgeProps> = ({
  onRequestUpgrade,
  previewOnly = false,
  studioUrl,
}) => {
  const resolvedStudioUrl = sanitizeWatermarkTargetUrl(
    studioUrl || getClientWatermarkTargetUrl(),
    getClientWatermarkTargetUrl()
  );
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
          : 'absolute bottom-3 right-3 z-20 inline-flex flex-col items-end gap-1.5 select-none'
      }
    >
      {tipOpen && (
        <div
          className="max-w-[240px] rounded-xl bg-[#09090B] border border-white/15 p-2.5 text-left text-[11px] leading-snug text-zinc-200"
          style={{
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
          }}
        >
          <div className="font-bold text-white mb-0.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-white shrink-0" />
            <span>Selvix AI Watermark &amp; Favicon</span>
          </div>
          <p className="text-zinc-300">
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
              className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-[10.5px] font-bold transition-colors"
            >
              Upgrade to Pro ($25/mo) &rarr;
            </button>
          )}
        </div>
      )}

      <div
        className="inline-flex items-center gap-1.5 pl-1.5 pr-2 h-[30px] rounded-lg bg-[#09090B] hover:bg-[#18181B] border border-white/15 text-white transition-all hover:-translate-y-0.5"
        style={{
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.38), 0 1px 3px rgba(0, 0, 0, 0.28)',
        }}
        title="Built with Selvix AI — Pro ($25/mo)+ removes watermark & favicon permanently"
      >
        <a
          href={resolvedStudioUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[11.5px] leading-none tracking-tight no-underline whitespace-nowrap text-white"
        >
          <img
            src={SELVIX_FAVICON_DATA_URI}
            alt="Selvix AI Favicon"
            width={17}
            height={17}
            className="w-[17px] h-[17px] rounded-[4px] shrink-0"
          />
          <span className="font-medium text-zinc-300">Built with</span>
          <span className="font-bold text-white inline-flex items-baseline gap-0.5">
            <span>Selvix</span>
            <span>AI</span>
          </span>
        </a>

        <span className="w-px h-3 bg-white/15 shrink-0" />

        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Close watermark for this view"
          title="Close for this view (still included when published until Pro $25/mo)"
          className="inline-flex items-center justify-center w-4 h-4 rounded text-zinc-400 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <X className="w-2.5 h-2.5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
};
