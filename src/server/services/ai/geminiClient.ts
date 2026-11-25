import { GoogleGenAI } from '@google/genai';
import { getEffectiveGeminiRuntimeConfig } from '../admin/platformCatalogService.ts';

export class MissingApiKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

export class MaintenanceModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MaintenanceModeError';
  }
}

export function createGeminiClientWithKey(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function getGeminiRuntime(): Promise<{
  client: GoogleGenAI;
  activeModel: string;
  fallbackModel: string;
  maxTokensPerRequest: number;
}> {
  const cfg = await getEffectiveGeminiRuntimeConfig();

  if (cfg.maintenanceMode) {
    throw new MaintenanceModeError(
      'AI Builder generation is temporarily paused for maintenance by the platform administrator.'
    );
  }

  if (!cfg.apiKey) {
    throw new MissingApiKeyError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Secrets or configure it in the Admin Panel.'
    );
  }

  return {
    client: createGeminiClientWithKey(cfg.apiKey),
    activeModel: cfg.activeModel,
    fallbackModel: cfg.fallbackModel,
    maxTokensPerRequest: cfg.maxTokensPerRequest,
  };
}
