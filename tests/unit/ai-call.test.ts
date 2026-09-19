import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { callAi } from '@/lib/ai/call';
import { buildScanCacheKey } from '@/lib/ai/cache';
import { clearPricingCache } from '@/lib/cost/pricing';
import { SpendCapExceeded, evaluateSpendCaps } from '@/lib/cost/spend-caps';
import { disconnectPrisma, prisma } from '@/lib/db';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();
const PROVIDER = `test-provider-${suffix}`;
const MODEL = `test-model-${suffix}`;

let workspaceId: string;
let otherWorkspaceId: string;

async function cleanCostLogs() {
  await prisma.costLog.deleteMany({ where: { provider: PROVIDER } });
  await prisma.aiCache.deleteMany({ where: { provider: PROVIDER } });
}

describeDb('callAi()', () => {
  beforeAll(async () => {
    await prisma.modelPrice.create({
      data: { provider: PROVIDER, model: MODEL, inputPer1M: 0.15, outputPer1M: 0.6 },
    });

    const mk = (name: string) =>
      prisma.workspace.create({
        data: {
          name: `${name} ${suffix}`,
          domain: `${name}-${suffix}.test.local`,
          city: 'Austin',
          state: 'TX',
          category: 'roofing',
        },
      });

    workspaceId = (await mk('capped')).id;
    otherWorkspaceId = (await mk('uncapped')).id;
  });

  beforeEach(async () => {
    await cleanCostLogs();
    await prisma.spendCap.deleteMany({ where: { workspaceId } });
    clearPricingCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanCostLogs();
    await prisma.spendCap.deleteMany({ where: { workspaceId: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.workspace.deleteMany({ where: { id: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.modelPrice.deleteMany({ where: { provider: PROVIDER } });
    await disconnectPrisma();
  });

  it('never touches the real provider while AI_MOCK=1', async () => {
    const execute = vi.fn();
    const result = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      attribution: { workspaceId, jobId: 'job-1' },
      execute,
      mock: () => ({ payload: { answer: 'mocked' }, usage: { inputTokens: 420, outputTokens: 310 } }),
    });

    expect(execute).not.toHaveBeenCalled();
    expect(result.mocked).toBe(true);
    expect(result.payload).toEqual({ answer: 'mocked' });
  });

  it('prices the call from ModelPrice and writes an attributed CostLog', async () => {
    const result = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      attribution: { workspaceId, jobId: 'job-2' },
      execute: async () => ({ payload: null }),
      mock: () => ({ payload: { answer: 'x' }, usage: { inputTokens: 420, outputTokens: 310 } }),
    });

    expect(result.costUsd).toBe(0.000249);

    const log = await prisma.costLog.findFirstOrThrow({
      where: { provider: PROVIDER, jobId: 'job-2' },
    });
    expect(log.workspaceId).toBe(workspaceId);
    expect(log.inputTokens).toBe(420);
    expect(log.outputTokens).toBe(310);
    expect(Number(log.costUsd)).toBe(0.000249);
    expect(log.kind).toBe('SCAN');
    expect(log.cached).toBe(false);
  });

  it('meters an unpriced model at zero instead of guessing', async () => {
    const result = await callAi({
      provider: PROVIDER,
      model: `unpriced-${suffix}`,
      kind: 'SCAN',
      attribution: { workspaceId },
      execute: async () => ({ payload: null }),
      mock: () => ({ payload: 1, usage: { inputTokens: 10_000, outputTokens: 10_000 } }),
    });
    expect(result.costUsd).toBe(0);
  });

  it('serves the second call from cache, free and without re-running the mock', async () => {
    const cacheKey = buildScanCacheKey({
      engine: `engine-${suffix}`,
      prompt: 'best roofer in austin',
      locale: 'en-US',
      week: '2026-W38',
    });
    const mock = vi.fn(() => ({
      payload: { answer: 'cached me' },
      usage: { inputTokens: 420, outputTokens: 310 },
    }));

    const first = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      cacheKey,
      attribution: { workspaceId },
      execute: async () => ({ payload: null }),
      mock,
    });
    const second = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      cacheKey,
      attribution: { workspaceId: otherWorkspaceId },
      execute: async () => ({ payload: null }),
      mock,
    });

    expect(mock).toHaveBeenCalledTimes(1);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.payload).toEqual({ answer: 'cached me' });
    expect(second.costUsd).toBe(0);

    // A cache hit is still logged — with zero cost — so usage reporting is complete.
    const cachedLog = await prisma.costLog.findFirstOrThrow({
      where: { provider: PROVIDER, workspaceId: otherWorkspaceId },
    });
    expect(cachedLog.cached).toBe(true);
    expect(Number(cachedLog.costUsd)).toBe(0);
  });

  it('blocks the call once a BLOCK cap is reached', async () => {
    // Caps are stored to the cent, so spend in cents: 1M input tokens = $0.15.
    await prisma.spendCap.create({
      data: { scope: 'WORKSPACE_MONTHLY', workspaceId, limitUsd: 0.3, action: 'BLOCK' },
    });

    const spend = () =>
      callAi({
        provider: PROVIDER,
        model: MODEL,
        kind: 'SCAN',
        attribution: { workspaceId },
        execute: async () => ({ payload: null }),
        mock: () => ({ payload: 'x', usage: { inputTokens: 1_000_000, outputTokens: 0 } }),
      });

    expect((await spend()).costUsd).toBe(0.15);
    await spend(); // $0.30 spent — the cap is reached, not yet exceeded on entry
    await expect(spend()).rejects.toBeInstanceOf(SpendCapExceeded);

    const calls = await prisma.costLog.count({ where: { provider: PROVIDER, workspaceId } });
    expect(calls).toBe(2);
  });

  it('lets an ALERT cap through and notifies the admins', async () => {
    await prisma.spendCap.create({
      data: { scope: 'WORKSPACE_MONTHLY', workspaceId, limitUsd: 0, action: 'ALERT' },
    });

    const result = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      attribution: { workspaceId },
      execute: async () => ({ payload: null }),
      mock: () => ({ payload: 'x', usage: { inputTokens: 100, outputTokens: 100 } }),
    });

    expect(result.violations.map((v) => v.action)).toContain('ALERT');
    const notifications = await prisma.notification.count({ where: { type: 'spend_cap.alert' } });
    expect(notifications).toBeGreaterThan(0);
    await prisma.notification.deleteMany({ where: { type: 'spend_cap.alert' } });
  });

  it('only applies the free-check cap to free checks', async () => {
    const forScan = await evaluateSpendCaps({ workspaceId: null, kind: 'SCAN' });
    expect(forScan.some((v) => v.scope === 'FREE_CHECK_DAILY')).toBe(false);
  });

  it('does not leak one workspace cap into another', async () => {
    await prisma.spendCap.create({
      data: { scope: 'WORKSPACE_MONTHLY', workspaceId, limitUsd: 0, action: 'BLOCK' },
    });

    await expect(
      callAi({
        provider: PROVIDER,
        model: MODEL,
        kind: 'SCAN',
        attribution: { workspaceId },
        execute: async () => ({ payload: null }),
        mock: () => ({ payload: 'x' }),
      }),
    ).rejects.toBeInstanceOf(SpendCapExceeded);

    const other = await callAi({
      provider: PROVIDER,
      model: MODEL,
      kind: 'SCAN',
      attribution: { workspaceId: otherWorkspaceId },
      execute: async () => ({ payload: null }),
      mock: () => ({ payload: 'ok' }),
    });
    expect(other.payload).toBe('ok');
  });
});

it('SpendCapExceeded carries the numbers the admin needs', () => {
  const error = new SpendCapExceeded({
    scope: 'GLOBAL_DAILY',
    action: 'BLOCK',
    limitUsd: 30,
    spentUsd: 31.25,
    workspaceId: null,
  });
  expect(error.message).toContain('$31.25');
  expect(error.message).toContain('$30.00');
  expect(error.scope).toBe('GLOBAL_DAILY');
});
