import React, { useState } from 'react';
import { Database, Menu, RotateCcw } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme.ts';
import type { WorkspaceSettings } from '../services/projectStorage.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';

interface SettingsPageProps {
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => void;
  onResetLocalData: () => void;
  onOpenMobileMenu: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  theme,
  onSetTheme,
  settings,
  onUpdateSettings,
  onResetLocalData,
  onOpenMobileMenu,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#050B1A]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070E21] flex items-center gap-3 shrink-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
        >
          <Menu className="w-4 h-4" />
        </button>
        <h1 className="text-base font-bold text-slate-900 dark:text-white">
          Workspace Settings
        </h1>
      </header>

      <main className="max-w-3xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Appearance & Editor */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Interface &amp; Editor Preferences
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Theme Mode</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Switch between Selvix Deep Navy Dark and crisp Light theme.
              </div>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#060D1E] p-1 rounded-lg border border-slate-200 dark:border-slate-800">
              {(['dark', 'light'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => onSetTheme(m)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                    theme === m
                      ? 'bg-[#0B1F4A] text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Auto-refresh Sandboxed Preview
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Automatically re-bundle when files are saved or updated by AI.
              </div>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  autoRefreshPreview: !settings.autoRefreshPreview,
                })
              }
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                settings.autoRefreshPreview
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-slate-100 dark:bg-[#060D1E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {settings.autoRefreshPreview ? 'Enabled' : 'Manual Only'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Monaco Editor Font Size
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Adjust code legibility in the workspace editor.
              </div>
            </div>
            <select
              value={settings.editorFontSize}
              onChange={(e) =>
                onUpdateSettings({ ...settings, editorFontSize: Number(e.target.value) })
              }
              className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060D1E] text-slate-900 dark:text-white"
            >
              {[12, 13, 14, 15, 16].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Honest Storage Architecture Notice */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
            <Database className="w-4 h-4 text-orange-500" />
            <span>Data Persistence (MVP Architecture)</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            In this MVP release, your projects, generated files, version snapshots, and usage history are stored locally in your browser&apos;s <code className="font-mono">localStorage</code>. Browser storage is not a shared production database; export important projects as ZIP archives. The storage service layer is isolated so Supabase PostgreSQL + authentication can be connected cleanly in the next milestone.
          </p>

          <div className="pt-2">
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-300 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Local Workspace Data
            </button>
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Local Workspace"
        description="This clears all locally saved projects, chat history, and usage logs from browser storage and restores the initial demo project."
        confirmLabel="Reset Workspace"
        onConfirm={() => {
          setConfirmReset(false);
          onResetLocalData();
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
