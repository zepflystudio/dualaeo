import { prisma } from '@/lib/db';
import { scoreBand, scoreByEngine } from '@/lib/scan/scorer';
import type { AuditFinding } from '@/lib/scan/site-audit';
import type { ScanStatus } from '@/generated/prisma/enums';
import { locationLine, placeLabel, subjectFromLead } from '@/lib/business';

export type FreeCheckStatus = {
  leadId: string;
  scanRunId: string | null;
  status: ScanStatus | 'QUEUED';
  /** 0–100 progress for the waiting screen. */
  progress: number;
  done: number;
  total: number;
  unlocked: boolean;
};

export type EngineResultRow = {
  engineKey: string;
  displayName: string;
  score: number;
  mentionRate: number;
  results: number;
};

export type PromptOutcome = {
  prompt: string;
  won: boolean;
  bestPosition: number | null;
  engines: number;
};

export type FreeCheckReport = {
  leadId: string;
  businessName: string;
  domain: string;
  /** "Austin, TX · US" or "United Kingdom". */
  location: string;
  /** Short place for sentences: the city for local businesses, else the country. */
  place: string;
  industry: string;
  status: ScanStatus;
  score: number;
  band: ReturnType<typeof scoreBand>;
  engines: EngineResultRow[];
  prompts: PromptOutcome[];
  competitors: { name: string; mentions: number }[];
  quote: { engine: string; prompt: string; text: string } | null;
  audit: {
    score: number;
    llmsTxt: boolean;
    robotsBlocks: string[];
    schemaFound: string[];
    findings: AuditFinding[];
  } | null;
  unlocked: boolean;
  profileSlug: string | null;
};

/** The lead is "unlocked" once they have verified their email via magic link. */
export async function isUnlocked(leadId: string): Promise<boolean> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { email: true, emailVerifiedAt: true },
  });
  if (!lead) return false;
  if (lead.emailVerifiedAt) return true;

  // Signing in with the same address counts as verifying it.
  const user = await prisma.user.findUnique({
    where: { email: lead.email },
    select: { emailVerified: true },
  });
  return Boolean(user?.emailVerified);
}

export async function getFreeCheckStatus(leadId: string): Promise<FreeCheckStatus | null> {
  const scanRun = await prisma.scanRun.findFirst({
    where: { leadId, kind: 'FREE' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true },
  });
  if (!scanRun) return null;

  const done = await prisma.scanResult.count({ where: { scanRunId: scanRun.id } });
  const { freeCheckPlan } = await import('@/lib/scan/run');
  const plan = await freeCheckPlan();
  const engineCount = plan.engineKeys?.length ?? (await prisma.engine.count({ where: { enabled: true } }));
  const total = Math.max(1, plan.promptLimit * engineCount);
  const finished = scanRun.status === 'COMPLETED' || scanRun.status === 'PARTIAL';

  return {
    leadId,
    scanRunId: scanRun.id,
    status: scanRun.status,
    progress: finished ? 100 : Math.min(95, Math.round((done / total) * 100)),
    done,
    total,
    unlocked: await isUnlocked(leadId),
  };
}

/**
 * Everything the teaser and the unlocked report show. The locked parts (the
 * action plan) are assembled separately so they never reach a locked page.
 */
