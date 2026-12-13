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
  'Selvix AI Builder',
  'SELVIX AI BUILDER',
  'Selvix AI Studio',
  'SELVIX AI STUDIO',
  'Gemini AI',
  'PostgreSQL',
  'Cloud SQL + RLS',
  'React & Vite',
  'M-Pesa / AzamPay',
  'Mobile Money',
  'M-Pesa',
  'Mixx by Yas',
  'Airtel Money',
  'HaloPesa',
  'Stripe',
  'PayPal',
  'AzamPay',
  'Selcom',
  'GitHub',
  'Apple',
  'Google',
  'Resend',
  'Selvix Host',
  'Custom SSL',
  'PayBridge Regional Studio',
  'Kilimanjaro Commerce',
  'Dar & Nairobi Ops Collective',
  'Nuru Health Clinics',
  'USD',
  'NGN',
  'KES',
  'TZS',
  'UGX',
  'GBP',
  'EUR',
  '⌘K',
]);

function mapToGoogleTranslateCode(code: string): string {
  switch (code) {
    case 'zh':
      return 'zh-CN';
    case 'fil':
      return 'tl';
    case 'he':
      return 'iw';
    case 'no':
      return 'no';
    default:
      return code;
  }
}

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
  if (trimmed.length > 600) return true;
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

async function fetchSingleGtx(text: string, tl: string): Promise<string | null> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      tl
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const joined = (data[0] as unknown[])
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return joined || null;
  } catch {
    return null;
  }
}

/**
 * Browser-side fallback using Google Translate public GTX endpoint (runs from the
 * visitor's own browser IP so all 77 languages translate seamlessly even if no
 * server Gemini API key is configured).
 */
