import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Link2,
  Loader2,
  RotateCcw,
  Search,
  Server,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DATABASE_CATALOG,
  STACK_CATALOG,
} from '../../../shared/runtime/stackCatalog.ts';
import type {
  DatabaseTargetId,
  ProjectStackId,
  StackStudioLogosConfigDTO,
} from '../../../shared/types/models.ts';
import {
  fetchAdminStackLogos,
  resetAdminStackLogosApi,
  saveAdminStackLogosApi,
} from '../../services/adminApi.ts';
import { broadcastStackLogosUpdated } from '../../hooks/useStackStudioLogos.ts';
import {
  DATABASE_VISUAL_META,
  DatabaseLogoBadge,
  StackLogoBadge,
} from '../StackLogoBadge.tsx';

interface AdminStackLogosPanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
  onSaved?: () => void;
}

type AdminLogoSectionFilter =
  | 'all'
  | 'auto'
  | 'frontend'
  | 'backend'
  | 'mobile'
  | 'systems'
  | 'database'
  | 'db-targets';

type LogoStatusFilter = 'all' | 'custom' | 'default';

const SECTION_FILTERS: Array<{
  id: AdminLogoSectionFilter;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Stacks', icon: Cpu },
  { id: 'auto', label: 'Auto-Detect', icon: Sparkles },
  { id: 'frontend', label: 'Frontend', icon: Globe },
  { id: 'backend', label: 'Backend & APIs', icon: Server },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
  { id: 'systems', label: 'C / C++', icon: Cpu },
  { id: 'database', label: 'SQL & DB', icon: Database },
  { id: 'db-targets', label: 'Target Databases', icon: Database },
];

function compressStackLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      if (file.size > 200 * 1024) {
        reject(new Error('SVG logo file must be under 200 KB.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (
          /<script/i.test(text) ||
          /<foreignObject/i.test(text) ||
          /javascript:/i.test(text) ||
          /\son[a-z]+\s*=/i.test(text)
        ) {
          reject(new Error('SVG contains unsupported active script content.'));
          return;
        }
        const bytes = new TextEncoder().encode(text);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        resolve(`data:image/svg+xml;base64,${btoa(binary)}`);
      };
      reader.onerror = () => reject(new Error('Could not read SVG logo file.'));
      reader.readAsText(file);
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Only PNG, JPG, WEBP, or SVG logos are allowed.'));
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      reject(new Error('Logo file must be under 3 MB.'));
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function mapsEqual(a: Record<string, string>, b: Record<string, string>): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let diff = 0;
  for (const key of keys) {
    if ((a[key] || '').trim() !== (b[key] || '').trim()) diff += 1;
  }
  return diff;
}

function stripEmpty(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) {
    const trimmed = v.trim();
    if (trimmed) out[k] = trimmed;
  }
  return out;
}

