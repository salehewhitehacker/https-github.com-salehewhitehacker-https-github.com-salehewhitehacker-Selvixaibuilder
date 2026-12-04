import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import { POPULAR_LANGUAGE_CODES } from '../../shared/i18n/languages.ts';
import { useLanguage } from '../i18n/LanguageContext.tsx';

interface LanguageSelectorProps {
  variant?: 'footer' | 'compact' | 'icon' | 'wide';
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'footer',
  className = '',
}) => {
  const { language, languageMeta, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const popularLanguages = useMemo(
    () =>
      POPULAR_LANGUAGE_CODES.map((code) => languages.find((l) => l.code === code)).filter(
        (l): l is NonNullable<typeof l> => Boolean(l)
      ),
    [languages]
  );

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.country.toLowerCase().includes(q)
    );
  }, [languages, query]);

  const handleSelect = (code: string) => {
    setLanguage(code);
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      {variant === 'footer' && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-no-translate="true"
          aria-label={`Language: ${languageMeta.name} (${languageMeta.code.toUpperCase()})`}
          className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#161820] hover:bg-[#1E222E] hover:border-white/30 px-4 py-2 text-xs font-semibold text-white transition-all shadow-sm cursor-pointer ${className}`}
        >
          <Globe className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="text-sm leading-none" aria-hidden="true">
            {languageMeta.flag}
          </span>
          <span className="tracking-wide uppercase">{languageMeta.code.toUpperCase()}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      )}

      {variant === 'compact' && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-no-translate="true"
          aria-label={`Language: ${languageMeta.name}`}
          className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer ${className}`}
        >
          <span className="text-sm leading-none" aria-hidden="true">
            {languageMeta.flag}
          </span>
          <span className="uppercase">{languageMeta.code.toUpperCase()}</span>
          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
        </button>
      )}

      {variant === 'icon' && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-no-translate="true"
          title={`${languageMeta.flag} ${languageMeta.name} (${languageMeta.code.toUpperCase()})`}
          aria-label={`Change language (${languageMeta.name})`}
          className={`inline-flex items-center justify-center gap-1 p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer ${className}`}
        >
          <span className="text-sm leading-none" aria-hidden="true">
            {languageMeta.flag}
          </span>
          <span className="text-[10px] font-bold uppercase">{languageMeta.code.toUpperCase()}</span>
        </button>
      )}

      {variant === 'wide' && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-no-translate="true"
          className={`w-full sm:w-auto inline-flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060D1E] hover:border-[#0B57D0] text-sm font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer ${className}`}
        >
          <span className="flex items-center gap-2.5">
            <span className="text-lg leading-none" aria-hidden="true">
              {languageMeta.flag}
            </span>
            <span>{languageMeta.name}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              ({languageMeta.nativeName})
            </span>
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-xs"
                onClick={() => setOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 18, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-2xl max-h-[86vh] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1222] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Language selector"
                >
                  {/* Header */}
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#0B57D0]/10 dark:bg-[#2589FF]/15 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center">
                        <Globe className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                          {t('Select language')}
                        </h3>
                        <p
                          className="text-[11px] text-slate-500 dark:text-slate-400"
                          data-no-translate="true"
                        >
                          {languageMeta.flag} {languageMeta.name} ({languageMeta.code.toUpperCase()}) · {languages.length}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                      aria-label={t('Close')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Search */}
                  <div className="px-5 py-3 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] shrink-0">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        autoFocus
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('Search 77 languages...')}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#060B16] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0B57D0]"
                      />
                    </div>

                    {/* Quick Popular Chips */}
                    {!query.trim() && (
                      <div className="mt-3 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {t('Popular languages')}
                        </div>
                        <div className="flex flex-wrap gap-1.5" data-no-translate="true">
                          {popularLanguages.map((lang) => {
                            const active = language === lang.code;
                            return (
                              <button
                                key={lang.code}
                                type="button"
                                onClick={() => handleSelect(lang.code)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                                    : 'bg-white dark:bg-[#0D1322] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#0B57D0]/60'
                                }`}
                              >
                                <span aria-hidden="true">{lang.flag}</span>
                                <span>{lang.nativeName}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Full 77 Languages Grid */}
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                      {t('All languages')} ({filteredLanguages.length})
                    </div>

                    {filteredLanguages.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400" data-no-translate="true">
                        No language matching &ldquo;{query}&rdquo;
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-no-translate="true">
                        {filteredLanguages.map((lang) => {
                          const active = language === lang.code;
                          return (
                            <button
                              key={lang.code}
                              type="button"
                              onClick={() => handleSelect(lang.code)}
                              className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#0B57D0] bg-[#0B57D0]/10 dark:bg-[#2589FF]/15 text-slate-950 dark:text-white'
                                  : 'border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-[#0B57D0]/50 hover:bg-white dark:hover:bg-white/[0.07]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-xl leading-none shrink-0" aria-hidden="true">
                                  {lang.flag}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {lang.name}{' '}
                                    <span className="text-[10px] font-mono text-slate-400">
                                      ({lang.code})
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {lang.nativeName} · {lang.country}
                                  </div>
                                </div>
                              </div>
                              {active && (
                                <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
