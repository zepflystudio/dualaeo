import { createHash } from 'node:crypto';
import { prisma } from '../db';

export const WEEK_TTL_SECONDS = 7 * 24 * 60 * 60;
export const FREE_CHECK_TTL_SECONDS = 30 * 24 * 60 * 60;

/** ISO-8601 week, e.g. `2026-W38`. Weekly scans share a cache bucket per week. */
export function isoWeek(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  // Thursday of the current week decides the ISO year.
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Whitespace, case and punctuation must not fragment the shared prompt pool. */
export function normalizePrompt(prompt: string): string {
  return prompt
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[‘’“”]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * `sha256(engine + normalizedPrompt + locale + isoWeek)` — weekly scans in the
 * same city/category therefore reuse one another's answers within a week.
 */
export function buildScanCacheKey(input: {
  engine: string;
  prompt: string;
  locale: string;
  week?: string;
}): string {
  const week = input.week ?? isoWeek();
  return sha256(
    [input.engine, normalizePrompt(input.prompt), input.locale.toLowerCase(), week].join('|'),
  );
}

/** Free checks are cached per domain, so a repeat visitor costs nothing. */
export function buildFreeCheckCacheKey(input: {
  engine: string;
  prompt: string;
  locale: string;
  domain: string;
}): string {
  return sha256(
    [
      'free',
      input.engine,
      normalizePrompt(input.prompt),
      input.locale.toLowerCase(),
      input.domain.toLowerCase().replace(/^www\./, ''),
    ].join('|'),
  );
}

export type CachedCall<T> = {
  payload: T;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export async function readCache<T>(cacheKey: string): Promise<CachedCall<T> | null> {
  const row = await prisma.aiCache.findUnique({ where: { cacheKey } });
  if (!row) return null;

  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.aiCache.delete({ where: { cacheKey } }).catch(() => undefined);
    return null;
  }

  await prisma.aiCache
    .update({ where: { cacheKey }, data: { hits: { increment: 1 } } })
    .catch(() => undefined);

  return {
    payload: row.payload as T,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    costUsd: Number(row.costUsd),
  };
}

export async function writeCache(input: {
  cacheKey: string;
  provider: string;
  model: string;
  payload: unknown;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  ttlSeconds: number;
}): Promise<void> {
  const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
  const data = {
    provider: input.provider,
    model: input.model,
    payload: input.payload as object,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    costUsd: input.costUsd,
    expiresAt,
  };
  await prisma.aiCache.upsert({
    where: { cacheKey: input.cacheKey },
    create: { cacheKey: input.cacheKey, ...data },
    update: data,
  });
}

export async function purgeExpiredCache(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.aiCache.deleteMany({ where: { expiresAt: { lte: now } } });
  return count;
}
