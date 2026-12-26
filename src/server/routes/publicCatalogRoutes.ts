import { Router } from 'express';
import { Type } from '@google/genai';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import { getLanguageMeta, isSupportedLanguageCode } from '../../shared/i18n/languages.ts';
import { computeSeasonalThemeStatus } from '../../shared/config/seasonalThemes.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import {
  getEffectiveGeminiRuntimeConfig,
  getPublicCatalog,
} from '../services/admin/platformCatalogService.ts';
import { createGeminiClientWithKey } from '../services/ai/geminiClient.ts';
import { getPublicLegalDocuments } from '../services/admin/legalDocumentsService.ts';
import { getPublicLandingMarquee } from '../services/admin/landingMarqueeService.ts';
import { getPublicLandingStack } from '../services/admin/landingStackService.ts';
import { getPublicStackStudioLogos } from '../services/admin/stackStudioLogosService.ts';
import { getPublicSolutionsPages } from '../services/admin/solutionsService.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';

export const publicCatalogRouter = Router();

const translateRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 120,
  message: 'Too many translation requests. Please wait a moment.',
});

const serverTranslationCache = new Map<string, string>();

function setServerCacheEntry(key: string, value: string): void {
  if (serverTranslationCache.size > 12000) {
    const firstKey = serverTranslationCache.keys().next().value;
    if (firstKey) serverTranslationCache.delete(firstKey);
  }
  serverTranslationCache.set(key, value);
}

publicCatalogRouter.get('/catalog', async (req, res) => {
  try {
    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : undefined;
    const catalog = await getPublicCatalog(uid || undefined);
    if (!uid) {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    res.json(catalog);
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Public Catalog', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Public Catalog Error]', err);
    res.status(500).json({ error: 'Failed to load platform catalog.' });
  }
});

publicCatalogRouter.get('/domains', async (_req, res) => {
  try {
    const domains = await getEffectiveDomainConfig();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ domains });
  } catch (err) {
    console.error('[Public Domains Error]', err);
    res.status(500).json({ error: 'Failed to load domain configuration.' });
  }
});

// Authoritative server calendar date check for seasonal themes (Africa/Dar_es_Salaam)
publicCatalogRouter.get('/seasonal-theme', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json(computeSeasonalThemeStatus(new Date()));
});

publicCatalogRouter.get('/legal', async (_req, res) => {
  try {
    const [documents, domains] = await Promise.all([
      getPublicLegalDocuments(),
      getEffectiveDomainConfig(),
    ]);
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ documents, domains });
  } catch (err) {
    console.error('[Public Legal Error]', err);
    res.status(500).json({ error: 'Failed to load legal documents.' });
  }
});

publicCatalogRouter.get('/solutions', async (_req, res) => {
  try {
    const pages = await getPublicSolutionsPages();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ pages });
  } catch (err) {
    console.error('[Public Solutions Error]', err);
    res.status(500).json({ error: 'Failed to load solutions pages.' });
  }
});

publicCatalogRouter.get('/marquee', async (_req, res) => {
  try {
    const marquee = await getPublicLandingMarquee();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ marquee });
  } catch (err) {
    console.error('[Public Marquee Error]', err);
    res.status(500).json({ error: 'Failed to load marquee companies.' });
  }
});

publicCatalogRouter.get('/stack', async (_req, res) => {
  try {
    const stack = await getPublicLandingStack();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ stack });
  } catch (err) {
    console.error('[Public Stack Error]', err);
    res.status(500).json({ error: 'Failed to load stack showcase.' });
  }
});

publicCatalogRouter.get('/stack-logos', async (_req, res) => {
  try {
    const logos = await getPublicStackStudioLogos();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ logos });
  } catch (err) {
    console.error('[Public Stack Logos Error]', err);
    res.status(500).json({ error: 'Failed to load custom stack logos.' });
  }
});

publicCatalogRouter.post('/demo-request', translateRateLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
  const company = typeof body.company === 'string' ? body.company.trim().slice(0, 140) : '';
  const teamSize = typeof body.teamSize === 'string' ? body.teamSize.trim().slice(0, 40) : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1200) : '';
  const solutionSlug =
    typeof body.solutionSlug === 'string' ? body.solutionSlug.trim().slice(0, 64) : 'for-work';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid work email address.' });
    return;
  }

  console.info('[Demo Request Received]', {
    fullName,
    email,
    company,
    teamSize,
    solutionSlug,
    hasNotes: notes.length > 0,
  });

  res.status(201).json({
    ok: true,
    message: 'Demo request received. Our Selvix solutions team will reach out shortly.',
  });
});

publicCatalogRouter.post('/translate', translateRateLimiter, async (req, res) => {
  try {
    const body = (req.body ?? {}) as { targetLang?: unknown; texts?: unknown };
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : '';

    if (!isSupportedLanguageCode(targetLang) || targetLang === 'en') {
      res.json({ translated: {}, engine: 'passthrough' });
      return;
    }

    const rawTexts = Array.isArray(body.texts) ? body.texts : [];
    const uniqueTexts = Array.from(
      new Set(
        rawTexts
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim())
          .filter((t) => t.length >= 2 && t.length <= 650)
      )
    ).slice(0, 50);

    if (uniqueTexts.length === 0) {
      res.json({ translated: {}, engine: 'empty' });
      return;
    }

    const translated: Record<string, string> = {};
    const uncached: string[] = [];

    for (const text of uniqueTexts) {
      const cached = serverTranslationCache.get(`${targetLang}::${text}`);
      if (cached) {
        translated[text] = cached;
      } else {
        uncached.push(text);
      }
    }

    if (uncached.length === 0) {
      res.json({ translated, engine: 'cache' });
      return;
    }

    const aiCfg = await getEffectiveGeminiRuntimeConfig().catch(() => null);
    if (!aiCfg?.apiKey) {
      res.json({ translated, engine: 'local_only' });
      return;
    }

    const meta = getLanguageMeta(targetLang);
    const client = createGeminiClientWithKey(aiCfg.apiKey);

    try {
      const response = await client.models.generateContent({
        model: aiCfg.activeModel || 'gemini-3.5-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text:
                  `Translate the following JSON array of UI strings from English into ${meta.name} (${meta.nativeName}, ISO code "${meta.code}"). ` +
                  `Return a JSON object with a "translations" array of the exact same length and order. ` +
                  `Keep brand names ("Selvix", "Selvix AI Builder", "M-Pesa", "Mixx by Yas", "Stripe", "PayPal", "GitHub", "Google", "Apple"), URLs, emails, and placeholders unchanged.\n\n` +
                  JSON.stringify(uncached),
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['translations'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as { translations?: unknown };
      const list = Array.isArray(parsed.translations) ? parsed.translations : [];
      uncached.forEach((src, idx) => {
        const val = typeof list[idx] === 'string' ? list[idx].trim() : '';
        if (val) {
          translated[src] = val;
          setServerCacheEntry(`${targetLang}::${src}`, val);
        }
      });

      res.json({ translated, engine: 'gemini' });
    } catch {
      res.json({ translated, engine: 'local_only' });
    }
  } catch {
    res.json({ translated: {}, engine: 'local_only' });
  }
});


