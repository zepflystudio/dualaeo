import { prisma } from '@/lib/db';
import { scoreBand, scoreByEngine } from '@/lib/scan/scorer';
import type { AuditFinding } from '@/lib/scan/site-audit';
import type { AssetStatus } from '@/generated/prisma/enums';

/**
 * Read models for the client dashboard. Everything here is safe to show a
 * client: no costs, no provider payloads, no internal tasks or team notes.
 */

export type ScoreTrendPoint = { date: string; score: number };

export type DashboardOverview = {
  score: number;
  band: ReturnType<typeof scoreBand>;
  delta: number | null;
  lastScanAt: Date | null;
  trend: ScoreTrendPoint[];
  engines: { engineKey: string; displayName: string; score: number; mentionRate: number }[];
  promptsWon: number;
  promptsTotal: number;
  competitors: { name: string; mentions: number }[];
  shippedThisWeek: { id: string; title: string; type: string; publishedUrl: string | null; publishedAt: Date | null }[];
  awaitingApproval: number;
  auditScore: number | null;
  auditFindings: AuditFinding[];
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export async function getDashboardOverview(workspaceId: string): Promise<DashboardOverview> {
  const runs = await prisma.scanRun.findMany({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] }, score: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: 12,
    select: { id: true, score: true, createdAt: true },
  });

  const latest = runs[0] ?? null;
  const previous = runs[1] ?? null;

  const [results, engines, competitors, shipped, awaiting, audit] = await Promise.all([
    latest
      ? prisma.scanResult.findMany({
          where: { scanRunId: latest.id },
          select: {
            engineId: true,
            mentioned: true,
            position: true,
            sentiment: true,
            promptText: true,
          },
        })
      : Promise.resolve([]),
    prisma.engine.findMany({ select: { id: true, key: true, displayName: true } }),
    prisma.competitor.findMany({
      where: { workspaceId },
      orderBy: { mentionCount: 'desc' },
      take: 6,
      select: { name: true, mentionCount: true },
    }),
    prisma.asset.findMany({
      where: {
        workspaceId,
        status: 'PUBLISHED',
        publishedAt: { gte: new Date(Date.now() - WEEK_MS) },
      },
      orderBy: { publishedAt: 'desc' },
      select: { id: true, title: true, type: true, publishedUrl: true, publishedAt: true },
    }),
    prisma.asset.count({ where: { workspaceId, status: 'TEAM_APPROVED' } }),
    latest
      ? prisma.siteAudit.findUnique({
          where: { scanRunId: latest.id },
          select: { score: true, findings: true },
        })
      : Promise.resolve(null),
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

  const prompts = new Set(results.map((result) => result.promptText));
  const won = new Set(
    results.filter((result) => result.mentioned).map((result) => result.promptText),
  );

  const score = latest?.score ?? 0;

  return {
    score,
    band: scoreBand(score),
    delta: previous?.score != null ? score - previous.score : null,
    lastScanAt: latest?.createdAt ?? null,
    trend: [...runs]
      .reverse()
      .map((run) => ({ date: run.createdAt.toISOString().slice(0, 10), score: run.score ?? 0 })),
    engines: breakdown.map((row) => ({
      engineKey: row.engineKey,
      displayName: row.displayName,
      score: row.score,
      mentionRate: row.mentionRate,
    })),
    promptsWon: won.size,
    promptsTotal: prompts.size,
    competitors: competitors.map((competitor) => ({
      name: competitor.name,
      mentions: competitor.mentionCount,
    })),
    shippedThisWeek: shipped,
    awaitingApproval: awaiting,
    auditScore: audit?.score ?? null,
    auditFindings: (audit?.findings ?? []) as AuditFinding[],
  };
}

export type QuestionRow = {
  prompt: string;
  won: boolean;
  bestPosition: number | null;
  perEngine: { displayName: string; mentioned: boolean; position: number | null }[];
};

export async function getQuestionBreakdown(workspaceId: string): Promise<QuestionRow[]> {
  const latest = await prisma.scanRun.findFirst({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] } },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!latest) return [];

  const [results, engines] = await Promise.all([
    prisma.scanResult.findMany({
      where: { scanRunId: latest.id },
      select: { engineId: true, promptText: true, mentioned: true, position: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.engine.findMany({ select: { id: true, displayName: true, sortOrder: true } }),
  ]);

  const engineById = new Map(engines.map((engine) => [engine.id, engine]));
  const byPrompt = new Map<string, QuestionRow>();

  for (const result of results) {
    const row = byPrompt.get(result.promptText) ?? {
      prompt: result.promptText,
      won: false,
      bestPosition: null,
      perEngine: [],
    };
    row.perEngine.push({
      displayName: engineById.get(result.engineId)?.displayName ?? 'Unknown',
      mentioned: result.mentioned,
      position: result.position,
    });
    if (result.mentioned) {
      row.won = true;
      if (result.position !== null) {
        row.bestPosition =
          row.bestPosition === null ? result.position : Math.min(row.bestPosition, result.position);
      }
    }
    byPrompt.set(result.promptText, row);
  }

  return [...byPrompt.values()].sort((a, b) => Number(a.won) - Number(b.won));
}

export type CompetitorRow = {
  name: string;
  domain: string;
  mentions: number;
  shareOfVoice: number;
  /** One representative line from an answer that names them. */
  why: string | null;
};

export async function getCompetitorBreakdown(workspaceId: string): Promise<CompetitorRow[]> {
  const competitors = await prisma.competitor.findMany({
    where: { workspaceId },
    orderBy: { mentionCount: 'desc' },
    take: 10,
  });
  if (competitors.length === 0) return [];

  const total = competitors.reduce((sum, competitor) => sum + competitor.mentionCount, 0) || 1;

  const latest = await prisma.scanRun.findFirst({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] } },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

  const excerpts = latest
    ? await prisma.scanResult.findMany({
        where: { scanRunId: latest.id, mentioned: false },
        select: { excerpt: true, competitors: true },
        take: 40,
      })
    : [];

  return competitors.map((competitor) => {
    const match = excerpts.find((row) => {
      const names = Array.isArray(row.competitors) ? (row.competitors as string[]) : [];
      return names.includes(competitor.name);
    });
    return {
      name: competitor.name,
      domain: competitor.domain,
      mentions: competitor.mentionCount,
      shareOfVoice: Math.round((competitor.mentionCount / total) * 100),
      why: match ? summarise(match.excerpt, competitor.name) : null,
    };
  });
}

/** Pulls the sentence that names the competitor, so the client sees the reason. */
function summarise(excerpt: string, name: string): string | null {
  const sentence = excerpt
    .split(/(?<=[.!?])\s+|\n/)
    .map((line) => line.replace(/^\d+[.)]\s*/, '').replace(/\*\*/g, '').trim())
    .find((line) => line.toLowerCase().includes(name.toLowerCase()));
  return sentence ? sentence.slice(0, 240) : null;
}

