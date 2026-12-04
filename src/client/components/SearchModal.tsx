import React, { useEffect, useMemo, useState } from 'react';
import { FolderKanban, LayoutTemplate, Search, X } from 'lucide-react';
import { resolveCatalogTemplates } from '../../shared/templates/templateResolver.ts';
import type {
  PlatformTemplateSummary,
  Project,
  TemplateDefinition,
} from '../../shared/types/models.ts';

interface SearchModalProps {
  open: boolean;
  projects: Project[];
  templatesCatalog?: PlatformTemplateSummary[] | null;
  templatesAvailable?: boolean;
  onSelectProject: (projectId: string) => void;
  onSelectTemplate: (template: TemplateDefinition) => void;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  projects,
  templatesCatalog,
  templatesAvailable = false,
  onSelectProject,
  onSelectTemplate,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const matchedProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [projects, query]);

  const resolvedTemplates = useMemo(
    () => resolveCatalogTemplates(templatesCatalog),
    [templatesCatalog]
  );

  const matchedTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resolvedTemplates.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q)
    );
  }, [resolvedTemplates, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1324] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-white/10">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              templatesAvailable
                ? 'Search your projects or starter templates...'
                : 'Search your projects...'
            }
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-slate-400">Projects</div>
            {matchedProjects.length === 0 ? (
              <div className="px-2 py-3 text-xs text-slate-500">No matching projects.</div>
            ) : (
              matchedProjects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onSelectProject(p.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FolderKanban className="w-4 h-4 text-blue-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {p.description}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {Object.keys(p.files).length} files
                  </span>
                </button>
              ))
            )}
          </div>

          {templatesAvailable && resolvedTemplates.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400">Starter Templates</div>
              {matchedTemplates.length === 0 ? (
                <div className="px-2 py-3 text-xs text-slate-500">No matching templates.</div>
              ) : (
                matchedTemplates.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      onSelectTemplate(t);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <LayoutTemplate className="w-4 h-4 text-orange-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {t.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {t.tagline}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-orange-500 shrink-0">Use</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
