import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { DatabaseTargetId, ProjectStackId } from '../../shared/types/models.ts';

export interface StackVisualMeta {
  code: string;
  toneClass: string;
}

export const DATABASE_VISUAL_META: Record<
  DatabaseTargetId,
  { monogram: string; subtitle: string; accentClass: string; label: string }
> = {
  auto: {
    monogram: 'AI',
    label: 'Auto-Match',
    subtitle: 'Match the database automatically to your prompt',
    accentClass: 'bg-[#0B57D0]/10 text-[#0B57D0] dark:bg-[#0B57D0]/20 dark:text-[#60A5FA] border-[#0B57D0]/20',
  },
  postgresql: {
    monogram: 'PG',
    label: 'PostgreSQL',
    subtitle: 'Relational SQL · JSONB, indexes & strict typing',
    accentClass: 'bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border-sky-500/20',
  },
  mysql: {
    monogram: 'MY',
    label: 'MySQL',
    subtitle: 'Relational SQL · Ubiquitous web & hosting support',
    accentClass: 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border-amber-500/20',
  },
  sqlite: {
    monogram: 'SQ',
    label: 'SQLite',
    subtitle: 'Embedded SQL · Zero-config & live dry-run preview',
    accentClass: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-500/20',
  },
  mongodb: {
    monogram: 'MG',
    label: 'MongoDB',
    subtitle: 'Document store · Flexible nested JSON collections',
    accentClass: 'bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300 border-green-500/20',
  },
  redis: {
    monogram: 'RD',
    label: 'Redis',
    subtitle: 'In-memory key-value · Caching, sessions & queues',
    accentClass: 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-500/20',
  },
  supabase: {
    monogram: 'SB',
    label: 'Supabase',
    subtitle: 'Managed Postgres · Auth, storage & row-level security',
    accentClass: 'bg-teal-500/10 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300 border-teal-500/20',
  },
  none: {
    monogram: '—',
    label: 'No Database',
    subtitle: 'Stateless frontend, library, or CLI with no database',
    accentClass: 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300 border-slate-300/60 dark:border-white/10',
  },
};