export type TimelineEntry = {
  id: string;
  title: string;
  type: string;
  status: AssetStatus;
  publishedUrl: string | null;
  at: Date;
};

export async function getFixTimeline(workspaceId: string): Promise<TimelineEntry[]> {
  const assets = await prisma.asset.findMany({
    where: { workspaceId, status: { in: ['PUBLISHED', 'CLIENT_APPROVED', 'FAILED'] } },
    orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 50,
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      publishedUrl: true,
      publishedAt: true,
      updatedAt: true,
    },
  });

  return assets.map((asset) => ({
    id: asset.id,
    title: asset.title,
    type: asset.type,
    status: asset.status,
    publishedUrl: asset.publishedUrl,
    at: asset.publishedAt ?? asset.updatedAt,
  }));
}

export const ASSET_TYPE_LABEL: Record<string, string> = {
  SCHEMA: 'Schema markup',
  FAQ: 'FAQ block',
  LLMS_TXT: 'llms.txt',
  PAGE: 'Page',
  GBP_POST: 'Google Business Profile post',
  META: 'Meta description',
};

/** The client may auto-approve once the relationship is 90 days old. */
export const AUTO_APPROVE_UNLOCK_DAYS = 90;

export function autoApproveUnlocked(workspaceCreatedAt: Date, now: Date = new Date()): boolean {
  const days = (now.getTime() - workspaceCreatedAt.getTime()) / (24 * 60 * 60 * 1000);
  return days >= AUTO_APPROVE_UNLOCK_DAYS;
}
