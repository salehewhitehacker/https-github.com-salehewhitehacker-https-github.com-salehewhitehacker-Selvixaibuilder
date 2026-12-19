import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Code2,
  Cpu,
  Database,
  Globe,
  Play,
  RefreshCw,
  Search,
  Server,
  Smartphone,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import {
  DATABASE_CATALOG,
  getStackCatalogEntry,
  STACK_CATALOG,
} from '../../shared/runtime/stackCatalog.ts';
import type {
  DatabaseTargetId,
  ProjectStackId,
  RuntimeCapabilitiesResponseDTO,
  StackRuntimeCapabilityDTO,
} from '../../shared/types/models.ts';
import { fetchRuntimeCapabilities } from '../services/apiClient.ts';
import { useStackStudioLogos } from '../hooks/useStackStudioLogos.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  DATABASE_VISUAL_META,
  DatabaseLogoBadge,
  StackLogoBadge,
} from './StackLogoBadge.tsx';

interface StackSelectorModalProps {
  open: boolean;
  selectedStack: ProjectStackId;
  selectedDatabase: DatabaseTargetId;
  onSelectStack: (stack: ProjectStackId) => void;
  onSelectDatabase: (db: DatabaseTargetId) => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | 'frontend' | 'backend' | 'mobile' | 'systems' | 'database';
type RuntimeFilter = 'all' | 'live' | 'export';

const CATEGORY_ITEMS: Array<{
  id: CategoryFilter;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Stacks', description: 'Every supported language & framework', icon: Code2 },
  { id: 'frontend', label: 'Frontend', description: 'Web UI, SPAs & SSR apps', icon: Globe },
  { id: 'backend', label: 'Backend & APIs', description: 'REST, GraphQL & server workers', icon: Server },
  { id: 'mobile', label: 'Mobile', description: 'Cross-platform & native apps', icon: Smartphone },
  { id: 'systems', label: 'C / C++', description: 'Compiled native binaries', icon: Cpu },
  { id: 'database', label: 'SQL & DB', description: 'Schemas, migrations & queries', icon: Database },
];

export const StackSelectorModal: React.FC<StackSelectorModalProps> = ({
  open,
  selectedStack,
  selectedDatabase,
  onSelectStack,
  onSelectDatabase,
  onClose,
}) => {
  const { getStackLogo, getDatabaseLogo, refreshStackLogos } = useStackStudioLogos();
  const [capabilities, setCapabilities] = useState<RuntimeCapabilitiesResponseDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [runtimeFilter, setRuntimeFilter] = useState<RuntimeFilter>('all');
  const [search, setSearch] = useState('');
  const [draftStack, setDraftStack] = useState<ProjectStackId>(selectedStack);
  const [draftDatabase, setDraftDatabase] = useState<DatabaseTargetId>(selectedDatabase);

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
    setDraftStack(selectedStack);
    setDraftDatabase(selectedDatabase);
    void loadCapabilities(false);
    void refreshStackLogos();
  }, [open, selectedStack, selectedDatabase, refreshStackLogos]);

  // Lock page scrolling and support Escape key while full-screen studio is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const allStacks = useMemo(() => {
    const probedMap = new Map<string, StackRuntimeCapabilityDTO>(
      (capabilities?.stacks ?? []).map((s) => [s.id, s])
    );

    return STACK_CATALOG.map((base) => {
      const live = probedMap.get(base.id);
      return {
        base,
        capability: live ?? {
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
          notes: loading ? 'Checking host runtime...' : 'Host runtime not probed yet.',
        },
      };
    });
  }, [capabilities, loading]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: allStacks.length,
      frontend: 0,
      backend: 0,
      mobile: 0,
      systems: 0,
      database: 0,
    };
    for (const item of allStacks) {
      counts[item.base.category] += 1;
    }
    return counts;
  }, [allStacks]);

  const liveCount = useMemo(
    () =>
      allStacks.filter(
        (s) =>
          s.capability.verificationTier === 'browser_preview' ||
          s.capability.verificationTier === 'native_execute'
      ).length,
    [allStacks]
  );

  const exportCount = allStacks.length - liveCount;

  const filteredStacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStacks.filter(({ base, capability }) => {
      if (category !== 'all' && base.category !== category) return false;
      const isLive =
        capability.verificationTier === 'browser_preview' ||
        capability.verificationTier === 'native_execute';
      if (runtimeFilter === 'live' && !isLive) return false;
      if (runtimeFilter === 'export' && isLive) return false;
      if (!q) return true;
      return (
        base.label.toLowerCase().includes(q) ||
        base.shortLabel.toLowerCase().includes(q) ||
        base.id.toLowerCase().includes(q) ||
        base.defaultEntryHint.toLowerCase().includes(q) ||
        base.languages.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [allStacks, category, runtimeFilter, search]);

  const availableBinaries = useMemo(
    () => (capabilities?.binaries ?? []).filter((b) => b.available),
    [capabilities]
  );

  const selectedStackMeta =
    draftStack === 'auto' ? null : getStackCatalogEntry(draftStack);

  const selectedStackCapability = useMemo(
    () =>
      draftStack === 'auto'
        ? null
        : allStacks.find((s) => s.base.id === draftStack)?.capability ?? null,
    [allStacks, draftStack]
  );

  const selectedDbMeta = DATABASE_VISUAL_META[draftDatabase];

  const handleApplyAndClose = () => {
    onSelectStack(draftStack);
    onSelectDatabase(draftDatabase);
    onClose();
  };

  const handleQuickApplyStack = (stackId: ProjectStackId) => {
    setDraftStack(stackId);
    onSelectStack(stackId);
    onSelectDatabase(draftDatabase);
    onClose();
  };

  const handleResetFilters = () => {
    setCategory('all');
    setRuntimeFilter('all');
    setSearch('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Stack and Database Studio"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 w-screen h-screen bg-[#F6F8FC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
        >
          {/* Full-Screen Sticky Top Bar (3-zone contract) */}
          <header className="h-14 sm:h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 sm:gap-8 shrink-0">
            {/* Zone 1: Back + Brand Wordmark */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Back to workspace (Esc)"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <BrandLogo size={24} className="shrink-0" />
                <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                  Stack Studio
                </h1>
              </div>
            </div>

            {/* Zone 2: Live Search */}
            <div className="hidden md:flex flex-1 max-w-lg relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Python, React, Rust, Laravel, Flutter, C++, SQL..."
                className="w-full pl-10 pr-9 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1322] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/35 focus:border-[#0B57D0]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Zone 3: Re-probe + Primary Apply Action */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void loadCapabilities(true);
                  void refreshStackLogos();
                }}
                disabled={loading}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Re-scan compilers and refresh custom stack logos"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleApplyAndClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Stack</span>
              </button>
            </div>
          </header>

          {/* Main Full-Screen Split Workspace */}
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            {/* Left Architectural Filter Rail (Desktop) */}
            <aside className="hidden lg:flex w-[264px] shrink-0 flex-col border-r border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#070B14] overflow-y-auto">
              <div className="p-5 space-y-6">
                {/* Category Navigation */}
                <div className="space-y-1">
                  <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    Categories
                  </div>
                  {CATEGORY_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = category === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0B57D0] text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="text-[13px] font-medium truncate">
                            {item.label}
                          </span>
                        </span>
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {categoryCounts[item.id]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Runtime Availability Filter */}
                <div className="pt-5 border-t border-slate-200 dark:border-white/10 space-y-2">
                  <div className="px-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    Execution Mode
                  </div>
                  <div className="space-y-1">
                    {(
                      [
                        { id: 'all', label: 'All runtimes', count: allStacks.length },
                        { id: 'live', label: 'Runs live on server', count: liveCount },
                        { id: 'export', label: 'Export for local SDK', count: exportCount },
                      ] as const
                    ).map((opt) => {
                      const active = runtimeFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRuntimeFilter(opt.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="whitespace-nowrap">{opt.label}</span>
                          <span
                            className={`font-mono tabular-nums text-[11px] ${
                              active ? 'opacity-80' : 'text-slate-400'
                            }`}
                          >
                            {opt.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Real Host Compilers Summary */}
                <div className="pt-5 border-t border-slate-200 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      Detected Host Compilers
                    </span>
                    {capabilities?.hostOs && (
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                        {capabilities.hostOs}
                      </span>
                    )}
                  </div>

                  {loading && !capabilities ? (
                    <div className="space-y-2 px-1">
                      <div className="h-4 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                      <div className="h-4 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse w-4/5" />
                      <div className="h-4 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse w-3/4" />
                    </div>
                  ) : availableBinaries.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
                      Probing host toolchains...
                    </p>
                  ) : (
                    <div className="space-y-2 px-1">
                      {availableBinaries.map((bin) => (
                        <div
                          key={bin.id}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-slate-700 dark:text-slate-200 shrink-0">
                            {bin.command}
                          </span>
                          <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 truncate text-right tabular-nums">
                            {bin.version || 'ready'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <a
                    href="#target-database-section"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] transition-colors"
                  >
                    <Database className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                    <span>Jump to Database</span>
                  </a>
                </div>
              </div>
            </aside>

            {/* Main Scrollable Studio Canvas */}
            <main className="flex-1 overflow-y-auto min-w-0">
              <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8">
                {/* Mobile Search & Category Strip */}
                <div className="lg:hidden space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search languages or frameworks..."
                      className="w-full pl-9 pr-9 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/35"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {CATEGORY_ITEMS.map((item) => {
                      const active = category === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCategory(item.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B57D0] text-white'
                              : 'bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                          }`}
                        >
                          {item.label} ({categoryCounts[item.id]})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editorial Hero Section + Auto-Detect / Current Pairing Spotlight */}
                <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                  <div className="xl:col-span-7 flex flex-col justify-between space-y-5">
                    <div className="space-y-2.5">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                        Choose the architecture for your next build
                      </h2>
                      <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        Selvix adapts code generation, folder layout, automated tests, and sandbox checks to your selected stack. Live server status below is probed directly from the host.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{allStacks.length} stacks supported</span>
                      <span aria-hidden="true">·</span>
                      <span>{liveCount} live preview / executable here</span>
                      <span aria-hidden="true">·</span>
                      <span>{availableBinaries.length} host binaries active</span>
                      <span aria-hidden="true">·</span>
                      <span>{DATABASE_CATALOG.length} database targets</span>
                    </div>
                  </div>

                  {/* Auto-Detect Card (supports custom Admin logo!) */}
                  <div className="xl:col-span-5">
                    <button
                      type="button"
                      onClick={() => setDraftStack('auto')}
                      className={`w-full h-full rounded-2xl border p-5 text-left transition-all flex flex-col justify-between gap-4 cursor-pointer ${
                        draftStack === 'auto'
                          ? 'border-[#0B57D0] bg-white dark:bg-[#0C1529] shadow-[0_0_0_1px_rgba(11,87,208,0.28)]'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <StackLogoBadge
                            stackId="auto"
                            label="Auto-Detect from Prompt"
                            customLogoUrl={getStackLogo('auto')}
                            size="lg"
                            active={draftStack === 'auto'}
                          />
                          <div className="min-w-0">
                            <div className="font-display text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white truncate">
                              Auto-Detect from Prompt
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Recommended for natural-language requests
                            </div>
                          </div>
                        </div>

                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            draftStack === 'auto'
                              ? 'bg-[#0B57D0] text-white'
                              : 'border border-slate-300 dark:border-white/20'
                          }`}
                        >
                          {draftStack === 'auto' && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Describe your app in English or Swahili and Selvix selects the right framework, database schema, tests, and execution workflow automatically.
                      </p>
                    </button>
                  </div>
                </section>

                {/* Error Banner */}
                {error && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => void loadCapabilities(true)}
                      className="font-semibold underline whitespace-nowrap cursor-pointer"
                    >
                      Retry probe
                    </button>
                  </div>
                )}

                {/* Section 1: Languages & Frameworks Grid */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        {CATEGORY_ITEMS.find((c) => c.id === category)?.label || 'All Stacks'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Click a stack to select it, or double-click to apply immediately.
                      </p>
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      Showing {filteredStacks.length} of {allStacks.length}
                    </div>
                  </div>

                  {loading && !capabilities && filteredStacks.length === 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-44 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] p-5 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredStacks.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] px-6 py-14 text-center space-y-3">
                      <Terminal className="w-6 h-6 text-slate-400 mx-auto" />
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        No stacks match your current filter
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Clear your search term or switch categories to see every available technology.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredStacks.map(({ base, capability }) => {
                        const isSelected = draftStack === base.id;
                        const isBrowser = capability.verificationTier === 'browser_preview';
                        const isNative = capability.verificationTier === 'native_execute';
                        const statusText = isBrowser
                          ? 'Live browser preview'
                          : isNative
                          ? `Runs live · ${capability.binaryVersion || capability.requiredBinary}`
                          : `Export + static check · ${capability.requiredBinary || 'SDK'} locally`;

                        return (
                          <button
                            key={base.id}
                            type="button"
                            onClick={() => setDraftStack(base.id)}
                            onDoubleClick={() => handleQuickApplyStack(base.id)}
                            className={`group rounded-2xl border p-5 text-left transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer hover:-translate-y-0.5 ${
                              isSelected
                                ? 'border-[#0B57D0] bg-white dark:bg-[#0C1529] shadow-[0_0_0_1px_rgba(11,87,208,0.28)]'
                                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-white/25'
                            }`}
                          >
                            <div className="space-y-3.5">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <StackLogoBadge
                                    stackId={base.id}
                                    label={base.label}
                                    customLogoUrl={getStackLogo(base.id)}
                                    size="lg"
                                    active={isSelected}
                                    className="transition-transform duration-150 group-hover:scale-[1.03]"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-display text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white truncate">
                                      {base.label}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {base.languages.join(' · ')}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected
                                      ? 'bg-[#0B57D0] text-white'
                                      : 'border border-slate-300 dark:border-white/20 group-hover:border-[#0B57D0]/60'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3.5 h-3.5" />}
                                </span>
                              </div>

                              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                                {capability.notes}
                              </p>
                            </div>

                            <div className="pt-3 border-t border-slate-100 dark:border-white/[0.07] space-y-1.5">
                              <div
                                className={`flex items-center gap-1.5 text-[11px] font-medium ${
                                  isBrowser || isNative
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {isBrowser ? (
                                  <Globe className="w-3.5 h-3.5 shrink-0" />
                                ) : isNative ? (
                                  <Play className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{statusText}</span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                <span className="truncate">{base.defaultEntryHint}</span>
                                <span className="capitalize shrink-0 ml-2">{base.category}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Section 2: Target Database Grid */}
                <section
                  id="target-database-section"
                  className="pt-6 border-t border-slate-200 dark:border-white/10 space-y-4 scroll-mt-6"
                >
                  <div className="space-y-1">
                    <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Target Database
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pair your stack with a database engine for schema generation, migrations, queries, and ORM setup.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {(['auto', ...DATABASE_CATALOG.map((d) => d.id), 'none'] as DatabaseTargetId[]).map(
                      (dbId) => {
                        const meta = DATABASE_VISUAL_META[dbId];
                        const active = draftDatabase === dbId;

                        return (
                          <button
                            key={dbId}
                            type="button"
                            onClick={() => setDraftDatabase(dbId)}
                            className={`rounded-2xl border p-4 text-left transition-all duration-150 flex items-start gap-3.5 cursor-pointer hover:-translate-y-0.5 ${
                              active
                                ? 'border-[#0B57D0] bg-white dark:bg-[#0C1529] shadow-[0_0_0_1px_rgba(11,87,208,0.28)]'
                                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-white/25'
                            }`}
                          >
                            <DatabaseLogoBadge
                              dbId={dbId}
                              customLogoUrl={getDatabaseLogo(dbId)}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-display text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                  {meta.label}
                                </span>
                                {active && (
                                  <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {meta.subtitle}
                              </p>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </section>
              </div>
            </main>
          </div>

          {/* Sticky Bottom Selection Confirmation Bar with Live Paired Logos */}
          <footer className="px-4 sm:px-6 lg:px-8 py-3 border-t border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <StackLogoBadge
                  stackId={draftStack}
                  label={selectedStackMeta ? selectedStackMeta.label : 'Auto-Detect'}
                  customLogoUrl={getStackLogo(draftStack)}
                  size="sm"
                  active
                />
                <span className="text-slate-300 dark:text-slate-600 text-xs font-mono">+</span>
                <DatabaseLogoBadge
                  dbId={draftDatabase}
                  customLogoUrl={getDatabaseLogo(draftDatabase)}
                  size="sm"
                />
              </div>

              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {selectedStackMeta ? selectedStackMeta.label : 'Auto-Detect from Prompt'}
                  <span className="mx-1.5 text-slate-400 font-normal">·</span>
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    DB: {selectedDbMeta.label}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {selectedStackMeta
                    ? `Entry: ${selectedStackMeta.defaultEntryHint}${
                        selectedStackCapability?.binaryVersion
                          ? ` · ${selectedStackCapability.binaryVersion}`
                          : ''
                      }`
                    : 'Selvix picks the best stack & schema for your request automatically'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyAndClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Use Selection</span>
              </button>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
