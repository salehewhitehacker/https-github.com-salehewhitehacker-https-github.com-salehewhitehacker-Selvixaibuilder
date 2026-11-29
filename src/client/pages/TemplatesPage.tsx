import React, { useMemo, useState } from 'react';
import { ArrowRight, FileCode2, LayoutTemplate, Menu } from 'lucide-react';
import { resolveCatalogTemplates } from '../../shared/templates/templateResolver.ts';
import type {
  PlatformTemplateSummary,
  TemplateDefinition,
} from '../../shared/types/models.ts';

interface TemplatesPageProps {
  templatesCatalog?: PlatformTemplateSummary[] | null;
  onUseTemplate: (template: TemplateDefinition) => void;
  onOpenMobileMenu: () => void;
}

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  templatesCatalog,
  onUseTemplate,
  onOpenMobileMenu,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const mergedTemplates = useMemo(
    () => resolveCatalogTemplates(templatesCatalog),
    [templatesCatalog]
  );

  const categories = ['All', ...Array.from(new Set(mergedTemplates.map((t) => t.category)))];

  const visible = mergedTemplates.filter(
    (t) => selectedCategory === 'All' || t.category === selectedCategory
  );

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#05070D]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Starter Templates
          </h1>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Editable React + TypeScript scaffolds
        </span>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-200/70 dark:bg-[#0D1322] p-1 rounded-lg border border-slate-200 dark:border-white/10 w-fit">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-12 text-center space-y-2">
            <LayoutTemplate className="w-8 h-8 mx-auto text-slate-400" />
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              No starter templates published right now
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Start a new custom project with Selvix AI from the Home dashboard.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visible.map((tpl) => (
              <div
                key={tpl.id}
                className="group rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden flex flex-col justify-between hover:border-orange-500/60 transition-colors"
              >
                <div>
                  <div className="aspect-video w-full bg-gradient-to-br from-slate-200 to-slate-100 dark:from-[#081026] dark:to-[#13295E] border-b border-slate-200 dark:border-white/10 overflow-hidden">
                    {tpl.previewImage ? (
                      <img
                        src={tpl.previewImage}
                        alt={`${tpl.name} preview`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <LayoutTemplate className="w-8 h-8" />
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      {tpl.category}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tpl.name}</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tpl.description}
                    </p>
                    <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Best for: {tpl.targetUseCase}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-4 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <FileCode2 className="w-3.5 h-3.5" />
                    {Object.keys(tpl.files).length} files
                  </span>

                  <button
                    onClick={() => onUseTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>Use Template</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
