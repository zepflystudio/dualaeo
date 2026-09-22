import { afterAll, beforeAll, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '@/lib/db';
import { runScan } from '@/lib/scan/run';
import type { FetchLike } from '@/lib/scan/site-audit';
import { describeDb, uniqueSuffix } from '../helpers/db';
import { testIndustry } from '../helpers/plans';

const suffix = uniqueSuffix();
// A city nobody else uses, so the first run is a true cache miss.
const CITY = `Miami${suffix}`;
const leadIds: string[] = [];

const offline: FetchLike = async () => new Response('', { status: 404 });

async function lead(name: string, domain: string) {
  const industry = await testIndustry('dentist');
  const row = await prisma.lead.create({
    data: { email: `${domain}@realbusiness.com`, businessName: name, domain, industryId: industry.id, country: 'US', city: CITY },
  });
  leadIds.push(row.id);
  return row.id;
}

describeDb('free check at minimum cost (mock providers)', () => {
  let firstRun = '';

  beforeAll(async () => {
    // The dentist industry is local, so the city is part of the prompts and the cache key.
    await prisma.industry.update({ where: { slug: 'dentist' }, data: { isLocal: true } });
  });

  afterAll(async () => {
    const results = await prisma.scanResult.findMany({ where: { scanRun: { leadId: { in: leadIds } } }, select: { cacheKey: true } });
    await prisma.aiCache.deleteMany({ where: { cacheKey: { in: results.map((row) => row.cacheKey) } } });
    await prisma.costLog.deleteMany({ where: { leadId: { in: leadIds } } });
    await prisma.lead.deleteMany({ where: { id: { in: leadIds } } });
    await disconnectPrisma();
  });

  it('runs 3 template questions on 3 engines for ≤ $0.04, with no LLM parsing', async () => {
    const leadId = await lead(`Bright Smile ${suffix}`, `brightsmile-${suffix}.test.local`);
    const result = await runScan({ target: { kind: 'FREE', leadId }, fetchImpl: offline });
    firstRun = result.scanRunId;

    const results = await prisma.scanResult.findMany({ where: { scanRunId: result.scanRunId } });
    expect(results).toHaveLength(9);
    expect(new Set(results.map((row) => row.promptText)).size).toBe(3);
    // Generic questions: no brand name, so every dentist in the city can share them.
    expect(results.every((row) => !row.promptText.toLowerCase().includes('bright smile'))).toBe(true);
    expect(results.every((row) => row.promptText.includes(CITY))).toBe(true);

    const costs = await prisma.costLog.findMany({ where: { leadId } });
    expect(costs.every((row) => row.kind === 'FREE_CHECK')).toBe(true);
    const total = costs.reduce((sum, row) => sum + Number(row.costUsd), 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(0.04);
    expect(result.costUsd).toBeLessThanOrEqual(0.04);
  });

  it('costs $0 for the next business in the same city (shared cache)', async () => {
    const leadId = await lead(`Harbor Dental ${suffix}`, `harbordental-${suffix}.test.local`);
    const result = await runScan({ target: { kind: 'FREE', leadId }, fetchImpl: offline });

    expect(result.costUsd).toBe(0);
    expect(result.cachedCount).toBe(result.resultCount);
    const results = await prisma.scanResult.findMany({ where: { scanRunId: result.scanRunId } });
    expect(results.every((row) => row.cached)).toBe(true);
    // Brand matching still runs on the cached text for this business.
    const first = await prisma.scanResult.findMany({ where: { scanRunId: firstRun } });
    expect(new Set(first.map((row) => row.cacheKey))).toEqual(new Set(results.map((row) => row.cacheKey)));
    const logged = await prisma.costLog.aggregate({ _sum: { costUsd: true }, where: { leadId } });
    expect(Number(logged._sum.costUsd ?? 0)).toBe(0);
  });
});
