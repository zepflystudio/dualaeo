import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { prisma } from '@/lib/db';
import { computeCost, getModelPricing } from '@/lib/cost/pricing';
import { renderTemplates, templatesFor } from '@/lib/scan/prompts';
import { runScan } from '@/lib/scan/run';
import { getSetting, SETTING_KEYS } from '@/lib/settings';

/**
 * Seed scans (spec 11.4): 10 generic buyer questions × 2 cheap engines for an
 * industry × place, so data-gated pages get real numbers. Metered as kind SEED
 * and capped by the SEED_SCAN spend cap; answers are shared with the free check.
 */
export type SeedSettings = { questions: number; engines: string[] };
export const SEED_DEFAULTS: SeedSettings = { questions: 10, engines: ['chatgpt', 'google_ai_overviews'] };

async function seedSettings(): Promise<SeedSettings> {
  const stored: Partial<SeedSettings> = await getSetting<Partial<SeedSettings>>(SETTING_KEYS.seedScan, {}).catch(() => ({}));
  return {
    questions: Math.max(1, Math.min(20, Number(stored.questions) || SEED_DEFAULTS.questions)),
    engines: Array.isArray(stored.engines) && stored.engines.length ? stored.engines.map(String) : SEED_DEFAULTS.engines,
  };
}

export async function seedQuestions(input: { industryId: string; marketCode: string; city: string | null }): Promise<string[]> {
  const [industry, settings] = await Promise.all([
    prisma.industry.findUniqueOrThrow({ where: { id: input.industryId } }),
    seedSettings(),
  ]);
  const rendered = renderTemplates(templatesFor(industry), {
    industry: industry.name.toLowerCase(),
    country: input.marketCode,
    region: null,
    city: input.city,
    isLocal: Boolean(input.city),
    language: 'en',
  });
  return [...new Set(rendered)].slice(0, settings.questions);
}

export async function runSeedScan(input: { industryId: string; marketCode: string; city: string | null; jobId?: string }) {
  const settings = await seedSettings();
  const questions = await seedQuestions(input);
  return runScan({
    target: { kind: 'SEED', ...input, questions, engineKeys: settings.engines },
    jobId: input.jobId,
  });
}

/**
 * Cost estimate shown before "Run seed scans": fresh calls at current prices
 * for every pair (cached answers will make the real cost lower).
 */
export async function estimateSeedCost(pairs: number): Promise<{ perPair: number; total: number }> {
  const settings = await seedSettings();
  const engines = await prisma.engine.findMany({ where: { key: { in: settings.engines } } });
  let perQuestion = 0;
  for (const engine of engines) {
    const pricing = await getModelPricing(engine.provider, engine.model).catch(() => null);
    // A typical short answer: ~250 tokens in, ~350 out, one request.
    perQuestion += pricing ? computeCost(pricing, { inputTokens: 250, outputTokens: 350, requests: 1 }) : 0;
  }
  const perPair = perQuestion * settings.questions;
  return { perPair, total: perPair * pairs };
}

export async function queueSeedScans(pairs: { industryId: string; marketCode: string; city: string | null }[]): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  for (const [index, pair] of pairs.entries()) {
    await enqueue(QUEUES.seedScan, pair, {
      singletonKey: `seed:${pair.industryId}:${pair.marketCode}:${pair.city ?? ''}:${day}`,
      startAfter: index * 20,
    });
  }
  return pairs.length;
}
