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
import { localeOf, subjectFromLead, subjectFromWorkspace } from '@/lib/business';
import { getEntitlements, limitOf, planGrants } from '@/lib/entitlements';
import { getSetting, SETTING_KEYS } from '@/lib/settings';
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
    // An explicit list (even an empty one) is honoured; undefined means every enabled engine.
    where: { enabled: true, ...(keys ? { key: { in: keys } } : {}) },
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
  const { subject, workspaceId, leadId, promptRows, engineKeys, promptLimit } =
    await resolveTarget(options);
  const locale = options.locale ?? localeOf(subject);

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
    city: subject.isLocal ? (subject.city ?? undefined) : undefined,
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
  // New competitors are only tracked up to the plan's limit; known ones keep counting.
  const cap = limitOf(await getEntitlements(workspaceId), 'competitors_tracked');
  let tracked = await prisma.competitor.count({ where: { workspaceId } });
  const known = new Set(
    (await prisma.competitor.findMany({ where: { workspaceId }, select: { name: true } })).map((row) => row.name),
  );
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [name, mentionCount] of ranked) {
    if (!known.has(name)) {
      if (cap !== null && tracked >= cap) continue;
      tracked += 1;
    }
    await prisma.competitor.upsert({
      where: { workspaceId_name: { workspaceId, name } },
      create: { workspaceId, name, mentionCount },
      update: { mentionCount: { increment: mentionCount } },
    });
  }
}

/** A safety ceiling for "unlimited" prompt plans; not a plan limit. */
const UNLIMITED_PROMPT_CEILING = 500;

/** The first `count` enabled engines in admin order. null = all of them. */
export async function engineKeysForLimit(count: number | null): Promise<string[]> {
  const engines = await loadEngines();
  return (count === null ? engines : engines.slice(0, Math.max(0, count))).map((engine) => engine.key);
}

/**
 * Prompt and engine limits for the free check: the `free` Plan's features,
 * run on the engines listed in the free-check setting (in that order).
 */
export async function freeCheckPlan(): Promise<{
  promptLimit: number;
  engineKeys: string[] | undefined;
}> {
  const free = await planGrants({ key: 'free' });
  const prompts = free?.grants.tracked_prompts;
  const engines = free?.grants.engines;
  const promptLimit = prompts?.enabled ? (prompts.limit ?? UNLIMITED_PROMPT_CEILING) : 0;
  const engineLimit = engines?.enabled ? engines.limit : 0;

  const configured = await getSetting<string[]>(SETTING_KEYS.freeCheckEngines, []).catch(() => []);
  const available = new Set((await loadEngines()).map((engine) => engine.key));
  const ordered = (Array.isArray(configured) ? configured : []).filter((key) => available.has(key));
  const pool = ordered.length > 0 ? ordered : [...available];

  return {
    promptLimit,
    engineKeys: engineLimit === null ? pool : pool.slice(0, engineLimit),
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
    const lead = await prisma.lead.findUniqueOrThrow({
      where: { id: options.target.leadId },
      include: { industry: true },
    });
    const { renderTemplates, templatesFor } = await import('./prompts');
    // The free tier's limits are a Plan row like every other tier.
    const freePlan = await freeCheckPlan();
    const business = subjectFromLead(lead);

    return {
      subject: { ...business, brandNames: [lead.businessName], competitors: [] },
      workspaceId: null,
      leadId: lead.id,
      promptRows: renderTemplates(templatesFor(lead.industry), business).map((text) => ({ id: null, text })),
      engineKeys: freePlan.engineKeys,
      promptLimit: freePlan.promptLimit,
    };
  }

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: options.target.workspaceId },
    include: { industry: true, competitors: { orderBy: { mentionCount: 'desc' }, take: 5 } },
  });
  const { ensureWorkspacePrompts, templatesFor } = await import('./prompts');

  const entitlements = await getEntitlements(workspace.id);
  const promptCap = limitOf(entitlements, 'tracked_prompts');
  const promptLimit = promptCap ?? UNLIMITED_PROMPT_CEILING;
  const business = subjectFromWorkspace(workspace);
  const prompts = await ensureWorkspacePrompts({
    workspaceId: workspace.id,
    subject: business,
    templates: templatesFor(workspace.industry),
    limit: promptLimit,
  });

  return {
    subject: {
      ...business,
      brandNames: workspace.brandNames.length > 0 ? workspace.brandNames : [workspace.name],
      competitors: workspace.competitors.map((competitor) => competitor.name),
    },
    workspaceId: workspace.id,
    leadId: null,
    promptRows: prompts,
    engineKeys: await engineKeysForLimit(limitOf(entitlements, 'engines')),
    promptLimit,
  };
}
