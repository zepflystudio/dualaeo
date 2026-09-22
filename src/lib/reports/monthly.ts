import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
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

  const { can } = await import('@/lib/entitlements');
  for (const workspace of workspaces) {
    // Only plans that include the monthly PDF get it.
    if (!(await can(workspace.id, 'monthly_report_pdf'))) continue;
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
    const month = since.toISOString().slice(0, 7);

    for (const membership of workspace.memberships) {
      const result = await sendTemplate({
        to: membership.user.email,
        template: 'monthly-report',
        workspaceId: workspace.id,
        payload: {
          businessName: workspace.name,
          month,
          startScore: first,
          endScore: last,
          published,
          reportUrl: `${appUrl()}/api/workspaces/${workspace.id}/report.pdf?month=${month}`,
          dashboardUrl: `${appUrl()}/app/${workspace.id}`,
        },
      });
      if (result.ok) emails += 1;
    }
  }

  return { workspaces: workspaces.length, emails };
}
