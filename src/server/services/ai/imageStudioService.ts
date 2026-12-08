import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { GeneratedMediaItem } from '../../../shared/types/models.ts';
import { getEffectiveGeminiRuntimeConfig } from '../admin/platformCatalogService.ts';
import { createGeminiClientWithKey } from './geminiClient.ts';

// Serverless hosts (e.g. Netlify) only allow writes under the OS temp directory.
const IS_READONLY_HOST = Boolean(
  process.env.NETLIFY || process.env.NETLIFY_DB_URL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const MEDIA_DIR = IS_READONLY_HOST
  ? path.join(os.tmpdir(), 'selvix-generated-media')
  : path.resolve(process.cwd(), 'data', 'generated-media');
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|svg)$/;

function ensureMediaDir(): void {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function extFromMime(mimeType: string): 'png' | 'jpg' | 'webp' | 'svg' {
  const lower = mimeType.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('svg')) return 'svg';
  return 'png';
}

export function mimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/png';
}

export function saveMediaBuffer(params: {
  buffer: Buffer;
  mimeType: string;
  prompt: string;
  name?: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
}): GeneratedMediaItem {
  ensureMediaDir();
  const id = `img-${crypto.randomUUID().slice(0, 12)}`;
  const ext = extFromMime(params.mimeType);
  const filename = `${id}.${ext}`;
  const fullPath = path.join(MEDIA_DIR, filename);
  fs.writeFileSync(fullPath, params.buffer);

  return {
    id,
    url: `/api/media/generated/${filename}`,
    prompt: params.prompt,
    name: params.name || `selvix-${id}.${ext}`,
    mimeType: mimeFromFilename(filename),
    aspectRatio: params.aspectRatio || '1:1',
    createdAt: new Date().toISOString(),
  };
}

export function readMediaFile(filename: string): { buffer: Buffer; mimeType: string } | null {
  if (!SAFE_FILENAME_RE.test(filename)) return null;
  const fullPath = path.join(MEDIA_DIR, filename);
  if (!fullPath.startsWith(MEDIA_DIR) || !fs.existsSync(fullPath)) return null;
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType: mimeFromFilename(filename),
  };
}

export function detectImageGenerationIntent(prompt: string): {
  wantsImages: boolean;
  count: number;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
} {
  const text = prompt.toLowerCase();
  const swahiliTrigger =
    /\b(andaa|tengeneza|niwekee|nipatie|niandalie|chora|toa)\s+(picha|taswira|nembo|logo|mabango)\b/i.test(
      text
    ) || /\bpicha\s+(za|ya|kama|hizi|4|3|2|mbili|tatu|nne)\b/i.test(text);

  const englishTrigger =
    /\b(generate|create|make|prepare|design|draw|render)\s+(\d+\s+)?(high[- ]res\s+)?(images?|photos?|pictures?|illustrations?|banners?|artwork|thumbnails?)\b/i.test(
      text
    );

  if (!swahiliTrigger && !englishTrigger) {
    return { wantsImages: false, count: 0, aspectRatio: '1:1' };
  }

  let count = 4;
  const numMatch = text.match(/\b([1-4])\s*(picha|images?|photos?|pictures?|variants?)\b/i) ||
    text.match(/\b(picha|images?|photos?)\s*([1-4])\b/i);
  if (numMatch) {
    const n = Number(numMatch[1] || numMatch[2]);
    if (n >= 1 && n <= 4) count = n;
  } else if (/\b(one|single|moja|1|logo|banner)\b/i.test(text) && !/\b(4|four|nne|multiple|kadhaa)\b/i.test(text)) {
    count = 1;
  } else if (/\b(two|mbili|2)\b/i.test(text)) {
    count = 2;
  } else if (/\b(three|tatu|3)\b/i.test(text)) {
    count = 3;
  }

  const aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16' =
    /\b(banner|hero|landscape|wide|website header|cover)\b/i.test(text)
      ? '16:9'
      : /\b(portrait|poster|vertical|story|mobile)\b/i.test(text)
      ? '3:4'
      : /\b(card|product|thumbnail|gallery)\b/i.test(text)
      ? '4:3'
      : '1:1';

  return { wantsImages: true, count, aspectRatio };
}

