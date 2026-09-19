import { getAdapter, hasAdapter, PROVIDER_CONCURRENCY } from '@/engines';
import type { EngineRow, ScanSubject } from '@/engines/types';
import {
  buildFreeCheckCacheKey,
  buildScanCacheKey,
  FREE_CHECK_TTL_SECONDS,
  WEEK_TTL_SECONDS,
} from '@/lib/ai/cache';
import { pLimit, withRetry } from '@/lib/concurrency';
import { SpendCapExceeded } from '@/lib/cost/spend-caps';
import { roundUsd } from '@/lib/cost/pricing';
import { prisma } from '@/lib/db';
import { parseAnswer } from './parser';
import { visibilityScore, type ScorableResult } from './scorer';
import { auditSite, type FetchLike } from './site-audit';
import type { ScanKind, ScanStatus } from '@/generated/prisma/enums';

export type ScanTarget =
  | { kind: 'WEEKLY' | 'AUDIT'; workspaceId: string }
  | { kind: 'FREE'; leadId: string };

export type RunScanOptions = {
  target: ScanTarget;
  /** Defaults to the plan's prompt limit (workspace) or the free-check setting. */
  promptLimit?: number;
  engineKeys?: string[];
  locale?: string;
  jobId?: string;
  fetchImpl?: FetchLike;
  /** Reuse an already-created ScanRun (the jobs do this so retries are idempotent). */
  scanRunId?: string;
};

export type RunScanResult = {
  scanRunId: string;
  status: ScanStatus;
  score: number;
  costUsd: number;
  resultCount: number;
  cachedCount: number;
  failures: number;
  siteAuditScore: number;
};

type PromptRow = { id: string | null; text: string };

async function loadEngines(keys?: string[]): Promise<EngineRow[]> {
  const engines = await prisma.engine.findMany({
    where: { enabled: true, ...(keys?.length ? { key: { in: keys } } : {}) },
    orderBy: { sortOrder: 'asc' },
  });
  return engines.filter((engine) => hasAdapter(engine.provider));
}

/**
 * Runs one scan end to end: prompts × engines through `callAi`, deterministic
 * parsing, a site audit, then the weighted score. Every provider call is
 * metered and cached by `lib/ai/call.ts`.
 */
export async function runScan(options: RunScanOptions): Promise<RunScanResult> {
  const locale = options.locale ?? 'en-US';
  const { subject, workspaceId, leadId, promptRows, engineKeys, promptLimit } =
    await resolveTarget(options);

  const engines = await loadEngines(options.engineKeys ?? engineKeys);
  const prompts = promptRows.slice(0, options.promptLimit ?? promptLimit);

  const scanRun = options.scanRunId
    ? await prisma.scanRun.update({
        where: { id: options.scanRunId },
        data: { status: 'RUNNING', startedAt: new Date() },
      })
    : await prisma.scanRun.create({
        data: {
          workspaceId,
          leadId,
          kind: options.target.kind as ScanKind,
          status: 'RUNNING',
          startedAt: new Date(),
        },
      });

  // A retry of the same run must not double-insert results.
  await prisma.scanResult.deleteMany({ where: { scanRunId: scanRun.id } });

  const attribution = { workspaceId, leadId, jobId: options.jobId ?? scanRun.id };
  const limiters = new Map<string, ReturnType<typeof pLimit>>();
  const limiterFor = (provider: string) => {
    let limiter = limiters.get(provider);
    if (!limiter) {
      limiter = pLimit(PROVIDER_CONCURRENCY[provider] ?? 3);
      limiters.set(provider, limiter);
    }
    return limiter;
  };

  let costUsd = 0;
  let cachedCount = 0;
  let failures = 0;
  let capped = false;
  const scorable: ScorableResult[] = [];
  const competitorCounts = new Map<string, number>();

  const tasks: Promise<void>[] = [];
  for (const engine of engines) {
    for (const prompt of prompts) {
      tasks.push(
        limiterFor(engine.provider)(async () => {
          if (capped) return;
          try {
            const cacheKey =
              options.target.kind === 'FREE'
                ? buildFreeCheckCacheKey({
                    engine: engine.key,
                    prompt: prompt.text,
                    locale,
                    domain: subject.domain,
                  })
                : buildScanCacheKey({ engine: engine.key, prompt: prompt.text, locale });

            const answer = await withRetry(
              () =>
                getAdapter(engine.provider).query(
                  engine,
                  { prompt: prompt.text, locale },
                  {
                    subject,
                    attribution,
                    costKind: options.target.kind === 'FREE' ? 'FREE_CHECK' : 'SCAN',
                    cacheKey,
                    cacheTtlSeconds:
                      options.target.kind === 'FREE' ? FREE_CHECK_TTL_SECONDS : WEEK_TTL_SECONDS,
                    mode: options.target.kind === 'FREE' ? 'live' : 'standard',
                  },
                ),
              { attempts: 3, shouldRetry: (error) => !(error instanceof SpendCapExceeded) },
            );

            const parsed = await parseAnswer({
              text: answer.text,
              citations: answer.citations,
              subject,
              attribution,
            });

            costUsd += answer.costUsd;
            if (answer.cached) cachedCount += 1;

            for (const competitor of parsed.competitors) {
              competitorCounts.set(competitor, (competitorCounts.get(competitor) ?? 0) + 1);
            }

            scorable.push({
              engineWeight: engine.weight,
              mentioned: parsed.mentioned,
              position: parsed.position,
              sentiment: parsed.sentiment,
            });

            await prisma.scanResult.create({
              data: {
                scanRunId: scanRun.id,
                engineId: engine.id,
                promptId: prompt.id,
                promptText: prompt.text,
                mentioned: parsed.mentioned,
                position: parsed.position,
                sentiment: parsed.sentiment,
                competitors: parsed.competitors,
                citations: answer.citations as unknown as object,
                excerpt: answer.text.slice(0, 1200),
                cacheKey,
                costUsd: roundUsd(answer.costUsd),
              },
            });
          } catch (error) {
            failures += 1;
            // A spend cap stops the whole run — continuing would only pile up failures.
            if (error instanceof SpendCapExceeded) capped = true;
          }
        }),
      );
    }
  }

  await Promise.all(tasks);

  const audit = await auditSite(subject.domain, {
    fetchImpl: options.fetchImpl,
    city: subject.city,
  });
  await prisma.siteAudit.upsert({
    where: { scanRunId: scanRun.id },
    create: {
      scanRunId: scanRun.id,
      robotsBlocks: audit.robotsBlocks,
      schemaFound: audit.schemaFound,
      llmsTxt: audit.llmsTxt,
      headings: audit.headings,
      findings: audit.findings as unknown as object,
      score: audit.score,
    },
    update: {
      robotsBlocks: audit.robotsBlocks,
      schemaFound: audit.schemaFound,
      llmsTxt: audit.llmsTxt,
      headings: audit.headings,
      findings: audit.findings as unknown as object,
      score: audit.score,
    },
  });

  if (workspaceId) await upsertCompetitors(workspaceId, competitorCounts);

  const score = visibilityScore(scorable);
  const status: ScanStatus =
    scorable.length === 0 ? 'FAILED' : failures > 0 || capped ? 'PARTIAL' : 'COMPLETED';

  await prisma.scanRun.update({
    where: { id: scanRun.id },
    data: {
      status,
      score,
      costUsd: roundUsd(costUsd),
      finishedAt: new Date(),
      error: capped ? 'Stopped early: spend cap reached.' : failures > 0 ? `${failures} engine calls failed.` : null,
    },
  });

  if (leadId) await prisma.lead.update({ where: { id: leadId }, data: { score } });

  return {
    scanRunId: scanRun.id,
    status,
    score,
    costUsd: roundUsd(costUsd),
    resultCount: scorable.length,
    cachedCount,
    failures,
    siteAuditScore: audit.score,
  };
}

