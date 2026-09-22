import { z } from 'zod';
import { BRAND } from '@/content/marketing';
import { ASSET_TYPE_LABEL } from '@/lib/dashboard/queries';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { renderReportPdf, type PdfBlock } from '@/lib/pdf/report';
import { scoreBand } from '@/lib/scan/scorer';
import { requireUser } from '@/lib/session';
import { ForbiddenError, NotFoundError, resolveWorkspaceAccess } from '@/lib/workspace';
import { locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
});

/** Monthly report for a workspace. Tenant-checked like every other read. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> },
): Promise<Response> {
  const user = await requireUser();
  const { workspaceId } = await params;

  const query = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) return new Response('Invalid month.', { status: 400 });

  let workspace;
  try {
    ({ workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId));
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) {
      return new Response('Not found.', { status: 404 });
    }
    throw error;
  }

  // Paid feature: the monthly PDF (or the audit PDF for one-time audits).
  const { can } = await import('@/lib/entitlements');
  if (!(await can(workspace.id, 'monthly_report_pdf')) && !(await can(workspace.id, 'audit_report_pdf'))) {
    return new Response('Your plan does not include PDF reports.', { status: 403 });
  }

  const month = query.data.month ?? new Date().toISOString().slice(0, 7);
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const [runs, published, competitors] = await Promise.all([
    prisma.scanRun.findMany({
      where: {
        workspaceId,
        createdAt: { gte: start, lt: end },
        status: { in: ['COMPLETED', 'PARTIAL'] },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, score: true, createdAt: true },
    }),
    prisma.asset.findMany({
      where: { workspaceId, status: 'PUBLISHED', publishedAt: { gte: start, lt: end } },
      orderBy: { publishedAt: 'asc' },
      select: { title: true, type: true, publishedUrl: true },
    }),
    prisma.competitor.findMany({
      where: { workspaceId },
      orderBy: { mentionCount: 'desc' },
      take: 5,
    }),
  ]);

  const first = runs[0]?.score ?? 0;
  const last = runs[runs.length - 1]?.score ?? first;

  const blocks: PdfBlock[] = [
    { kind: 'title', text: `${workspace.name} — monthly report` },
    { kind: 'subtitle', text: `${workspace.domain} · ${month} · ${locationLine(workspace)}` },
    { kind: 'score', score: last, label: scoreBand(last).label },

    { kind: 'heading', text: 'Movement' },
    { kind: 'kv', label: 'Start of month', value: `${first}/100` },
    { kind: 'kv', label: 'End of month', value: `${last}/100` },
    { kind: 'kv', label: 'Change', value: `${last - first >= 0 ? '+' : ''}${last - first} points` },
    { kind: 'kv', label: 'Scans run', value: String(runs.length) },

    { kind: 'heading', text: `Published this month (${published.length})` },
    ...(published.length > 0
      ? published.map(
          (asset): PdfBlock => ({
            kind: 'bullet',
            text: `${asset.title} — ${ASSET_TYPE_LABEL[asset.type] ?? asset.type}${asset.publishedUrl ? ` (${asset.publishedUrl})` : ''}`,
          }),
        )
      : [{ kind: 'paragraph', text: 'Nothing published this month.' } as PdfBlock]),

    { kind: 'heading', text: 'Most recommended competitors' },
    ...(competitors.length > 0
      ? competitors.map(
          (competitor): PdfBlock => ({
            kind: 'bullet',
            text: `${competitor.name} — named ${competitor.mentionCount} times`,
          }),
        )
      : [{ kind: 'paragraph', text: 'No competitors recorded.' } as PdfBlock]),

    { kind: 'heading', text: 'Important' },
    { kind: 'paragraph', text: BRAND.disclaimer },
  ];

  const pdf = await renderReportPdf({
    blocks,
    footer: `${BRAND.name} · ${appUrl()} · ${workspace.domain} · ${month}`,
  });

  return new Response(pdf as BodyInit, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${workspace.domain}-${month}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}
