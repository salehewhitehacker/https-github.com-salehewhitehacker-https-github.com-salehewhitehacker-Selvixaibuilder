import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getLanguageMeta,
  isSupportedLanguageCode,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../shared/i18n/languages.ts';
import {
  getRuntimeTranslationMap,
  lookupLocalTranslation,
  saveRuntimeTranslations,
} from './dictionaries.ts';

const LANGUAGE_STORAGE_KEY = 'selvix_language_v1';

interface LanguageContextValue {
  language: string;
  languageMeta: SupportedLanguage;
  languages: SupportedLanguage[];
  setLanguage: (code: string) => void;
  t: (englishText: string) => string;
  isTranslating: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const NON_TRANSLATABLE_EXACT = new Set([
  'Selvix',
  'SELVIX',
  'Selvix AI',
  'Selvix AI Studio',
  'SELVIX AI STUDIO',
  'Gemini AI',
  'PostgreSQL',
  'Cloud SQL + RLS',
  'React & Vite',
  'M-Pesa / AzamPay',
  'Mobile Money',
  'Stripe',
  'PayPal',
  'GitHub',
  'Apple',
  'Google',
  'Resend',
  'Selvix Host',
  'Custom SSL',
  'USD',
  'NGN',
  'KES',
  'TZS',
  'GBP',
  'EUR',
  '⌘K',
]);

function readSavedLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && isSupportedLanguageCode(saved)) return saved;
  } catch {}
  return 'en';
}

function shouldSkipText(trimmed: string): boolean {
  if (!trimmed || trimmed.length < 2) return true;
  if (NON_TRANSLATABLE_EXACT.has(trimmed)) return true;
  if (/^[\d\s.,:%+$£€¥₦<>×÷•·→←▾▲▼()[\]/\-—–_|]+$/.test(trimmed)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^(https?:\/\/|\/app\/|[\w*-]+\.[a-z]{2,})(\S*)$/i.test(trimmed)) return true;
  if (trimmed.length > 260) return true;
  return false;
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      '[data-no-translate="true"], script, style, noscript, code, pre, svg, .monaco-editor, .cm-editor, [contenteditable="true"]'
    )
  ) {
    return true;
  }
  return false;
}

