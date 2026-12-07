import React, { useEffect, useState } from 'react';

export interface AvatarPresetDef {
  id: string;
  label: string;
  gradient: string;
  accent: string;
  accentSecondary: string;
}

export const AVATAR_PRESETS: AvatarPresetDef[] = [
  {
    id: 'orbit',
    label: 'Orbit',
    gradient: 'from-[#0B57D0] via-[#2589FF] to-[#0B1F4A]',
    accent: '#93C5FD',
    accentSecondary: '#F97316',
  },
  {
    id: 'ember',
    label: 'Ember',
    gradient: 'from-[#EA580C] via-[#F97316] to-[#9A3412]',
    accent: '#FED7AA',
    accentSecondary: '#FFFFFF',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    gradient: 'from-[#1D4ED8] via-[#3B82F6] to-[#1E1B4B]',
    accent: '#BFDBFE',
    accentSecondary: '#38BDF8',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    gradient: 'from-[#059669] via-[#10B981] to-[#064E3B]',
    accent: '#A7F3D0',
    accentSecondary: '#FDE68A',
  },
  {
    id: 'violet',
    label: 'Violet',
    gradient: 'from-[#6D28D9] via-[#8B5CF6] to-[#312E81]',
    accent: '#DDD6FE',
    accentSecondary: '#F472B6',
  },
  {
    id: 'gold',
    label: 'Solar',
    gradient: 'from-[#D97706] via-[#F59E0B] to-[#78350F]',
    accent: '#FEF3C7',
    accentSecondary: '#FFFFFF',
  },
  {
    id: 'coral',
    label: 'Coral',
    gradient: 'from-[#E11D48] via-[#FB7185] to-[#881337]',
    accent: '#FFE4E6',
    accentSecondary: '#FDBA74',
  },
  {
    id: 'indigo',
    label: 'Midnight',
    gradient: 'from-[#0F172A] via-[#1E293B] to-[#0B57D0]',
    accent: '#60A5FA',
    accentSecondary: '#FB923C',
  },
];

function getInitials(name: string): string {
  const parts = (name || 'SB')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function renderPresetSvgArtwork(preset: AvatarPresetDef): React.ReactNode {
  switch (preset.id) {
    case 'orbit':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="10" fill={preset.accent} opacity="0.95" />
          <path
            d="M15 52c2.5-9.5 9.6-14 17-14s14.5 4.5 17 14"
            fill={preset.accent}
            opacity="0.88"
          />
          <circle cx="48" cy="16" r="4" fill={preset.accentSecondary} />
        </svg>
      );
    case 'ember':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="23" r="9.5" fill={preset.accent} />
          <path
            d="M16 52c2-9 9-13.5 16-13.5S46 43 48 52"
            fill={preset.accentSecondary}
            opacity="0.92"
          />
          <path d="M24 14l8-5 8 5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'cobalt':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <polygon points="32,10 52,22 52,42 32,54 12,42 12,22" fill="none" stroke={preset.accentSecondary} strokeWidth="2.5" opacity="0.7" />
          <circle cx="32" cy="25" r="8.5" fill={preset.accent} />
          <path d="M18 49c2.5-7.5 8-11 14-11s11.5 3.5 14 11" fill="#FFFFFF" opacity="0.9" />
        </svg>
      );
    case 'emerald':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9.5" fill="#FFFFFF" opacity="0.95" />
          <path d="M15 51c3-8.5 9.5-12.5 17-12.5S46 42.5 49 51" fill={preset.accent} />
          <circle cx="17" cy="17" r="3.5" fill={preset.accentSecondary} />
        </svg>
      );
    case 'violet':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9.5" fill={preset.accent} />
          <path d="M15 52c3-9 9.5-13 17-13s14 4 17 13" fill="#FFFFFF" opacity="0.9" />
          <path d="M44 13l2.2 4.4L51 18l-3.5 3.4.8 4.8L44 24l-4.3 2.2.8-4.8L37 18l4.8-.6Z" fill={preset.accentSecondary} />
        </svg>
      );
    case 'gold':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9.5" fill="#FFFFFF" opacity="0.95" />
          <path d="M16 51c2.5-8.5 8.5-12.5 16-12.5S45.5 42.5 48 51" fill={preset.accent} />
          <circle cx="48" cy="46" r="4" fill="#FFFFFF" opacity="0.7" />
        </svg>
      );
    case 'coral':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9.5" fill={preset.accent} />
          <path d="M16 51c2.8-8.5 9-12.5 16-12.5s13.2 4 16 12.5" fill="#FFFFFF" opacity="0.9" />
          <rect x="13" y="13" width="7" height="7" rx="2" fill={preset.accentSecondary} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9.5" fill={preset.accent} />
          <path d="M16 51c2.5-8.5 8.8-12.5 16-12.5S45.5 42.5 48 51" fill="#E2E8F0" opacity="0.92" />
          <circle cx="47" cy="17" r="4.5" fill={preset.accentSecondary} />
        </svg>
      );
  }
}

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const trimmed = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';

  if (trimmed.startsWith('preset:')) {
    const presetId = trimmed.slice('preset:'.length).toLowerCase();
    const preset = AVATAR_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      return (
        <div
          className={`${sizeClass} rounded-full bg-gradient-to-br ${preset.gradient} overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-white/20 ${className}`}
        >
          {renderPresetSvgArtwork(preset)}
        </div>
      );
    }
  }

  const isSafeImageUrl =
    !imgFailed &&
    (trimmed.startsWith('https://') ||
      trimmed.startsWith('data:image/png;base64,') ||
      trimmed.startsWith('data:image/jpeg;base64,') ||
      trimmed.startsWith('data:image/webp;base64,'));

  if (isSafeImageUrl) {
    return (
      <img
        src={trimmed}
        alt={name || 'User avatar'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-800 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br from-[#0B57D0] to-[#0B1F4A] text-white font-bold ${textClass} flex items-center justify-center shrink-0 border border-orange-500/40 ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
