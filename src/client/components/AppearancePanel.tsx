import React, { useEffect } from 'react';
import { ChevronLeft, MonitorSmartphone, Moon, Sun } from 'lucide-react';
import type {
  DashboardBackgroundId,
  ThemeMode,
  ThemePreference,
} from '../hooks/useTheme.ts';
import {
  DASHBOARD_BACKGROUND_OPTIONS,
  DashboardBackgroundThumbnail,
} from './DashboardBackdrop.tsx';

interface AppearanceControlsProps {
  themePreference: ThemePreference;
  resolvedTheme: ThemeMode;
  onSelectTheme: (next: ThemePreference) => void;
  dashboardBackground: DashboardBackgroundId;
  onSelectDashboardBackground: (next: DashboardBackgroundId) => void;
  layout?: 'compact' | 'wide';
}

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'system', label: 'System', Icon: MonitorSmartphone },
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
];

export const AppearanceControls: React.FC<AppearanceControlsProps> = ({
  themePreference,
  onSelectTheme,
  dashboardBackground,
  onSelectDashboardBackground,
  layout = 'compact',
}) => {
  return (
    <div className="space-y-6">
      {/* Theme Selection: System / Light / Dark */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Theme</h3>

        <div className="grid grid-cols-3 gap-3">
          {THEME_OPTIONS.map(({ id, label, Icon }) => {
            const active = themePreference === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTheme(id)}
                aria-pressed={active}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl px-3 py-4 text-sm font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] ${
                  active
                    ? 'border border-slate-900 dark:border-white ring-1 ring-slate-900 dark:ring-white bg-slate-50/70 dark:bg-white/[0.06] text-slate-900 dark:text-white shadow-2xs'
                    : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/30'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dashboard Background Selection (5 presets) */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Dashboard background
        </h3>

        <div
          className={`grid gap-2.5 ${
            layout === 'wide' ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5' : 'grid-cols-3'
          }`}
        >
          {DASHBOARD_BACKGROUND_OPTIONS.map((bg) => {
            const active = dashboardBackground === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => onSelectDashboardBackground(bg.id)}
                aria-label={bg.label}
                aria-pressed={active}
                title={bg.label}
                className={`group relative aspect-[16/10] w-full rounded-xl overflow-hidden transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] ${
                  active
                    ? 'border-2 border-slate-900 dark:border-white shadow-sm'
                    : 'border border-slate-200 dark:border-white/15 hover:border-slate-400 dark:hover:border-white/35'
                }`}
              >
                <DashboardBackgroundThumbnail id={bg.id} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface AppearanceModalProps extends AppearanceControlsProps {
  open: boolean;
  onClose: () => void;
}

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  open,
  onClose,
  themePreference,
  resolvedTheme,
  onSelectTheme,
  dashboardBackground,
  onSelectDashboardBackground,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-sheet-title"
    >
      <div
        className="w-full sm:max-w-[460px] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#081026] border border-slate-200 dark:border-white/15 shadow-2xl px-5 pt-3 pb-7 sm:p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle handle bar matching mobile sheet */}
        <div className="flex justify-center sm:hidden">
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        {/* Top header with circular < back button and centered Appearance title */}
        <div className="relative flex items-center justify-center min-h-[40px]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="absolute left-0 w-10 h-10 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2
            id="appearance-sheet-title"
            className="text-base font-semibold text-slate-900 dark:text-white"
          >
            Appearance
          </h2>
        </div>

        <AppearanceControls
          themePreference={themePreference}
          resolvedTheme={resolvedTheme}
          onSelectTheme={onSelectTheme}
          dashboardBackground={dashboardBackground}
          onSelectDashboardBackground={onSelectDashboardBackground}
          layout="compact"
        />
      </div>
    </div>
  );
};
