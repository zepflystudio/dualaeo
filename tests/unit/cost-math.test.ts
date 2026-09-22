import { describe, expect, it } from 'vitest';
import { computeCost, formatUsd, roundUsd, ZERO_PRICING } from '@/lib/cost/pricing';
import {
  buildFreeCheckCacheKey,
  buildScanCacheKey,
  isoWeek,
  normalizePrompt,
} from '@/lib/ai/cache';
import { startOfUtcDay, startOfUtcMonth } from '@/lib/cost/spend-caps';

describe('computeCost()', () => {
  it('prices input and output tokens per million', () => {
    const cost = computeCost(
      { ...ZERO_PRICING, inputPer1M: 0.15, outputPer1M: 0.6 },
      { inputTokens: 1_000_000, outputTokens: 1_000_000, requests: 1 },
    );
    expect(cost).toBe(0.75);
  });

  it('handles realistic small calls at six decimals', () => {
    const cost = computeCost(
      { ...ZERO_PRICING, inputPer1M: 0.15, outputPer1M: 0.6 },
      { inputTokens: 420, outputTokens: 310, requests: 1 },
    );
    // 420/1e6*0.15 = 0.000063 ; 310/1e6*0.6 = 0.000186
    expect(cost).toBe(0.000249);
  });

  it('adds a flat per-request fee', () => {
    const cost = computeCost(
      { ...ZERO_PRICING, inputPer1M: 1, outputPer1M: 1, perRequest: 0.005 },
      { inputTokens: 1_000, outputTokens: 1_000, requests: 2 },
    );
    expect(cost).toBe(roundUsd(0.001 + 0.001 + 0.01));
  });

  it('supports the per-1k-requests bulk rate on its own', () => {
    const cost = computeCost(
      { ...ZERO_PRICING, per1kRequests: 2 },
      { inputTokens: 0, outputTokens: 0, requests: 50 },
    );
    expect(cost).toBe(0.1);
  });

  it('combines every rate in one call', () => {
    const cost = computeCost(
      { inputPer1M: 3, outputPer1M: 15, perRequest: 0.001, per1kRequests: 2 },
      { inputTokens: 2_000, outputTokens: 500, requests: 4 },
    );
    const expected = roundUsd((2000 / 1e6) * 3 + (500 / 1e6) * 15 + 4 * 0.001 + (4 / 1000) * 2);
    expect(cost).toBe(expected);
  });

  it('is zero when no ModelPrice row exists', () => {
    expect(computeCost(ZERO_PRICING, { inputTokens: 9_999, outputTokens: 9_999, requests: 9 })).toBe(
      0,
    );
  });

  it('sums of rounded costs stay exact to the cent', () => {
    const pricing = { ...ZERO_PRICING, inputPer1M: 0.15, outputPer1M: 0.6 };
    const total = Array.from({ length: 540 }, () =>
      computeCost(pricing, { inputTokens: 420, outputTokens: 310, requests: 1 }),
    ).reduce((a, b) => a + b, 0);
    expect(roundUsd(total)).toBe(roundUsd(540 * 0.000249));
  });

  it('formats for the admin dashboards', () => {
    expect(formatUsd(1234.5)).toBe('$1,234.50');
    expect(formatUsd(0.000249, 6)).toBe('$0.000249');
  });
});

describe('cache keys', () => {
  it('normalises whitespace, case and punctuation', () => {
    expect(normalizePrompt('  Best  ROOFING company, in Austin TX! ')).toBe(
      'best roofing company in austin tx',
    );
  });

  it('gives the same key to the same prompt in the same week', () => {
    const a = buildScanCacheKey({ engine: 'chatgpt', prompt: 'Best roofer in Austin', locale: 'en-US', week: '2026-W38' });
    const b = buildScanCacheKey({ engine: 'chatgpt', prompt: 'best  roofer in austin!', locale: 'EN-us', week: '2026-W38' });
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('separates engines, locales and weeks', () => {
    const base = { engine: 'chatgpt', prompt: 'p', locale: 'en-US', week: '2026-W38' };
    expect(buildScanCacheKey(base)).not.toBe(buildScanCacheKey({ ...base, engine: 'gemini' }));
    expect(buildScanCacheKey(base)).not.toBe(buildScanCacheKey({ ...base, locale: 'es-US' }));
    expect(buildScanCacheKey(base)).not.toBe(buildScanCacheKey({ ...base, week: '2026-W39' }));
  });

  it('shares free-check keys across businesses in the same place', () => {
    const base = { engine: 'chatgpt', prompt: 'Best dentist in Miami?', country: 'US', city: 'Miami', language: 'en' };
    expect(buildFreeCheckCacheKey(base)).toBe(buildFreeCheckCacheKey({ ...base, prompt: 'best  dentist in miami', city: ' miami ' }));
    expect(buildFreeCheckCacheKey(base)).not.toBe(buildFreeCheckCacheKey({ ...base, city: 'Tampa' }));
    expect(buildFreeCheckCacheKey(base)).not.toBe(buildFreeCheckCacheKey({ ...base, country: 'GB' }));
    expect(buildFreeCheckCacheKey(base)).not.toBe(buildFreeCheckCacheKey({ ...base, engine: 'perplexity' }));
  });

  it('computes ISO weeks, including the year boundary', () => {
    expect(isoWeek(new Date('2026-09-19T12:00:00Z'))).toBe('2026-W38');
    expect(isoWeek(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53');
    expect(isoWeek(new Date('2026-01-01T12:00:00Z'))).toBe('2026-W01');
  });
});

describe('spend windows', () => {
  it('starts the day and month in UTC', () => {
    const now = new Date('2026-09-19T23:30:00Z');
    expect(startOfUtcDay(now).toISOString()).toBe('2026-09-19T00:00:00.000Z');
    expect(startOfUtcMonth(now).toISOString()).toBe('2026-09-01T00:00:00.000Z');
  });
});
