import { afterAll, beforeAll, expect, it } from 'vitest';
import { generateAssetsForScan, validateJsonLd } from '@/lib/assets/generate';
import { disconnectPrisma, prisma } from '@/lib/db';
import { runScan } from '@/lib/scan/run';
import type { FetchLike } from '@/lib/scan/site-audit';
import { describeDb, uniqueSuffix } from '../helpers/db';
import { createTestPlan, testIndustry } from '../helpers/plans';
import { HOMEPAGE_HTML_BARE, ROBOTS_BLOCKING } from '../fixtures/answers';

const suffix = uniqueSuffix();
// The scan cache is shared across workspaces in the same city + category (that
// is the point of it), so each run needs its own city to stay isolated.
const CITY = `Austin${suffix}`;

let workspaceId: string;
let planId: string;
let teamUserId: string;
const cacheKeys: string[] = [];

/** A deliberately unprepared site, so the run produces fixes to generate. */
const siteFetch: FetchLike = async (url) => {
  const path = new URL(url).pathname;
  if (path === '/') return new Response(HOMEPAGE_HTML_BARE, { status: 200 });
  if (path === '/robots.txt') return new Response(ROBOTS_BLOCKING, { status: 200 });
  return new Response('', { status: 404 });
};

describeDb('weekly scan in mock mode', () => {
  beforeAll(async () => {
    const plan = await createTestPlan({
      key: `test-plan-${suffix}`,
      name: 'Test Growth',
      features: {
        tracked_prompts: 6,
        engines: null,
        scan_frequency: 'Weekly',
        ai_fix_drafts: null,
        content_pieces: 1,
        competitors_tracked: 10,
        gbp_posts: 1,
        locations: 1,
      },
    });
    planId = plan.id;
    const industry = await testIndustry('roofing');

    const team = await prisma.user.create({
      data: { email: `scan-team-${suffix}@test.local`, role: 'TEAM' },
    });
    teamUserId = team.id;

    const workspace = await prisma.workspace.create({
      data: {
        name: `Scan Test Roofing ${suffix}`,
        domain: `scan-${suffix}.test.local`,
        brandNames: [`Scan Test Roofing ${suffix}`],
        city: CITY,
        region: 'TX',
        country: 'US',
        isLocalBusiness: true,
        industryId: industry.id,
        planId: plan.id,
        status: 'ACTIVE',
        assignedTeamUserId: team.id,
      },
    });
    workspaceId = workspace.id;
  });

  afterAll(async () => {
    await prisma.aiCache.deleteMany({ where: { cacheKey: { in: cacheKeys } } });
    await prisma.costLog.deleteMany({ where: { workspaceId } });
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.plan.deleteMany({ where: { id: planId } });
    await prisma.user.deleteMany({ where: { id: teamUserId } });
    await disconnectPrisma();
  });

  it('creates results, a score, a site audit and cost rows', async () => {
    const result = await runScan({
      target: { kind: 'WEEKLY', workspaceId },
      jobId: `test-job-${suffix}`,
      fetchImpl: siteFetch,
    });

    expect(result.status).toBe('COMPLETED');
    expect(result.failures).toBe(0);

    const engines = await prisma.engine.count({ where: { enabled: true } });
    const prompts = await prisma.prompt.count({ where: { workspaceId, active: true } });
    expect(prompts).toBe(6);
    expect(result.resultCount).toBe(engines * 6);

    const results = await prisma.scanResult.findMany({ where: { scanRunId: result.scanRunId } });
    cacheKeys.push(...results.map((row) => row.cacheKey));
    expect(results).toHaveLength(engines * 6);
    expect(results.every((row) => row.cacheKey.length === 64)).toBe(true);
    expect(results.some((row) => row.mentioned)).toBe(true);
    expect(results.some((row) => !row.mentioned)).toBe(true);

    // The score is a real 0-100 weighted number, not a placeholder.
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThan(100);

    const audit = await prisma.siteAudit.findUniqueOrThrow({
      where: { scanRunId: result.scanRunId },
    });
    expect(audit.robotsBlocks).toContain('GPTBot');
    expect(audit.llmsTxt).toBe(false);

    const costRows = await prisma.costLog.findMany({
      where: { workspaceId, jobId: `test-job-${suffix}` },
    });
    expect(costRows.length).toBeGreaterThanOrEqual(engines * 6);
    expect(costRows.every((row) => row.kind === 'SCAN' || row.kind === 'PARSE')).toBe(true);

    const scanRun = await prisma.scanRun.findUniqueOrThrow({ where: { id: result.scanRunId } });
    expect(scanRun.status).toBe('COMPLETED');
    expect(scanRun.score).toBe(result.score);
    expect(scanRun.finishedAt).not.toBeNull();

    const competitors = await prisma.competitor.count({ where: { workspaceId } });
    expect(competitors).toBeGreaterThan(0);
  });

  it('reuses the shared cache on a second run in the same week', async () => {
    const second = await runScan({
      target: { kind: 'WEEKLY', workspaceId },
      jobId: `test-job-2-${suffix}`,
      fetchImpl: siteFetch,
    });

    expect(second.cachedCount).toBe(second.resultCount);
    expect(second.costUsd).toBe(0);
    expect(second.score).toBeGreaterThan(0);
  });

  it('turns the scan into a ranked plan, DRAFT assets and REVIEW tasks', async () => {
    const scanRun = await prisma.scanRun.findFirstOrThrow({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });

    const generated = await generateAssetsForScan({ scanRunId: scanRun.id });

    expect(generated.plan.length).toBeGreaterThan(0);
    expect(generated.plan[0].rank).toBe(1);
    expect(generated.plan[0].impact).toBe('high');
    expect(generated.createdAssetIds.length).toBeGreaterThan(0);
    expect(generated.createdTaskIds).toHaveLength(generated.createdAssetIds.length);

    const assets = await prisma.asset.findMany({ where: { workspaceId } });
    expect(assets.every((asset) => asset.status === 'DRAFT')).toBe(true);

    const schema = assets.find((asset) => asset.type === 'SCHEMA');
    expect(schema).toBeDefined();
    expect(validateJsonLd(schema!.content).valid).toBe(true);

    const tasks = await prisma.task.findMany({ where: { workspaceId, type: 'REVIEW' } });
    expect(tasks).toHaveLength(assets.length);
    expect(tasks.every((task) => task.assigneeId === teamUserId)).toBe(true);
    expect(tasks.every((task) => Array.isArray(task.checklist))).toBe(true);
  });

  it('does not duplicate drafts when the generate job re-runs', async () => {
    const scanRun = await prisma.scanRun.findFirstOrThrow({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
    const before = await prisma.asset.count({ where: { workspaceId } });

    const again = await generateAssetsForScan({ scanRunId: scanRun.id });
    expect(again.createdAssetIds).toHaveLength(0);
    expect(await prisma.asset.count({ where: { workspaceId } })).toBe(before);
  });

  it('uses up plan features and stops at the limit', async () => {
    const pages = await prisma.asset.count({ where: { workspaceId, type: 'PAGE' } });
    expect(pages).toBe(1);
    const counter = await prisma.usageCounter.findFirstOrThrow({
      where: { workspaceId, featureKey: 'content_pieces' },
    });
    expect(counter.used).toBe(1);

    // A fresh draft of a new title would need another content piece; the limit is 1.
    await prisma.asset.updateMany({ where: { workspaceId, type: 'PAGE' }, data: { status: 'PUBLISHED' } });
    const scanRun = await prisma.scanRun.findFirstOrThrow({ where: { workspaceId }, orderBy: { createdAt: 'desc' } });
    const again = await generateAssetsForScan({ scanRunId: scanRun.id });
    const newTypes = await prisma.asset.findMany({ where: { id: { in: again.createdAssetIds } }, select: { type: true } });
    expect(newTypes.some((asset) => asset.type === 'PAGE')).toBe(false);
  });
});

it('rejects JSON-LD that would be worse than nothing', () => {
  expect(validateJsonLd('{ not json').valid).toBe(false);
  expect(validateJsonLd('{"@type":"LocalBusiness"}').valid).toBe(false);
  expect(validateJsonLd('{"@context":"https://schema.org","@type":"LocalBusiness"}').valid).toBe(
    true,
  );
});