export async function buildFreeCheckReport(leadId: string): Promise<FreeCheckReport | null> {
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, include: { industry: true } });
  if (!lead) return null;

  const scanRun = await prisma.scanRun.findFirst({
    where: { leadId, kind: 'FREE' },
    orderBy: { createdAt: 'desc' },
    include: { siteAudit: true },
  });
  if (!scanRun) return null;

  const [results, engines, profile] = await Promise.all([
    prisma.scanResult.findMany({
      where: { scanRunId: scanRun.id },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.engine.findMany({ select: { id: true, key: true, displayName: true } }),
    prisma.publicProfile.findFirst({ where: { leadId }, select: { slug: true } }),
  ]);

  const engineById = new Map(engines.map((engine) => [engine.id, engine]));

  const breakdown = scoreByEngine(
    results.map((result) => ({
      engineId: result.engineId,
      engineKey: engineById.get(result.engineId)?.key ?? 'unknown',
      displayName: engineById.get(result.engineId)?.displayName ?? 'Unknown',
      engineWeight: 1,
      mentioned: result.mentioned,
      position: result.position,
      sentiment: result.sentiment,
    })),
  );

  const byPrompt = new Map<string, { won: boolean; bestPosition: number | null; engines: number }>();
  for (const result of results) {
    const entry = byPrompt.get(result.promptText) ?? {
      won: false,
      bestPosition: null,
      engines: 0,
    };
    entry.engines += 1;
    if (result.mentioned) {
      entry.won = true;
      if (result.position !== null) {
        entry.bestPosition =
          entry.bestPosition === null ? result.position : Math.min(entry.bestPosition, result.position);
      }
    }
    byPrompt.set(result.promptText, entry);
  }

  const competitorCounts = new Map<string, number>();
  for (const result of results) {
    const names = Array.isArray(result.competitors) ? (result.competitors as string[]) : [];
    for (const name of names) competitorCounts.set(name, (competitorCounts.get(name) ?? 0) + 1);
  }

  // One real quote: prefer an answer that names a competitor instead of them.
  const quoteSource =
    results.find((result) => !result.mentioned && result.excerpt.length > 80) ??
    results.find((result) => result.excerpt.length > 80) ??
    null;

  return {
    leadId,
    businessName: lead.businessName,
    domain: lead.domain,
    location: locationLine(lead),
    place: placeLabel(subjectFromLead(lead)),
    industry: lead.industry?.name ?? '',
    status: scanRun.status,
    score: scanRun.score ?? 0,
    band: scoreBand(scanRun.score ?? 0),
    engines: breakdown.map((row) => ({
      engineKey: row.engineKey,
      displayName: row.displayName,
      score: row.score,
      mentionRate: row.mentionRate,
      results: row.results,
    })),
    prompts: [...byPrompt.entries()].map(([prompt, value]) => ({ prompt, ...value })),
    competitors: [...competitorCounts.entries()]
      .map(([name, mentions]) => ({ name, mentions }))
      .sort((a, b) => b.mentions - a.mentions)
      .slice(0, 5),
    quote: quoteSource
      ? {
          engine: engineById.get(quoteSource.engineId)?.displayName ?? 'AI assistant',
          prompt: quoteSource.promptText,
          text: quoteSource.excerpt.slice(0, 600),
        }
      : null,
    audit: scanRun.siteAudit
      ? {
          score: scanRun.siteAudit.score,
          llmsTxt: scanRun.siteAudit.llmsTxt,
          robotsBlocks: asStringArray(scanRun.siteAudit.robotsBlocks),
          schemaFound: asStringArray(scanRun.siteAudit.schemaFound),
          findings: (scanRun.siteAudit.findings ?? []) as AuditFinding[],
        }
      : null,
    unlocked: await isUnlocked(leadId),
    profileSlug: profile?.slug ?? null,
  };
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export type LockedPlanItem = { rank: number; title: string; why: string; impact: string };

/** The action plan stays behind the paywall — only its shape is teased. */
export async function buildLockedPlan(leadId: string): Promise<LockedPlanItem[]> {
  const report = await buildFreeCheckReport(leadId);
  if (!report) return [];

  const { buildPlan } = await import('@/lib/assets/generate');
  return buildPlan({
    findings: report.audit?.findings ?? [],
    lostPrompts: report.prompts.filter((prompt) => !prompt.won).map((prompt) => prompt.prompt),
    competitors: report.competitors.map((competitor) => competitor.name),
  }).map((item) => ({ rank: item.rank, title: item.title, why: item.why, impact: item.impact }));
}

/** Emails the report link (used for waitlisted checks that ran the next day). */
export async function sendFreeCheckReportEmail(leadId: string): Promise<void> {
  const [{ sendTemplate }, { appUrl }] = await Promise.all([import('@/lib/email'), import('@/lib/env')]);
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return;
  const run = await prisma.scanRun.findFirst({ where: { leadId, kind: 'FREE' }, orderBy: { createdAt: 'desc' } });
  await sendTemplate({
    to: lead.email,
    template: 'free-check-report',
    payload: { businessName: lead.businessName, domain: lead.domain, score: run?.score ?? 0, reportUrl: `${appUrl()}/check/${lead.id}` },
  });
}