async function expandPromptsWithGemini(
  apiKey: string,
  basePrompt: string,
  count: number
): Promise<string[]> {
  if (count <= 1) return [basePrompt];
  try {
    const ai = createGeminiClientWithKey(apiKey);
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Turn this request (which may be in Swahili, English, or Swanglish) into ${count} distinct, realistic, high-detail English image generation prompts with varied camera angles/compositions matching the same subject. Return ONLY a JSON array of ${count} strings.\n\nRequest: ${basePrompt}`,
      config: {
        responseMimeType: 'application/json',
      },
    });
    const parsed = JSON.parse((res.text ?? '[]').trim());
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, count);
    }
  } catch {
    // Fallback to subtle angle variations of original prompt
  }
  const variations = [
    'editorial close-up angle, crisp natural studio lighting',
    'medium three-quarter workshop composition, authentic realistic photography',
    'over-the-shoulder working shot, shallow depth of field, modern lighting',
    'collaborative wide two-person scene, crisp commercial photography',
  ];
  return Array.from({ length: count }, (_, i) => `${basePrompt} (${variations[i % variations.length]})`);
}

async function generateViaOpenRouter(params: {
  apiKey: string;
  prompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash-image-preview',
      modalities: ['image', 'text'],
      messages: [
        {
          role: 'user',
          content: `Generate a high-resolution realistic image (${params.aspectRatio}): ${params.prompt}`,
        },
      ],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    choices?: Array<{
      message?: {
        images?: Array<{ image_url?: { url?: string } }>;
        content?: string | Array<{ type?: string; image_url?: { url?: string } }>;
      };
    }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(data.error?.message || `OpenRouter image generation failed (${res.status}).`);
  }

  const msg = data.choices?.[0]?.message;
  const imgUrl =
    msg?.images?.[0]?.image_url?.url ||
    (Array.isArray(msg?.content)
      ? msg.content.find((c) => c.image_url?.url)?.image_url?.url
      : undefined);

  if (!imgUrl || !imgUrl.startsWith('data:image/')) {
    throw new Error('OpenRouter did not return an image payload.');
  }

  const match = imgUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URI returned from OpenRouter.');
  }
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

async function generateViaGeminiImage(params: {
  apiKey: string;
  prompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  referenceImages?: Array<{ mimeType: string; base64Data: string }>;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const ai = createGeminiClientWithKey(params.apiKey);
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  for (const ref of params.referenceImages ?? []) {
    if (ref.base64Data && ref.mimeType.startsWith('image/')) {
      parts.push({
        inlineData: {
          mimeType: ref.mimeType,
          data: ref.base64Data,
        },
      });
    }
  }
  parts.push({ text: params.prompt });

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite-image',
    contents: { parts },
    config: {
      imageConfig: {
        aspectRatio: params.aspectRatio,
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      return {
        buffer: Buffer.from(part.inlineData.data, 'base64'),
        mimeType: part.inlineData.mimeType || 'image/png',
      };
    }
  }
  throw new Error('Image model returned no image data.');
}

export async function generateStudioImages(params: {
  prompt: string;
  count?: number;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  referenceImages?: Array<{ mimeType: string; base64Data: string }>;
}): Promise<{
  images: GeneratedMediaItem[];
  provider: 'openrouter' | 'gemini';
}> {
  const cfg = await getEffectiveGeminiRuntimeConfig();
  const safeCount = Math.min(4, Math.max(1, params.count ?? 4));
  const aspectRatio = params.aspectRatio ?? '1:1';

  if (!cfg.apiKey && !cfg.openrouterApiKey) {
    throw new Error(
      'Image generation requires a billing-enabled Gemini API key or OpenRouter API key in Admin Panel -> Multi-Agent AI & Keys.'
    );
  }

  const expandedPrompts = cfg.apiKey
    ? await expandPromptsWithGemini(cfg.apiKey, params.prompt, safeCount)
    : Array.from({ length: safeCount }, () => params.prompt);

  const generated: GeneratedMediaItem[] = [];
  let providerUsed: 'openrouter' | 'gemini' = cfg.openrouterApiKey ? 'openrouter' : 'gemini';

  for (let i = 0; i < expandedPrompts.length; i++) {
    const itemPrompt = expandedPrompts[i];
    let imgData: { buffer: Buffer; mimeType: string };

    if (cfg.openrouterApiKey && (!params.referenceImages || params.referenceImages.length === 0)) {
      try {
        imgData = await generateViaOpenRouter({
          apiKey: cfg.openrouterApiKey,
          prompt: itemPrompt,
          aspectRatio,
        });
        providerUsed = 'openrouter';
      } catch (openRouterErr) {
        if (!cfg.apiKey) throw openRouterErr;
        imgData = await generateViaGeminiImage({
          apiKey: cfg.apiKey,
          prompt: itemPrompt,
          aspectRatio,
          referenceImages: params.referenceImages,
        });
        providerUsed = 'gemini';
      }
    } else if (cfg.apiKey) {
      imgData = await generateViaGeminiImage({
        apiKey: cfg.apiKey,
        prompt: itemPrompt,
        aspectRatio,
        referenceImages: params.referenceImages,
      });
      providerUsed = 'gemini';
    } else {
      throw new Error('No image generation API key available.');
    }

    const saved = saveMediaBuffer({
      buffer: imgData.buffer,
      mimeType: imgData.mimeType,
      prompt: itemPrompt,
      name: `selvix-ai-${i + 1}.${extFromMime(imgData.mimeType)}`,
      aspectRatio,
    });
    generated.push(saved);
  }

  return {
    images: generated,
    provider: providerUsed,
  };
}
