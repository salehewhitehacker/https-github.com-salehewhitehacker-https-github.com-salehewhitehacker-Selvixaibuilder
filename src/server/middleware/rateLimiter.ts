import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
  keyGenerator?: (req: Request) => string;
  maxBuckets?: number;
}) {
  const buckets = new Map<string, RateBucket>();
  const maxBuckets = options.maxBuckets ?? 20_000;

  // Periodic cleanup to keep memory bounded
  setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, bucket] of buckets.entries()) {
      bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
      if (bucket.timestamps.length === 0) {
        buckets.delete(key);
      }
    }
  }, Math.max(options.windowMs, 60_000)).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawIp = (req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '').trim();
    const key = options.keyGenerator ? options.keyGenerator(req) : rawIp;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    if (!buckets.has(key) && buckets.size >= maxBuckets) {
      // Evict oldest bucket when map reaches cap to prevent unbounded memory growth
      const firstKey = buckets.keys().next().value;
      if (firstKey !== undefined) {
        buckets.delete(firstKey);
      }
    }

    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}