async function tryChromeBuiltInTranslate(
  texts: string[],
  targetLang: string
): Promise<Record<string, string>> {
  const win = window as unknown as {
    Translator?: {
      availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
      create?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<{
        translate: (input: string) => Promise<string>;
      }>;
    };
  };
  if (!win.Translator?.create) return {};
  try {
    if (win.Translator.availability) {
      const avail = await win.Translator.availability({
        sourceLanguage: 'en',
        targetLanguage: targetLang,
      });
      if (avail === 'unavailable') return {};
    }
    const translator = await win.Translator.create({
      sourceLanguage: 'en',
      targetLanguage: targetLang,
    });
    const out: Record<string, string> = {};
    for (const src of texts.slice(0, 40)) {
      try {
        const dst = await translator.translate(src);
        if (dst && typeof dst === 'string') out[src] = dst;
      } catch {}
    }
    return out;
  } catch {
    return {};
  }
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(readSavedLanguage);
  const [translationTick, setTranslationTick] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);

  const originalTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMap = useRef<
    WeakMap<Element, { placeholder?: string; title?: string; ariaLabel?: string }>
  >(new WeakMap());

  const pendingQueueRef = useRef<Set<string>>(new Set());
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const failedKeysRef = useRef<Set<string>>(new Set());
  const batchTimerRef = useRef<number | null>(null);
  const isApplyingDomRef = useRef(false);

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  const setLanguage = useCallback((code: string) => {
    const next = isSupportedLanguageCode(code) ? code : 'en';
    setLanguageState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {}
    }
  }, []);

  const t = useCallback(
    (englishText: string) => {
      if (language === 'en') return englishText;
      return lookupLocalTranslation(englishText, language) ?? englishText;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, translationTick]
  );

  // Sync <html lang="..." dir="...">
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = languageMeta.code;
    document.documentElement.dir = languageMeta.dir === 'rtl' ? 'rtl' : 'ltr';
  }, [languageMeta]);

  const flushTranslationQueue = useCallback(
    async (targetLang: string) => {
      if (targetLang === 'en' || pendingQueueRef.current.size === 0) return;

      const batch: string[] = [];
      for (const item of pendingQueueRef.current) {
        if (batch.length >= 50) break;
        const key = `${targetLang}::${item}`;
        if (!inFlightKeysRef.current.has(key) && !failedKeysRef.current.has(key)) {
          batch.push(item);
          inFlightKeysRef.current.add(key);
        }
        pendingQueueRef.current.delete(item);
      }

      if (batch.length === 0) return;

      setIsTranslating(true);
      try {
        const collected: Record<string, string> = {};

        try {
          const res = await fetch('/api/public/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetLang, texts: batch }),
          });
          if (res.ok) {
            const data = (await res.json()) as { translated?: Record<string, string> };
            if (data.translated && typeof data.translated === 'object') {
              Object.assign(collected, data.translated);
            }
          }
        } catch {}

        const missing = batch.filter((s) => !collected[s]);
        if (missing.length > 0 && typeof window !== 'undefined') {
          const chromeOut = await tryChromeBuiltInTranslate(missing, targetLang);
          Object.assign(collected, chromeOut);
        }

        if (Object.keys(collected).length > 0) {
          saveRuntimeTranslations(targetLang, collected);
          setTranslationTick((v) => v + 1);
        }

        for (const src of batch) {
          const key = `${targetLang}::${src}`;
          inFlightKeysRef.current.delete(key);
          if (!collected[src]) {
            failedKeysRef.current.add(key);
          }
        }
      } finally {
        setIsTranslating(false);
        if (pendingQueueRef.current.size > 0) {
          batchTimerRef.current = window.setTimeout(() => {
            flushTranslationQueue(targetLang);
          }, 120);
        }
      }
    },
    []
  );

  const scheduleQueueFlush = useCallback(
    (targetLang: string) => {
      if (targetLang === 'en' || pendingQueueRef.current.size === 0) return;
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
      }
      batchTimerRef.current = window.setTimeout(() => {
        batchTimerRef.current = null;
        flushTranslationQueue(targetLang);
      }, 90);
    },
    [flushTranslationQueue]
  );

  const applyTranslationsToDom = useCallback(
    (targetLang: string) => {
      if (typeof document === 'undefined' || !document.body) return;
      isApplyingDomRef.current = true;
      try {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const textNode = node as Text;
          const parentEl = textNode.parentElement;
          if (!shouldSkipElement(parentEl) && parentEl?.tagName !== 'TEXTAREA') {
            const currentVal = textNode.nodeValue ?? '';
            if (!originalTextMap.current.has(textNode)) {
              if (!currentVal.trim()) {
                node = walker.nextNode();
                continue;
              }
              originalTextMap.current.set(textNode, currentVal);
            } else if (targetLang === 'en') {
              // Restore exact English text when returning to English
              const orig = originalTextMap.current.get(textNode)!;
              if (textNode.nodeValue !== orig) {
                textNode.nodeValue = orig;
              }
              node = walker.nextNode();
              continue;
            }

            const origRaw = originalTextMap.current.get(textNode) ?? currentVal;
            const match = origRaw.match(/^(\s*)([\s\S]*?)(\s*)$/);
            const lead = match?.[1] ?? '';
            const trimmed = match?.[2] ?? origRaw.trim();
            const trail = match?.[3] ?? '';

            if (!shouldSkipText(trimmed)) {
              if (targetLang === 'en') {
                if (textNode.nodeValue !== origRaw) {
                  textNode.nodeValue = origRaw;
                }
              } else {
                const translated = lookupLocalTranslation(trimmed, targetLang);
                if (translated) {
                  const nextVal = `${lead}${translated}${trail}`;
                  if (textNode.nodeValue !== nextVal) {
                    textNode.nodeValue = nextVal;
                  }
                } else {
                  if (textNode.nodeValue !== origRaw) {
                    textNode.nodeValue = origRaw;
                  }
                  const runtimeMap = getRuntimeTranslationMap(targetLang);
                  const key = `${targetLang}::${trimmed}`;
                  if (
                    !runtimeMap[trimmed] &&
                    !inFlightKeysRef.current.has(key) &&
                    !failedKeysRef.current.has(key)
                  ) {
                    pendingQueueRef.current.add(trimmed);
                  }
                }
              }
            }
          }
          node = walker.nextNode();
        }

        // Translate placeholder, title, aria-label attributes
        const attrTargets = document.body.querySelectorAll(
          '[placeholder], [title], [aria-label]'
        );
        attrTargets.forEach((el) => {
          if (shouldSkipElement(el)) return;
          let origAttrs = originalAttrMap.current.get(el);
          if (!origAttrs) {
            origAttrs = {
              placeholder: el.getAttribute('placeholder') ?? undefined,
              title: el.getAttribute('title') ?? undefined,
              ariaLabel: el.getAttribute('aria-label') ?? undefined,
            };
            originalAttrMap.current.set(el, origAttrs);
          }

          const syncAttr = (attrName: 'placeholder' | 'title' | 'aria-label', origVal?: string) => {
            if (!origVal) return;
            const trimmed = origVal.trim();
            if (shouldSkipText(trimmed)) return;
            if (targetLang === 'en') {
              if (el.getAttribute(attrName) !== origVal) {
                el.setAttribute(attrName, origVal);
              }
              return;
            }
            const translated = lookupLocalTranslation(trimmed, targetLang);
            if (translated) {
              if (el.getAttribute(attrName) !== translated) {
                el.setAttribute(attrName, translated);
              }
            } else {
              if (el.getAttribute(attrName) !== origVal) {
                el.setAttribute(attrName, origVal);
              }
              const key = `${targetLang}::${trimmed}`;
              if (!inFlightKeysRef.current.has(key) && !failedKeysRef.current.has(key)) {
                pendingQueueRef.current.add(trimmed);
              }
            }
          };

          syncAttr('placeholder', origAttrs.placeholder);
          syncAttr('title', origAttrs.title);
          syncAttr('aria-label', origAttrs.ariaLabel);
        });
      } finally {
        isApplyingDomRef.current = false;
      }

      if (targetLang !== 'en') {
        scheduleQueueFlush(targetLang);
      }
    },
    [scheduleQueueFlush]
  );

  // Re-apply translations whenever language or resolved cache updates, and observe DOM mutations
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    pendingQueueRef.current.clear();

    const rafId = window.requestAnimationFrame(() => {
      applyTranslationsToDom(language);
    });

    let mutationTimer: number | null = null;
    const observer = new MutationObserver((mutations) => {
      if (isApplyingDomRef.current) return;
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          originalTextMap.current.set(m.target as Text, m.target.nodeValue ?? '');
        }
      }
      if (language === 'en') return;
      if (mutationTimer !== null) window.clearTimeout(mutationTimer);
      mutationTimer = window.setTimeout(() => {
        applyTranslationsToDom(language);
      }, 45);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (mutationTimer !== null) window.clearTimeout(mutationTimer);
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      observer.disconnect();
    };
  }, [language, translationTick, applyTranslationsToDom]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languageMeta,
      languages: SUPPORTED_LANGUAGES,
      setLanguage,
      t,
      isTranslating,
    }),
    [language, languageMeta, setLanguage, t, isTranslating]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
