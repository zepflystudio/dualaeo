import { prisma } from './db';

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: Date;
};

function windowStart(windowSeconds: number, now: Date): Date {
  const ms = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / ms) * ms);
}

/**
 * Fixed-window counter stored in Postgres — the whole system runs on Next.js
 * and Postgres, so there is no Redis to lean on.
 */
export async function consumeRateLimit(input: {
  bucket: string;
  key: string;
  limit: number;
  windowSeconds: number;
  now?: Date;
}): Promise<RateLimitResult> {
  const now = input.now ?? new Date();
  const start = windowStart(input.windowSeconds, now);
  const resetAt = new Date(start.getTime() + input.windowSeconds * 1000);
  const key = input.key.toLowerCase().slice(0, 200);

  const row = await prisma.rateLimit.upsert({
    where: { bucket_key_windowStart: { bucket: input.bucket, key, windowStart: start } },
    create: { bucket: input.bucket, key, windowStart: start, count: 1, expiresAt: resetAt },
    update: { count: { increment: 1 } },
  });

  return {
    allowed: row.count <= input.limit,
    remaining: Math.max(0, input.limit - row.count),
    limit: input.limit,
    resetAt,
  };
}

/** Reads the current count without spending one. */
export async function peekRateLimit(input: {
  bucket: string;
  key: string;
  windowSeconds: number;
  now?: Date;
}): Promise<number> {
  const now = input.now ?? new Date();
  const row = await prisma.rateLimit.findUnique({
    where: {
      bucket_key_windowStart: {
        bucket: input.bucket,
        key: input.key.toLowerCase().slice(0, 200),
        windowStart: windowStart(input.windowSeconds, now),
      },
    },
  });
  return row?.count ?? 0;
}

export async function purgeExpiredRateLimits(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.rateLimit.deleteMany({ where: { expiresAt: { lte: now } } });
  return count;
}
