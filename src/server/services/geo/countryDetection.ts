import type { Request } from 'express';

const cache = new Map<string, { code: string; expiresAt: number }>();
const names = new Intl.DisplayNames(['en'], { type: 'region' });
const UNKNOWN = { code: 'XX', name: 'Unknown' };
const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:)/i;

export async function detectCountry(req: Request): Promise<{ code: string; name: string }> {
  const ip = (req.ip || '').replace(/^::ffff:/, '');
  if (!ip || PRIVATE.test(ip)) return UNKNOWN;
  let hit = cache.get(ip);
  if (!hit || hit.expiresAt < Date.now()) {
    try {
      const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
        signal: AbortSignal.timeout(1600),
      });
      const geo = (await res.json()) as { success?: boolean; country_code?: string };
      if (!geo.success || !/^[A-Z]{2}$/.test(geo.country_code || '')) return UNKNOWN;
      hit = { code: geo.country_code as string, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
      if (cache.size > 5000) cache.clear();
      cache.set(ip, hit);
    } catch {
      return UNKNOWN;
    }
  }
  return { code: hit.code, name: names.of(hit.code) || hit.code };
}