async function tryClientGoogleTranslate(
  texts: string[],
  targetLang: string
): Promise<Record<string, string>> {
  const tl = mapToGoogleTranslateCode(targetLang);
  const out: Record<string, string> = {};
  if (texts.length === 0) return out;

  // Batch up to 10 short items using newline delimiter; fall back to individual fetches if needed
  const CHUNK_SIZE = 10;
  for (let i = 0; i < texts.length; i += CHUNK_SIZE) {
    const chunk = texts.slice(i, i + CHUNK_SIZE);
    const hasNewline = chunk.some((s) => s.includes('\n'));
    if (chunk.length > 1 && !hasNewline) {
      const payload = chunk.join(`\n`);
      const translatedBlock = await fetchSingleGtx(payload, tl);
      if (translatedBlock) {
        const lines = translatedBlock.split('\n').map((l) => l.trim());
        if (lines.length === chunk.length && lines.every((l) => l.length > 0)) {
          chunk.forEach((src, idx) => {
            out[src] = lines[idx];
          });
          continue;
        }
      }
    }

    // Individual parallel fallback for small chunk or multiline blocks
    const results = await Promise.all(chunk.map((src) => fetchSingleGtx(src, tl)));
    chunk.forEach((src, idx) => {
      const val = results[idx];
      if (val) out[src] = val;
    });
  }

  return out;
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(readSavedLanguage);
  const [translationTick, setTranslationTick] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);

  const originalTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
  const lastAppliedTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMap = useRef<
    WeakMap<
      Element,
      {
        placeholder?: string;
        lastAppliedPlaceholder?: string;
        title?: string;
        lastAppliedTitle?: string;
        ariaLabel?: string;
        lastAppliedAriaLabel?: string;
      }
    >
  >(new WeakMap());

  const pendingQueueRef = useRef<Set<string>>(new Set());
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const failedKeysRef = useRef<Set<string>>(new Set());
  const batchTimerRef = useRef<number | null>(null);
  const isApplyingDomRef = useRef(false);
  const activeLangRef = useRef<string>(language);
  const langGenRef = useRef<number>(0);

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  const flushTranslationQueue = useCallback(async (targetLang: string, gen: number) => {
    if (
      targetLang === 'en' ||
      pendingQueueRef.current.size === 0 ||
      activeLangRef.current !== targetLang ||
      langGenRef.current !== gen
    ) {
      return;
    }

    const batch: string[] = [];
    for (const item of pendingQueueRef.current) {
      if (batch.length >= 40) break;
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

      // Tier 1: Server cache / Gemini AI batch endpoint (when configured)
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

      if (activeLangRef.current !== targetLang || langGenRef.current !== gen) {
        for (const src of batch) {
          inFlightKeysRef.current.delete(`${targetLang}::${src}`);
        }
        return;
      }

      // Tier 2: Chrome on-device Translator API
      let missing = batch.filter((s) => !collected[s]);
      if (missing.length > 0 && typeof window !== 'undefined') {
        const chromeOut = await tryChromeBuiltInTranslate(missing, targetLang);
        Object.assign(collected, chromeOut);
      }

      if (activeLangRef.current !== targetLang || langGenRef.current !== gen) {
        for (const src of batch) {
          inFlightKeysRef.current.delete(`${targetLang}::${src}`);
        }
        return;
      }

      // Tier 3: Client-side Google Translate GTX fallback for any remaining strings
      missing = batch.filter((s) => !collected[s]);
      if (missing.length > 0 && typeof window !== 'undefined') {
        const gtxOut = await tryClientGoogleTranslate(missing, targetLang);
        Object.assign(collected, gtxOut);
      }

      if (Object.keys(collected).length > 0) {
        saveRuntimeTranslations(targetLang, collected);
        if (activeLangRef.current === targetLang && langGenRef.current === gen) {
          setTranslationTick((v) => v + 1);
        }
      }

      for (const src of batch) {
        const key = `${targetLang}::${src}`;
        inFlightKeysRef.current.delete(key);
        if (!collected[src]) {
          failedKeysRef.current.add(key);
        }
      }
    } finally {
      if (activeLangRef.current === targetLang && langGenRef.current === gen) {
        setIsTranslating(false);
        if (pendingQueueRef.current.size > 0 && batchTimerRef.current === null) {
          batchTimerRef.current = window.setTimeout(() => {
            batchTimerRef.current = null;
            flushTranslationQueue(targetLang, gen);
          }, 120);
        }
      } else {
        setIsTranslating(false);
      }
    }
  }, []);

  const scheduleQueueFlush = useCallback(
    (targetLang: string) => {
      if (typeof window === 'undefined') return;
      if (targetLang === 'en' || pendingQueueRef.current.size === 0) return;
      if (activeLangRef.current !== targetLang) return;
      if (batchTimerRef.current !== null) return;
      const gen = langGenRef.current;
      batchTimerRef.current = window.setTimeout(() => {
        batchTimerRef.current = null;
        flushTranslationQueue(targetLang, gen);
      }, 90);
    },
    [flushTranslationQueue]
  );

  const setLanguage = useCallback((code: string) => {
    const next = isSupportedLanguageCode(code) ? code : 'en';
    activeLangRef.current = next;
    langGenRef.current += 1;
    pendingQueueRef.current.clear();
    failedKeysRef.current.clear();
    if (typeof window !== 'undefined' && batchTimerRef.current !== null) {
      window.clearTimeout(batchTimerRef.current);
      batchTimerRef.current = null;
    }
    setIsTranslating(false);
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
      const hit = lookupLocalTranslation(englishText, language);
      if (hit) return hit;

      const trimmed = englishText.trim();
      if (!shouldSkipText(trimmed)) {
        const key = `${language}::${trimmed}`;
        if (!inFlightKeysRef.current.has(key) && !failedKeysRef.current.has(key)) {
          pendingQueueRef.current.add(trimmed);
          scheduleQueueFlush(language);
        }
      }
      return englishText;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, translationTick, scheduleQueueFlush]
  );

  // Sync <html lang="..." dir="...">
  useEffect(() => {
    activeLangRef.current = language;
    if (typeof document === 'undefined') return;
    document.documentElement.lang = languageMeta.code;
    document.documentElement.dir = languageMeta.dir === 'rtl' ? 'rtl' : 'ltr';
  }, [language, languageMeta]);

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
            const lastApplied = lastAppliedTextMap.current.get(textNode);

            // Capture initial English source or detect React-updated dynamic text content
            if (!originalTextMap.current.has(textNode)) {
              if (!currentVal.trim()) {
                node = walker.nextNode();
                continue;
              }
              originalTextMap.current.set(textNode, currentVal);
            } else if (lastApplied !== undefined && currentVal !== lastApplied) {
              // React changed this text node dynamically since we last touched it
              originalTextMap.current.set(textNode, currentVal);
            }

            const origRaw = originalTextMap.current.get(textNode) ?? currentVal;
            const match = origRaw.match(/^(\s*)([\s\S]*?)(\s*)$/);
            const lead = match?.[1] ?? '';
            const trimmed = match?.[2] ?? origRaw.trim();
            const trail = match?.[3] ?? '';

            if (targetLang === 'en') {
              if (textNode.nodeValue !== origRaw) {
                textNode.nodeValue = origRaw;
              }
              lastAppliedTextMap.current.set(textNode, origRaw);
            } else if (!shouldSkipText(trimmed)) {
              const translated = lookupLocalTranslation(trimmed, targetLang);
              if (translated) {
                const nextVal = `${lead}${translated}${trail}`;
                if (textNode.nodeValue !== nextVal) {
                  textNode.nodeValue = nextVal;
                }
                lastAppliedTextMap.current.set(textNode, nextVal);
              } else {
                if (textNode.nodeValue !== origRaw) {
                  textNode.nodeValue = origRaw;
                }
                lastAppliedTextMap.current.set(textNode, origRaw);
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
          node = walker.nextNode();
        }

        // Translate placeholder, title, aria-label attributes (skipping elements marked data-no-translate-attrs)
        const attrTargets = document.body.querySelectorAll(
          '[placeholder], [title], [aria-label]'
        );
        attrTargets.forEach((el) => {
          if (shouldSkipElement(el)) return;
          const skipPlaceholder = el.hasAttribute('data-no-translate-attrs');
          let rec = originalAttrMap.current.get(el);
          if (!rec) {
            rec = {
              placeholder: el.getAttribute('placeholder') ?? undefined,
              title: el.getAttribute('title') ?? undefined,
              ariaLabel: el.getAttribute('aria-label') ?? undefined,
            };
            originalAttrMap.current.set(el, rec);
          }

          const syncAttr = (
            attrName: 'placeholder' | 'title' | 'aria-label',
            srcKey: 'placeholder' | 'title' | 'ariaLabel',
            lastKey: 'lastAppliedPlaceholder' | 'lastAppliedTitle' | 'lastAppliedAriaLabel'
          ) => {
            if (attrName === 'placeholder' && skipPlaceholder) return;
            const currentAttr = el.getAttribute(attrName) ?? undefined;
            if (rec![lastKey] !== undefined && currentAttr !== rec![lastKey]) {
              rec![srcKey] = currentAttr;
            }
            const origVal = rec![srcKey];
            if (!origVal) return;
            const trimmed = origVal.trim();
            if (shouldSkipText(trimmed)) return;

            if (targetLang === 'en') {
              if (el.getAttribute(attrName) !== origVal) {
                el.setAttribute(attrName, origVal);
              }
              rec![lastKey] = origVal;
              return;
            }
            const translated = lookupLocalTranslation(trimmed, targetLang);
            if (translated) {
              if (el.getAttribute(attrName) !== translated) {
                el.setAttribute(attrName, translated);
              }
              rec![lastKey] = translated;
            } else {
              if (el.getAttribute(attrName) !== origVal) {
                el.setAttribute(attrName, origVal);
              }
              rec![lastKey] = origVal;
              const key = `${targetLang}::${trimmed}`;
              if (!inFlightKeysRef.current.has(key) && !failedKeysRef.current.has(key)) {
                pendingQueueRef.current.add(trimmed);
              }
            }
          };

          syncAttr('placeholder', 'placeholder', 'lastAppliedPlaceholder');
          syncAttr('title', 'title', 'lastAppliedTitle');
          syncAttr('aria-label', 'ariaLabel', 'lastAppliedAriaLabel');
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
