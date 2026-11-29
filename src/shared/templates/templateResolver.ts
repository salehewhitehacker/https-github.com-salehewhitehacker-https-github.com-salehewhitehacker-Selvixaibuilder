import { STARTER_TEMPLATES } from './starterTemplates.ts';
import type {
  GeneratedFile,
  PlatformTemplateSummary,
  TemplateDefinition,
} from '../types/models.ts';

const STARTER_BY_ID = new Map(STARTER_TEMPLATES.map((tpl) => [tpl.id, tpl]));

export function buildCustomTemplateFiles(params: {
  name: string;
  category: string;
  tagline: string;
  description: string;
  appCode?: string;
}): Record<string, GeneratedFile> {
  const now = new Date().toISOString();
  const safeTitle = params.name.trim() || 'Selvix Starter App';
  const safeTagline = params.tagline.trim() || 'Modern web application ready to customize.';
  const safeDescription =
    params.description.trim() ||
    'Built with Selvix AI Builder — edit layouts, colors, and features anytime.';
  const safeCategory = params.category.trim() || 'Custom';

  const defaultAppCode = `import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, Sparkles } from 'lucide-react';

export default function App() {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-bold text-lg text-[#0B1F4A]">
            <Layers className="w-5 h-5 text-orange-600" />
            <span>${safeTitle.replace(/[`$\\]/g, '')}</span>
          </div>
          <a
            href="#start"
            className="px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Get Started
          </a>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-16 space-y-16">
        <section className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-orange-600">
            <Sparkles className="w-3.5 h-3.5" />
            ${safeCategory.replace(/[`$\\]/g, '')}
          </span>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900">
            ${safeTagline.replace(/[`$\\]/g, '')}
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            ${safeDescription.replace(/[`$\\]/g, '')}
          </p>
          <div id="start" className="pt-2">
            {submitted ? (
              <div className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Thank you! We received your request for ${safeTitle.replace(/[`$\\]/g, '')}.</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-wrap gap-3 max-w-md">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address..."
                  className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
`;

  const cssCode = `body {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
`;

  return {
    'src/index.css': {
      path: 'src/index.css',
      content: cssCode,
      language: 'css',
      updatedAt: now,
    },
    'src/App.tsx': {
      path: 'src/App.tsx',
      content: (params.appCode && params.appCode.trim()) || defaultAppCode,
      language: 'tsx',
      updatedAt: now,
    },
  };
}

export function resolveCatalogTemplates(
  templatesCatalog: PlatformTemplateSummary[] | null | undefined,
  includeInactive = false
): Array<TemplateDefinition & { isActive: boolean }> {
  if (templatesCatalog === null || templatesCatalog === undefined) {
    return STARTER_TEMPLATES.map((tpl) => ({ ...tpl, isActive: true }));
  }

  return templatesCatalog
    .filter((item) => includeInactive || item.isActive !== false)
    .map((item) => {
      const starter = STARTER_BY_ID.get(item.id);
      const files =
        item.files && Object.keys(item.files).length > 0
          ? item.files
          : starter?.files ??
            buildCustomTemplateFiles({
              name: item.name,
              category: item.category,
              tagline: item.tagline,
              description: item.description,
            });

      return {
        id: item.id,
        name: item.name,
        category: item.category,
        tagline: item.tagline,
        description: item.description,
        targetUseCase: item.targetUseCase,
        previewImage: item.previewImage,
        files,
        isActive: item.isActive,
      };
    });
}