export const AdminStackLogosPanel: React.FC<AdminStackLogosPanelProps> = ({
  token,
  canEdit,
  onNotify,
  onSaved,
}) => {
  const [savedConfig, setSavedConfig] = useState<StackStudioLogosConfigDTO>({
    stackLogos: {},
    databaseLogos: {},
    updatedBy: null,
    updatedAt: null,
  });
  const [draftStackLogos, setDraftStackLogos] = useState<Record<string, string>>({});
  const [draftDatabaseLogos, setDraftDatabaseLogos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [section, setSection] = useState<AdminLogoSectionFilter>('all');
  const [statusFilter, setStatusFilter] = useState<LogoStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [previewKey, setPreviewKey] = useState<{ kind: 'stack' | 'db'; id: string }>({
    kind: 'stack',
    id: 'react-vite',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const cfg = await fetchAdminStackLogos(token);
      setSavedConfig(cfg);
      setDraftStackLogos(cfg.stackLogos || {});
      setDraftDatabaseLogos(cfg.databaseLogos || {});
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load Stack Studio logos.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allStackItems = useMemo(() => {
    return [
      {
        id: 'auto' as ProjectStackId,
        label: 'Auto-Detect from Prompt',
        shortLabel: 'Auto',
        category: 'auto' as const,
        languages: ['Natural Language', 'English', 'Swahili'],
        entryHint: 'Automatic selection',
      },
      ...STACK_CATALOG.map((s) => ({
        id: s.id as ProjectStackId,
        label: s.label,
        shortLabel: s.shortLabel,
        category: s.category,
        languages: s.languages,
        entryHint: s.defaultEntryHint,
      })),
    ];
  }, []);

  const allDbItems = useMemo(() => {
    const ids: DatabaseTargetId[] = [
      'auto',
      ...DATABASE_CATALOG.map((d) => d.id),
      'none',
    ];
    return ids.map((id) => ({
      id,
      label: DATABASE_VISUAL_META[id].label,
      subtitle: DATABASE_VISUAL_META[id].subtitle,
    }));
  }, []);

  const sectionCounts = useMemo(() => {
    const counts: Record<AdminLogoSectionFilter, number> = {
      all: allStackItems.length,
      auto: 1,
      frontend: 0,
      backend: 0,
      mobile: 0,
      systems: 0,
      database: 0,
      'db-targets': allDbItems.length,
    };
    for (const s of STACK_CATALOG) {
      counts[s.category] += 1;
    }
    return counts;
  }, [allStackItems.length, allDbItems.length]);

  const customStackCount = useMemo(
    () => Object.values(draftStackLogos).filter((v) => v && v.trim()).length,
    [draftStackLogos]
  );

  const customDbCount = useMemo(
    () => Object.values(draftDatabaseLogos).filter((v) => v && v.trim()).length,
    [draftDatabaseLogos]
  );

  const dirtyCount = useMemo(
    () =>
      mapsEqual(savedConfig.stackLogos, draftStackLogos) +
      mapsEqual(savedConfig.databaseLogos, draftDatabaseLogos),
    [savedConfig.stackLogos, savedConfig.databaseLogos, draftStackLogos, draftDatabaseLogos]
  );

  const visibleStacks = useMemo(() => {
    if (section === 'db-targets') return [];
    const q = search.trim().toLowerCase();
    return allStackItems.filter((item) => {
      if (section !== 'all' && item.category !== section) return false;
      const hasCustom = Boolean((draftStackLogos[item.id] || '').trim());
      if (statusFilter === 'custom' && !hasCustom) return false;
      if (statusFilter === 'default' && hasCustom) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.languages.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [allStackItems, section, statusFilter, search, draftStackLogos]);

  const visibleDatabases = useMemo(() => {
    if (section !== 'all' && section !== 'db-targets') return [];
    const q = search.trim().toLowerCase();
    return allDbItems.filter((item) => {
      const hasCustom = Boolean((draftDatabaseLogos[item.id] || '').trim());
      if (statusFilter === 'custom' && !hasCustom) return false;
      if (statusFilter === 'default' && hasCustom) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
      );
    });
  }, [allDbItems, section, statusFilter, search, draftDatabaseLogos]);

  const setStackLogo = (stackId: string, url: string) => {
    setDraftStackLogos((prev) => ({ ...prev, [stackId]: url }));
    setPreviewKey({ kind: 'stack', id: stackId });
  };

  const setDatabaseLogo = (dbId: string, url: string) => {
    setDraftDatabaseLogos((prev) => ({ ...prev, [dbId]: url }));
    setPreviewKey({ kind: 'db', id: dbId });
  };

  const handleUploadStackLogo = async (stackId: string, file: File) => {
    try {
      const dataUrl = await compressStackLogoFile(file);
      setStackLogo(stackId, dataUrl);
      onNotify('ok', `Logo ready for ${stackId}. Click "Save & Publish Logos" to make it live for users.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleUploadDbLogo = async (dbId: string, file: File) => {
    try {
      const dataUrl = await compressStackLogoFile(file);
      setDatabaseLogo(dbId, dataUrl);
      onNotify('ok', `Logo ready for ${DATABASE_VISUAL_META[dbId as DatabaseTargetId]?.label || dbId}. Click "Save & Publish Logos" to go live.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const saved = await saveAdminStackLogosApi(token, {
        stackLogos: stripEmpty(draftStackLogos),
        databaseLogos: stripEmpty(draftDatabaseLogos),
      });
      setSavedConfig(saved);
      setDraftStackLogos(saved.stackLogos || {});
      setDraftDatabaseLogos(saved.databaseLogos || {});
      broadcastStackLogosUpdated(saved);
      onSaved?.();
      onNotify(
        'ok',
        `Published ${Object.keys(saved.stackLogos).length} stack logos and ${Object.keys(saved.databaseLogos).length} database logos live.`
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to save Stack Studio logos.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraftStackLogos(savedConfig.stackLogos || {});
    setDraftDatabaseLogos(savedConfig.databaseLogos || {});
  };

  const handleResetAll = async () => {
    if (!canEdit) return;
    setResetting(true);
    try {
      const cleared = await resetAdminStackLogosApi(token);
      setSavedConfig(cleared);
      setDraftStackLogos({});
      setDraftDatabaseLogos({});
      setConfirmResetAll(false);
      broadcastStackLogosUpdated(cleared);
      onSaved?.();
      onNotify('ok', 'All Stack Studio logos reset to default monograms.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to reset logos.');
    } finally {
      setResetting(false);
    }
  };

  const previewStack =
    previewKey.kind === 'stack'
      ? allStackItems.find((s) => s.id === previewKey.id) ?? allStackItems[1]
      : allStackItems[1];
  const previewDb =
    previewKey.kind === 'db'
      ? allDbItems.find((d) => d.id === previewKey.id) ?? allDbItems[1]
      : allDbItems[1];

  return (
    <div className="max-w-7xl space-y-6 pb-24">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            All Stacks &amp; Database Logos (Use Selection)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Upload PNG, WEBP, JPG, or SVG logos (or paste an HTTPS image URL) for every stack in the user-facing full-screen Stack Studio, Auto-Detect, and Target Databases. Changes appear immediately across the composer and Stack Studio once published.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{allStackItems.length} stack slots</span>
            <span aria-hidden="true">·</span>
            <span>{allDbItems.length} database targets</span>
            <span aria-hidden="true">·</span>
            <span>{customStackCount + customDbCount} custom logos set</span>
            {savedConfig.updatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Updated {new Date(savedConfig.updatedAt).toLocaleString()}</span>
              </>
            )}
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!confirmResetAll ? (
              <button
                type="button"
                disabled={resetting || (customStackCount === 0 && customDbCount === 0)}
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Confirm Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={saving || dirtyCount === 0}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-45 transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{dirtyCount > 0 ? `Save & Publish (${dirtyCount})` : 'Published'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Live User-Facing Preview Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-[#080E1C] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 space-y-2">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Live User Preview
          </div>
          <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
            How users see your logo inside Stack Studio
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Click any stack or database card below to preview its logo in the prompt composer trigger and full-screen selection grid.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-slate-100">
              {previewKey.kind === 'stack' ? (
                <StackLogoBadge
                  stackId={previewStack.id}
                  label={previewStack.label}
                  customLogoUrl={draftStackLogos[previewStack.id]}
                  size="xs"
                />
              ) : (
                <DatabaseLogoBadge
                  dbId={previewDb.id}
                  customLogoUrl={draftDatabaseLogos[previewDb.id]}
                  size="xs"
                />
              )}
              <span>
                {previewKey.kind === 'stack' ? previewStack.shortLabel : `DB: ${previewDb.label}`}
              </span>
            </span>
          </div>
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Preview Stack Card */}
          <div className="rounded-2xl border border-[#0B57D0] bg-white dark:bg-[#0D1526] p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <StackLogoBadge
                  stackId={previewStack.id}
                  label={previewStack.label}
                  customLogoUrl={draftStackLogos[previewStack.id]}
                  size="lg"
                  active
                />
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {previewStack.label}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {previewStack.languages.join(' · ')}
                  </div>
                </div>
              </div>
              <span className="w-5 h-5 rounded-full bg-[#0B57D0] text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" />
              </span>
            </div>
            <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              <span className="truncate">{previewStack.entryHint}</span>
              <span className="capitalize shrink-0">{previewStack.category}</span>
            </div>
          </div>

          {/* Preview Database Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] p-4 flex items-center gap-3.5">
            <DatabaseLogoBadge
              dbId={previewDb.id}
              customLogoUrl={draftDatabaseLogos[previewDb.id]}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {previewDb.label}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                {previewDb.subtitle}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Controls: Search, Category Filters, Status Filter */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Python, React, Rust, Laravel, PostgreSQL..."
              className="w-full pl-9 pr-9 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30 focus:border-[#0B57D0]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'custom', label: 'Custom logo' },
                { id: 'default', label: 'Default' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === opt.id
                    ? 'bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {SECTION_FILTERS.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B57D0] text-white'
                    : 'bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                  {sectionCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading / Error */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-44 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] animate-pulse"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="font-semibold underline whitespace-nowrap cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Stacks Grid */}
          {visibleStacks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  All Stacks
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {visibleStacks.length} shown
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {visibleStacks.map((item) => {
                  const currentUrl = draftStackLogos[item.id] || '';
                  const savedUrl = savedConfig.stackLogos[item.id] || '';
                  const isDirty = currentUrl.trim() !== savedUrl.trim();
                  const isCustom = Boolean(currentUrl.trim());
                  const isPreviewed = previewKey.kind === 'stack' && previewKey.id === item.id;

                  return (
                    <div
                      key={item.id}
                      onClick={() => setPreviewKey({ kind: 'stack', id: item.id })}
                      className={`rounded-2xl border p-4 bg-white dark:bg-[#0D1322] transition-colors space-y-4 ${
                        isPreviewed
                          ? 'border-[#0B57D0]'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <StackLogoBadge
                          stackId={item.id}
                          label={item.label}
                          customLogoUrl={currentUrl}
                          size="xl"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {item.id} · {item.category}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <span
                              className={
                                isCustom
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-slate-400 dark:text-slate-500'
                              }
                            >
                              {isCustom ? 'Custom logo' : 'Default monogram'}
                            </span>
                            {isDirty && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Unsaved
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5" onClick={(e) => e.stopPropagation()}>
                        <div className="relative">
                          <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={currentUrl.startsWith('data:') ? '' : currentUrl}
                            disabled={!canEdit}
                            onChange={(e) => setStackLogo(item.id, e.target.value)}
                            placeholder={
                              currentUrl.startsWith('data:')
                                ? 'Uploaded image active (paste URL to replace)'
                                : 'Paste https:// logo URL...'
                            }
                            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30 disabled:opacity-50"
                          />
                        </div>

                        {canEdit && (
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{isCustom ? 'Replace Logo' : 'Upload Logo'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) void handleUploadStackLogo(item.id, file);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>

                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => setStackLogo(item.id, '')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Target Databases Grid */}
          {visibleDatabases.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Target Databases
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {visibleDatabases.length} shown
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {visibleDatabases.map((db) => {
                  const currentUrl = draftDatabaseLogos[db.id] || '';
                  const savedUrl = savedConfig.databaseLogos[db.id] || '';
                  const isDirty = currentUrl.trim() !== savedUrl.trim();
                  const isCustom = Boolean(currentUrl.trim());
                  const isPreviewed = previewKey.kind === 'db' && previewKey.id === db.id;

                  return (
                    <div
                      key={db.id}
                      onClick={() => setPreviewKey({ kind: 'db', id: db.id })}
                      className={`rounded-2xl border p-4 bg-white dark:bg-[#0D1322] transition-colors space-y-3.5 ${
                        isPreviewed
                          ? 'border-[#0B57D0]'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <DatabaseLogoBadge
                          dbId={db.id}
                          customLogoUrl={currentUrl}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                            {db.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {isCustom ? 'Custom logo' : 'Default'}
                            {isDirty ? ' · Unsaved' : ''}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={currentUrl.startsWith('data:') ? '' : currentUrl}
                          disabled={!canEdit}
                          onChange={(e) => setDatabaseLogo(db.id, e.target.value)}
                          placeholder={
                            currentUrl.startsWith('data:')
                              ? 'Uploaded image active'
                              : 'https:// logo URL...'
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30 disabled:opacity-50"
                        />

                        {canEdit && (
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap">
                              <Upload className="w-3 h-3" />
                              <span>{isCustom ? 'Replace' : 'Upload'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) void handleUploadDbLogo(db.id, file);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>

                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => setDatabaseLogo(db.id, '')}
                                className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {visibleStacks.length === 0 && visibleDatabases.length === 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-10 text-center space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                No stacks match your filter
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSection('all');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          )}
        </>
      )}

      {/* Sticky Unsaved Changes Bar */}
      {canEdit && dirtyCount > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1221] shadow-lg px-4 py-3 flex items-center justify-between gap-4">
          <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
            {dirtyCount} unsaved logo {dirtyCount === 1 ? 'change' : 'changes'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Save &amp; Publish Logos</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
