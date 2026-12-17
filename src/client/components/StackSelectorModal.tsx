import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Cpu,
  Database,
  Globe,
  RefreshCw,
  Search,
  Server,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import {
  DATABASE_CATALOG,
  STACK_CATALOG,
} from '../../shared/runtime/stackCatalog.ts';
import type {
  DatabaseTargetId,
  ProjectStackId,
  RuntimeCapabilitiesResponseDTO,
  StackRuntimeCapabilityDTO,
} from '../../shared/types/models.ts';
import { fetchRuntimeCapabilities } from '../services/apiClient.ts';

interface StackSelectorModalProps {
  open: boolean;
  selectedStack: ProjectStackId;
  selectedDatabase: DatabaseTargetId;
  onSelectStack: (stack: ProjectStackId) => void;
  onSelectDatabase: (db: DatabaseTargetId) => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | 'frontend' | 'backend' | 'mobile' | 'systems' | 'database';

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All Stacks' },
  { id: 'frontend', label: 'Frontend' },
  { id: 'backend', label: 'Backend' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'systems', label: 'C / C++' },
  { id: 'database', label: 'SQL / DB' },
];

function getCategoryIcon(category: StackRuntimeCapabilityDTO['category']) {
  switch (category) {
    case 'frontend':
      return Globe;
    case 'backend':
      return Server;
    case 'mobile':
      return Smartphone;
    case 'systems':
      return Cpu;
    case 'database':
      return Database;
    default:
      return Terminal;
  }
}

export const StackSelectorModal: React.FC<StackSelectorModalProps> = ({
  open,
  selectedStack,
  selectedDatabase,
  onSelectStack,
  onSelectDatabase,
  onClose,
}) => {
  const [capabilities, setCapabilities] = useState<RuntimeCapabilitiesResponseDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');

  const loadCapabilities = async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRuntimeCapabilities(refresh);
      setCapabilities(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to probe server compilers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    loadCapabilities(false);
  }, [open]);

  const stackRows = useMemo(() => {
    const probedMap = new Map(
      (capabilities?.stacks ?? []).map((s) => [s.id, s])
    );

    return STACK_CATALOG.map((base) => {
      const live = probedMap.get(base.id);
      return (
        live ?? {
          id: base.id,
          label: base.label,
          category: base.category,
          languages: base.languages,
          verificationTier:
            base.id === 'react-vite' || base.id === 'html-css-js'
              ? ('browser_preview' as const)
              : ('static_check_only' as const),
          canPreviewInBrowser: base.id === 'react-vite' || base.id === 'html-css-js',
          canExecuteOnServer: false,
          canRunTestsOnServer: false,
          requiredBinary: base.requiredBinary,
          binaryInstalled: false,
          binaryVersion: null,
          notes: 'Probing host runtime...',
        }
      );
    }).filter((row) => {
      if (category !== 'all' && row.category !== category) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        row.label.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        row.languages.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [capabilities, category, search]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1120] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Target Stack &amp; Host Runtime Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose the technology stack for AI generation. Status below is probed live from this server.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadCapabilities(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Re-probe</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              aria-label="Close stack selector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Category Filter + Auto Option */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-white/10 space-y-3 bg-slate-50/70 dark:bg-[#070B14] shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter languages or frameworks (Python, C++, Laravel, Flutter, SQL...)"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0B57D0]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectStack('auto');
                onClose();
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedStack === 'auto'
                  ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                  : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]'
              }`}
            >
              {selectedStack === 'auto' && <Check className="w-3.5 h-3.5" />}
              <span>Auto-Detect from Prompt</span>
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  category === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Stack Table */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-white/10">
          {error && (
            <div className="px-5 py-3 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30">
              {error}
            </div>
          )}

          {stackRows.map((row) => {
            const Icon = getCategoryIcon(row.category);
            const isSelected = selectedStack === row.id;

            const statusLabel =
              row.verificationTier === 'browser_preview'
                ? 'Live Browser Preview'
                : row.verificationTier === 'native_execute'
                ? `Executable · ${row.binaryVersion || row.requiredBinary}`
                : `AI Code + Static Check · ${row.requiredBinary || 'SDK'} needed locally`;

            const statusColor =
              row.verificationTier === 'native_execute' || row.verificationTier === 'browser_preview'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400';

            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  onSelectStack(row.id);
                  onClose();
                }}
                className={`w-full text-left px-5 py-3 flex items-start justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'bg-blue-50/70 dark:bg-[#0B57D0]/15'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {row.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                        {row.languages.join(' · ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {row.notes}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                  <span className={`text-[11px] font-mono font-medium whitespace-nowrap ${statusColor}`}>
                    {statusLabel}
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA]" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Database Target Bar */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Database className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
            <span>Target Database</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['auto', ...DATABASE_CATALOG.map((d) => d.id), 'none'] as DatabaseTargetId[]).map(
              (dbId) => {
                const label =
                  dbId === 'auto'
                    ? 'Auto'
                    : dbId === 'none'
                    ? 'None'
                    : DATABASE_CATALOG.find((d) => d.id === dbId)?.label ?? dbId;
                const active = selectedDatabase === dbId;
                return (
                  <button
                    key={dbId}
                    type="button"
                    onClick={() => onSelectDatabase(dbId)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                        : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:border-[#0B57D0]'
                    }`}
                  >
                    {label}
                  </button>
                );
              }
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
