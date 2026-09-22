import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';

export type BriefSummary = {
  workspaceId: string;
  scanRunId: string;
  score: number;
  previousScore: number | null;
  delta: number | null;
  mentionedPrompts: number;
  totalPrompts: number;
  topCompetitors: string[];
  shipped: { title: string; url: string | null }[];
  awaitingApproval: number;
};

/** Everything the Monday email says, also used by the dashboard. */
export async function buildBriefSummary(input: {
  workspaceId: string;
  scanRunId: string;
}): Promise<BriefSummary> {
  const [scanRun, previous, results, competitors, shipped, awaiting] = await Promise.all([
    prisma.scanRun.findUniqueOrThrow({ where: { id: input.scanRunId } }),
    prisma.scanRun.findFirst({
      where: {
        workspaceId: input.workspaceId,
        kind: 'WEEKLY',
        status: { in: ['COMPLETED', 'PARTIAL'] },
        id: { not: input.scanRunId },
      },
      orderBy: { createdAt: 'desc' },
      select: { score: true },
    }),
    prisma.scanResult.findMany({
      where: { scanRunId: input.scanRunId },
      select: { mentioned: true, promptText: true },
    }),
    prisma.competitor.findMany({
      where: { workspaceId: input.workspaceId },
      orderBy: { mentionCount: 'desc' },
      take: 3,
      select: { name: true },
    }),
    prisma.asset.findMany({
      where: {
        workspaceId: input.workspaceId,
        status: 'PUBLISHED',
        publishedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
      select: { title: true, publishedUrl: true },
      take: 10,
    }),
    prisma.asset.count({
      where: { workspaceId: input.workspaceId, status: 'TEAM_APPROVED' },
    }),
  ]);

  const uniquePrompts = new Set(results.map((result) => result.promptText));
  const mentionedPrompts = new Set(
    results.filter((result) => result.mentioned).map((result) => result.promptText),
  );

  const score = scanRun.score ?? 0;
  const previousScore = previous?.score ?? null;

  return {
    workspaceId: input.workspaceId,
    scanRunId: input.scanRunId,
    score,
    previousScore,
    delta: previousScore === null ? null : score - previousScore,
    mentionedPrompts: mentionedPrompts.size,
    totalPrompts: uniquePrompts.size,
    topCompetitors: competitors.map((competitor) => competitor.name),
    shipped: shipped.map((asset) => ({ title: asset.title, url: asset.publishedUrl })),
    awaitingApproval: awaiting,
  };
}

/** Sends the Monday brief to every member of the workspace. */
export async function sendMondayBrief(input: {
  workspaceId: string;
  scanRunId: string;
}): Promise<{ sent: number; score: number }> {
  const { can } = await import('@/lib/entitlements');
  if (!(await can(input.workspaceId, 'weekly_brief_email'))) return { sent: 0, score: 0 };
  const summary = await buildBriefSummary(input);
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: input.workspaceId },
    include: { memberships: { include: { user: { select: { email: true } } } } },
  });

  let sent = 0;
  for (const membership of workspace.memberships) {
    const result = await sendTemplate({
      to: membership.user.email,
      template: 'monday-brief',
      workspaceId: workspace.id,
      payload: {
        businessName: workspace.name,
        score: summary.score,
        delta: summary.delta,
        mentionedPrompts: summary.mentionedPrompts,
        totalPrompts: summary.totalPrompts,
        competitors: summary.topCompetitors,
        shipped: summary.shipped,
        awaitingApproval: summary.awaitingApproval,
        dashboardUrl: `${appUrl()}/app/${input.workspaceId}`,
      },
    });
    if (result.ok) sent += 1;
  }

  return { sent, score: summary.score };
}
