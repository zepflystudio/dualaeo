import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/env';

/**
 * Monthly recap for every active workspace (or one, when given). The PDF
 * attachment is added in P9 with the rest of the email work.
 */
export async function sendMonthlyReports(
  input: { workspaceId?: string } = {},
): Promise<{ workspaces: number; emails: number }> {
  const workspaces = await prisma.workspace.findMany({
    where: input.workspaceId ? { id: input.workspaceId } : { status: { in: ['ACTIVE', 'TRIAL'] } },
    include: { memberships: { include: { user: { select: { email: true } } } } },
  });

  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 1, 1);
  since.setUTCHours(0, 0, 0, 0);

  let emails = 0;

  for (const workspace of workspaces) {
    const [runs, published] = await Promise.all([
      prisma.scanRun.findMany({
        where: { workspaceId: workspace.id, createdAt: { gte: since }, score: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: { score: true, createdAt: true },
      }),
      prisma.asset.count({
        where: { workspaceId: workspace.id, status: 'PUBLISHED', publishedAt: { gte: since } },
      }),
    ]);

    if (runs.length === 0) continue;

    const first = runs[0].score ?? 0;
    const last = runs[runs.length - 1].score ?? 0;
    const html = [
      `<h2>${workspace.name} — monthly AI visibility report</h2>`,
      `<p>Visibility moved from ${first}/100 to ${last}/100 across ${runs.length} scans.</p>`,
      `<p>${published} asset(s) published in the period.</p>`,
      `<p><a href="${appUrl()}/app/${workspace.id}">Open the dashboard</a></p>`,
    ].join('\n');

    for (const membership of workspace.memberships) {
      const result = await sendEmail({
        to: membership.user.email,
        subject: `${workspace.name}: monthly AI visibility report`,
        html,
        template: 'monthly-report',
        workspaceId: workspace.id,
      });
      if (result.ok) emails += 1;
    }
  }

  return { workspaces: workspaces.length, emails };
}
