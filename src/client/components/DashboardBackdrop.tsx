import React from 'react';
import type { DashboardBackgroundId } from '../hooks/useTheme.ts';

export interface DashboardBackgroundOption {
  id: DashboardBackgroundId;
  label: string;
}

export const DASHBOARD_BACKGROUND_OPTIONS: DashboardBackgroundOption[] = [
  { id: 'aurora', label: 'Aurora Wave' },
  { id: 'horizon', label: 'Sunset Horizon' },
  { id: 'prism', label: 'Soft Prism' },
  { id: 'oceanic', label: 'Electric Ocean' },
  { id: 'amberwave', label: 'Selvix Ember' },
];

export const DashboardBackgroundThumbnail: React.FC<{
  id: DashboardBackgroundId;
}> = ({ id }) => {
  if (id === 'aurora') {
    return (
      <div
        className="relative w-full h-full overflow-hidden bg-white dark:bg-[#070B16]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-x-0 bottom-0 h-[82%]"
          style={{
            background:
              'radial-gradient(62% 72% at 14% 98%, rgba(244, 114, 182, 0.92) 0%, rgba(167, 139, 250, 0.62) 44%, rgba(96, 165, 250, 0.35) 70%, transparent 92%), radial-gradient(62% 72% at 86% 98%, rgba(244, 114, 182, 0.92) 0%, rgba(167, 139, 250, 0.62) 44%, rgba(96, 165, 250, 0.35) 70%, transparent 92%), radial-gradient(50% 42% at 50% 100%, rgba(244, 114, 182, 0.78) 0%, rgba(96, 165, 250, 0.3) 56%, transparent 90%)',
          }}
        />
      </div>
    );
  }

  if (id === 'horizon') {
    return (
      <div
        className="relative w-full h-full overflow-hidden bg-white dark:bg-[#070B16]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(78% 72% at 50% 112%, rgba(251, 146, 60, 0.95) 0%, rgba(244, 114, 182, 0.72) 34%, rgba(96, 165, 250, 0.68) 62%, transparent 86%)',
          }}
        />
      </div>
    );
  }

  if (id === 'oceanic') {
    return (
      <div
        className="relative w-full h-full overflow-hidden bg-white dark:bg-[#070B16]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(74% 72% at 15% 18%, rgba(21, 94, 239, 0.72) 0%, transparent 72%), radial-gradient(78% 74% at 88% 86%, rgba(6, 182, 212, 0.72) 0%, rgba(56, 189, 248, 0.32) 46%, transparent 76%)',
          }}
        />
      </div>
    );
  }

  if (id === 'amberwave') {
    return (
      <div
        className="relative w-full h-full overflow-hidden bg-white dark:bg-[#070B16]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(70% 70% at 18% 82%, rgba(37, 99, 235, 0.72) 0%, transparent 72%), radial-gradient(75% 75% at 82% 24%, rgba(249, 115, 22, 0.78) 0%, rgba(251, 191, 36, 0.28) 50%, transparent 76%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-white dark:bg-[#070B16]"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(75% 75% at 24% 26%, rgba(251, 146, 60, 0.72) 0%, transparent 72%), radial-gradient(75% 75% at 62% 45%, rgba(244, 114, 182, 0.62) 0%, transparent 72%), radial-gradient(70% 75% at 92% 48%, rgba(147, 197, 253, 0.72) 0%, transparent 74%)',
        }}
      />
    </div>
  );
};