export function getStackMonogramMeta(stackId: ProjectStackId): StackVisualMeta {
  switch (stackId) {
    case 'auto':
      return {
        code: 'AI',
        toneClass: 'bg-[#0B57D0] text-white border-[#0B57D0]',
      };
    case 'react-vite':
      return { code: 'RX', toneClass: 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border-sky-500/25' };
    case 'html-css-js':
      return { code: 'H5', toneClass: 'bg-orange-500/12 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border-orange-500/25' };
    case 'vue':
    case 'nuxt':
      return { code: 'VU', toneClass: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-500/25' };
    case 'svelte':
      return { code: 'SV', toneClass: 'bg-orange-600/12 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border-orange-500/25' };
    case 'nextjs':
      return { code: 'NX', toneClass: 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-slate-800 dark:border-white/20' };
    case 'angular':
      return { code: 'NG', toneClass: 'bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-500/25' };
    case 'node-express':
      return { code: 'JS', toneClass: 'bg-lime-600/12 text-lime-700 dark:bg-lime-500/20 dark:text-lime-300 border-lime-500/25' };
    case 'nestjs':
      return { code: 'NS', toneClass: 'bg-rose-600/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-500/25' };
    case 'python-cli':
    case 'python-fastapi':
    case 'python-django':
      return { code: 'PY', toneClass: 'bg-blue-500/12 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border-blue-500/25' };
    case 'php-laravel':
      return { code: 'PH', toneClass: 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border-indigo-500/25' };
    case 'java-spring':
      return { code: 'JV', toneClass: 'bg-amber-600/12 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border-amber-500/25' };
    case 'csharp-aspnet':
      return { code: 'C#', toneClass: 'bg-blue-700/12 text-blue-800 dark:bg-blue-400/20 dark:text-blue-200 border-blue-500/25' };
    case 'go-api':
      return { code: 'GO', toneClass: 'bg-cyan-500/12 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300 border-cyan-500/25' };
    case 'rust-cli':
      return { code: 'RS', toneClass: 'bg-amber-700/12 text-amber-800 dark:bg-orange-500/20 dark:text-orange-300 border-amber-600/25' };
    case 'flutter-dart':
      return { code: 'FL', toneClass: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border-sky-500/25' };
    case 'kotlin-android':
      return { code: 'KT', toneClass: 'bg-teal-600/12 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300 border-teal-500/25' };
    case 'swift-ios':
      return { code: 'SW', toneClass: 'bg-orange-500/12 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border-orange-500/25' };
    case 'c-cli':
      return { code: 'C', toneClass: 'bg-slate-600/12 text-slate-800 dark:bg-slate-400/20 dark:text-slate-200 border-slate-400/30' };
    case 'cpp-cli':
      return { code: 'C+', toneClass: 'bg-blue-600/12 text-blue-800 dark:bg-blue-400/20 dark:text-blue-200 border-blue-500/30' };
    case 'sql-database':
      return { code: 'SQ', toneClass: 'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-500/25' };
    default:
      return { code: 'DEV', toneClass: 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-200 border-slate-300 dark:border-white/15' };
  }
}

type BadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<BadgeSize, { box: string; imgPad: string; text: string; icon: string }> = {
  xs: { box: 'w-4 h-4 rounded-[4px]', imgPad: 'p-[1px]', text: 'text-[8px]', icon: 'w-2.5 h-2.5' },
  sm: { box: 'w-7 h-7 rounded-lg', imgPad: 'p-1', text: 'text-[10px]', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-10 h-10 rounded-xl', imgPad: 'p-1.5', text: 'text-xs', icon: 'w-4.5 h-4.5' },
  lg: { box: 'w-12 h-12 rounded-xl', imgPad: 'p-1.5', text: 'text-sm', icon: 'w-5 h-5' },
  xl: { box: 'w-16 h-16 rounded-2xl', imgPad: 'p-2.5', text: 'text-base', icon: 'w-6 h-6' },
};

export const StackLogoBadge: React.FC<{
  stackId: ProjectStackId;
  label: string;
  customLogoUrl?: string;
  size?: BadgeSize;
  active?: boolean;
  className?: string;
}> = ({ stackId, label, customLogoUrl, size = 'lg', active = false, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [customLogoUrl]);

  const sz = SIZE_CLASSES[size];
  const hasImage = Boolean(customLogoUrl?.trim()) && !imgFailed;

  if (hasImage) {
    return (
      <div
        className={`${sz.box} ${sz.imgPad} border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0F172A] flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      >
        <img
          src={customLogoUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (stackId === 'auto') {
    return (
      <div
        className={`${sz.box} flex items-center justify-center shrink-0 border transition-colors ${
          active
            ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
            : 'bg-[#0B57D0]/10 dark:bg-[#0B57D0]/20 text-[#0B57D0] dark:text-[#60A5FA] border-[#0B57D0]/20'
        } ${className}`}
      >
        <Sparkles className={sz.icon} />
      </div>
    );
  }

  const monogram = getStackMonogramMeta(stackId);
  return (
    <div
      className={`${sz.box} border font-mono ${sz.text} font-bold flex items-center justify-center shrink-0 tracking-tight ${monogram.toneClass} ${className}`}
    >
      {monogram.code}
    </div>
  );
};

export const DatabaseLogoBadge: React.FC<{
  dbId: DatabaseTargetId;
  customLogoUrl?: string;
  size?: BadgeSize;
  className?: string;
}> = ({ dbId, customLogoUrl, size = 'md', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [customLogoUrl]);

  const sz = SIZE_CLASSES[size];
  const meta = DATABASE_VISUAL_META[dbId];
  const hasImage = Boolean(customLogoUrl?.trim()) && !imgFailed;

  if (hasImage) {
    return (
      <div
        className={`${sz.box} ${sz.imgPad} border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0F172A] flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      >
        <img
          src={customLogoUrl}
          alt={meta.label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sz.box} border font-mono ${sz.text} font-bold flex items-center justify-center shrink-0 tracking-tight ${meta.accentClass} ${className}`}
    >
      {meta.monogram}
    </div>
  );
};