async function upsertCompetitors(workspaceId: string, counts: Map<string, number>): Promise<void> {
  for (const [name, mentionCount] of counts) {
    await prisma.competitor.upsert({
      where: { workspaceId_name: { workspaceId, name } },
      create: { workspaceId, name, mentionCount },
      update: { mentionCount: { increment: mentionCount } },
    });
  }
}

/** Prompt and engine limits for the free check, read from the `free` Plan row. */
export async function freeCheckPlan(): Promise<{
  promptLimit: number;
  engineKeys: string[] | undefined;
}> {
  const plan = await prisma.plan.findUnique({ where: { key: 'free' } });
  if (!plan) return { promptLimit: 5, engineKeys: undefined };

  const engines = plan.engineIds.length
    ? await prisma.engine.findMany({
        where: { id: { in: plan.engineIds } },
        select: { key: true },
      })
    : [];

  return {
    promptLimit: plan.promptLimit,
    engineKeys: engines.length > 0 ? engines.map((engine) => engine.key) : undefined,
  };
}

async function resolveTarget(options: RunScanOptions): Promise<{
  subject: ScanSubject;
  workspaceId: string | null;
  leadId: string | null;
  promptRows: PromptRow[];
  engineKeys: string[] | undefined;
  promptLimit: number;
}> {
  if (options.target.kind === 'FREE') {
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: options.target.leadId } });
    const { renderTemplates } = await import('./prompts');
    // The free tier's limits are a Plan row like every other tier.
    const freePlan = await freeCheckPlan();

    return {
      subject: {
        brandNames: [lead.businessName],
        domain: lead.domain,
        city: lead.city,
        state: lead.state,
        category: lead.category,
        competitors: [],
      },
      workspaceId: null,
      leadId: lead.id,
      promptRows: renderTemplates({
        category: lead.category || 'home services',
        city: lead.city,
        state: lead.state,
      }).map((text) => ({ id: null, text })),
      engineKeys: freePlan.engineKeys,
      promptLimit: freePlan.promptLimit,
    };
  }

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: options.target.workspaceId },
    include: { plan: true, competitors: { orderBy: { mentionCount: 'desc' }, take: 5 } },
  });
  const { ensureWorkspacePrompts } = await import('./prompts');

  const promptLimit = workspace.plan?.promptLimit ?? 50;
  const prompts = await ensureWorkspacePrompts({
    workspaceId: workspace.id,
    subject: { category: workspace.category, city: workspace.city, state: workspace.state },
    limit: promptLimit,
  });

  const engineKeys = workspace.plan?.engineIds.length
    ? (
        await prisma.engine.findMany({
          where: { id: { in: workspace.plan.engineIds } },
          select: { key: true },
        })
      ).map((engine) => engine.key)
    : undefined;

  return {
    subject: {
      brandNames: workspace.brandNames.length > 0 ? workspace.brandNames : [workspace.name],
      domain: workspace.domain,
      city: workspace.city,
      state: workspace.state,
      category: workspace.category,
      competitors: workspace.competitors.map((competitor) => competitor.name),
    },
    workspaceId: workspace.id,
    leadId: null,
    promptRows: prompts,
    engineKeys,
    promptLimit,
  };
}