export const DashboardBackdrop: React.FC<{
  variant: DashboardBackgroundId;
}> = ({ variant }) => {
  if (variant === 'aurora') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -bottom-24 -left-24 w-[62%] h-[68%] rounded-full blur-[110px] opacity-45 dark:opacity-55"
          style={{
            background:
              'radial-gradient(circle at 45% 70%, rgba(244,114,182,0.82) 0%, rgba(129,140,248,0.52) 45%, rgba(59,130,246,0.22) 72%, transparent 90%)',
          }}
        />
        <div
          className="absolute -bottom-24 -right-24 w-[62%] h-[68%] rounded-full blur-[110px] opacity-45 dark:opacity-55"
          style={{
            background:
              'radial-gradient(circle at 55% 70%, rgba(244,114,182,0.82) 0%, rgba(96,165,250,0.55) 45%, rgba(37,99,235,0.22) 72%, transparent 90%)',
          }}
        />
        <div
          className="absolute bottom-[-16%] left-[22%] w-[56%] h-[42%] rounded-full blur-[95px] opacity-35 dark:opacity-40"
          style={{
            background:
              'radial-gradient(circle, rgba(236,72,153,0.68) 0%, rgba(96,165,250,0.38) 55%, transparent 82%)',
          }}
        />
      </div>
    );
  }

  if (variant === 'horizon') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -bottom-36 left-1/2 -translate-x-1/2 w-[115%] max-w-[1180px] h-[68%] rounded-full blur-[105px] opacity-50 dark:opacity-60"
          style={{
            background:
              'radial-gradient(ellipse at 50% 88%, rgba(249,115,22,0.88) 0%, rgba(244,114,182,0.62) 38%, rgba(96,165,250,0.52) 66%, transparent 88%)',
          }}
        />
        <div
          className="absolute -top-24 left-1/4 w-[50%] h-[36%] rounded-full blur-[120px] opacity-20 dark:opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(59,130,246,0.55) 0%, transparent 72%)',
          }}
        />
      </div>
    );
  }

  if (variant === 'oceanic') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-28 -left-24 w-[660px] h-[540px] rounded-full blur-[120px] opacity-35 dark:opacity-55"
          style={{
            background:
              'radial-gradient(circle, rgba(21,94,239,0.75) 0%, rgba(37,99,235,0.28) 52%, transparent 78%)',
          }}
        />
        <div
          className="absolute -bottom-24 -right-20 w-[680px] h-[520px] rounded-full blur-[120px] opacity-35 dark:opacity-55"
          style={{
            background:
              'radial-gradient(circle, rgba(6,182,212,0.72) 0%, rgba(56,189,248,0.26) 54%, transparent 78%)',
          }}
        />
      </div>
    );
  }

  if (variant === 'amberwave') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -bottom-28 -left-20 w-[640px] h-[520px] rounded-full blur-[120px] opacity-35 dark:opacity-55"
          style={{
            background:
              'radial-gradient(circle, rgba(37,99,235,0.75) 0%, rgba(29,78,216,0.24) 52%, transparent 78%)',
          }}
        />
        <div
          className="absolute -top-24 -right-20 w-[660px] h-[520px] rounded-full blur-[120px] opacity-35 dark:opacity-60"
          style={{
            background:
              'radial-gradient(circle, rgba(249,115,22,0.78) 0%, rgba(245,158,11,0.24) 55%, transparent 78%)',
          }}
        />
      </div>
    );
  }

  // 'prism': Full ambient soft coral-rose-periwinkle wash
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute -top-20 -left-16 w-[620px] h-[520px] rounded-full blur-[115px] opacity-40 dark:opacity-45"
        style={{
          background:
            'radial-gradient(circle, rgba(251,146,60,0.72) 0%, rgba(253,186,116,0.28) 52%, transparent 78%)',
        }}
      />
      <div
        className="absolute top-[12%] left-[26%] w-[560px] h-[480px] rounded-full blur-[120px] opacity-35 dark:opacity-40"
        style={{
          background:
            'radial-gradient(circle, rgba(244,114,182,0.66) 0%, rgba(251,113,133,0.24) 54%, transparent 78%)',
        }}
      />
      <div
        className="absolute -top-10 -right-16 w-[600px] h-[560px] rounded-full blur-[120px] opacity-40 dark:opacity-50"
        style={{
          background:
            'radial-gradient(circle, rgba(96,165,250,0.72) 0%, rgba(129,140,248,0.28) 55%, transparent 80%)',
        }}
      />
    </div>
  );
};
