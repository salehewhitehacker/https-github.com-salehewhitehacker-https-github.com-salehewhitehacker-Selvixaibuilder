import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.tsx';

interface LanguageSelectorProps {
  variant?: 'footer' | 'compact' | 'icon' | 'wide';
  className?: string;
}

interface AnchorCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  openUp: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'footer',
  className = '',
}) => {
  const { language, languageMeta, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<AnchorCoords>({ openUp: false });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = 272;

    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < 320 && spaceAbove > spaceBelow;

    const alignRight = rect.left + menuWidth > vw - 12;
    const next: AnchorCoords = { openUp };
    if (openUp) {
      next.bottom = vh - rect.top + 8;
    } else {
      next.top = rect.bottom + 8;
    }
    if (alignRight) {
      next.right = Math.max(12, vw - rect.right);
    } else {
      next.left = Math.max(12, rect.left);
    }
    setCoords(next);
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleResizeOrScroll = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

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
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          data-no-translate="true"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`Language: ${languageMeta.name} (${languageMeta.code.toUpperCase()})`}
          className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#161820] hover:bg-[#1E222E] hover:border-white/30 px-4 py-2 text-xs font-semibold text-white transition-all shadow-sm cursor-pointer ${className}`}
        >
          <Globe className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="text-sm leading-none" aria-hidden="true">
            {languageMeta.flag}
          </span>
          <span className="tracking-wide uppercase">{languageMeta.code.toUpperCase()}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {variant === 'compact' && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          data-no-translate="true"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`Language: ${languageMeta.name}`}
          className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer ${className}`}
        >
          <span className="text-sm leading-none" aria-hidden="true">
            {languageMeta.flag}
          </span>
          <span className="uppercase">{languageMeta.code.toUpperCase()}</span>
          <ChevronDown
            className={`w-3 h-3 text-slate-400 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {variant === 'icon' && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          data-no-translate="true"
          aria-expanded={open}
          aria-haspopup="listbox"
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
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          data-no-translate="true"
          aria-expanded={open}
          aria-haspopup="listbox"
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
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={dropdownRef}
                initial={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  right: coords.right,
                  width: 272,
                  maxWidth: 'calc(100vw - 24px)',
                }}
                className="z-[120] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11141C] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col"
                role="listbox"
                aria-label="Language options"
              >
                {/* Compact Search Input */}
                <div className="p-2 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={query}
                      data-no-translate-attrs="true"
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t('Search 77 languages...')}
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080B12] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0B57D0]"
                    />
                  </div>
                </div>

                {/* Single-Column Vertical Scrollable Dropdown List */}
                <div
                  className="max-h-72 overflow-y-auto py-1 divide-y divide-slate-100/70 dark:divide-white/[0.04]"
                  data-no-translate="true"
                >
                  {filteredLanguages.length === 0 ? (
                    <div className="py-6 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                      {query}
                    </div>
                  ) : (
                    filteredLanguages.map((lang) => {
                      const active = language === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelect(lang.code)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B57D0]/10 dark:bg-[#2589FF]/15 text-[#0B57D0] dark:text-white font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-base leading-none shrink-0" aria-hidden="true">
                              {lang.flag}
                            </span>
                            <div className="min-w-0 truncate">
                              <span className="truncate">{lang.name}</span>
                              {lang.nativeName !== lang.name && (
                                <span className="ml-1.5 text-[11px] text-slate-400 dark:text-slate-400 font-normal">
                                  ({lang.nativeName})
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono uppercase text-slate-400">
                              {lang.code}
                            </span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
