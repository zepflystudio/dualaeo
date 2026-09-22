import { z } from 'zod';
import { csvResponse, toCsv } from '@/lib/admin/csv';
import { getWorkspaceEconomics, lastNDays } from '@/lib/admin/metrics';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

const DATASETS = ['cost-logs', 'workspace-economics', 'leads', 'payments'] as const;
type Dataset = (typeof DATASETS)[number];

const paramsSchema = z.object({ dataset: z.enum(DATASETS) });
const querySchema = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/** Every admin table that is worth exporting comes through here. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ dataset: string }> },
): Promise<Response> {
  await requireRole(['SUPER_ADMIN']);

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return new Response('Unknown dataset.', { status: 404 });

  const query = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  const days = query.success ? query.data.days : 30;
  const window = lastNDays(days);
  const stamp = new Date().toISOString().slice(0, 10);

  const rows = await load(parsed.data.dataset, window);
  return csvResponse(`${parsed.data.dataset}-${stamp}.csv`, toCsv(rows));
}

async function load(
  dataset: Dataset,
  window: { from: Date; to: Date },
): Promise<Record<string, unknown>[]> {
  if (dataset === 'cost-logs') {
    const logs = await prisma.costLog.findMany({
      where: { createdAt: { gte: window.from, lt: window.to } },
      orderBy: { createdAt: 'desc' },
      take: 50_000,
      include: {
        workspace: { select: { name: true, domain: true } },
        lead: { select: { domain: true } },
        user: { select: { email: true } },
      },
    });
    return logs.map((log) => ({
      createdAt: log.createdAt.toISOString(),
      workspace: log.workspace?.name ?? '',
      domain: log.workspace?.domain ?? log.lead?.domain ?? '',
      user: log.user?.email ?? '',
      jobId: log.jobId,
      provider: log.provider,
      model: log.model,
      kind: log.kind,
      cached: log.cached,
      inputTokens: log.inputTokens,
      outputTokens: log.outputTokens,
      requests: log.requests,
      costUsd: Number(log.costUsd).toFixed(6),
    }));
  }

  if (dataset === 'workspace-economics') {
    const rows = await getWorkspaceEconomics();
    return rows.map((row) => ({
      workspace: row.name,
      domain: row.domain,
      plan: row.planName ?? '',
      revenueUsd: row.revenueUsd.toFixed(2),
      aiCostUsd: row.aiCostUsd.toFixed(6),
      teamHours: row.teamHours,
      teamCostUsd: row.teamCostUsd.toFixed(2),
      grossMarginPct: row.grossMarginPct ?? '',
      costRatioPct: row.costRatio === null ? '' : Math.round(row.costRatio * 100),
      flagged: row.flagged,
      previousMonthCostUsd: row.previousCostUsd.toFixed(6),
      costTrendPct: row.costTrendPct ?? '',
    }));
  }

  if (dataset === 'leads') {
    const leads = await prisma.lead.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50_000,
      include: { convertedWorkspace: { select: { name: true } }, industry: { select: { name: true } } },
    });
    return leads.map((lead) => ({
      createdAt: lead.createdAt.toISOString(),
      email: lead.email,
      businessName: lead.businessName,
      domain: lead.domain,
      country: lead.country,
      region: lead.region ?? '',
      city: lead.city ?? '',
      industry: lead.industry?.name ?? '',
      score: lead.score ?? '',
      source: lead.source,
      emailVerified: lead.emailVerifiedAt ? 'yes' : 'no',
      converted: lead.convertedWorkspace?.name ?? '',
      utm: lead.utm,
    }));
  }

  const payments = await prisma.payment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50_000,
    include: { workspace: { select: { name: true } } },
  });
  return payments.map((payment) => ({
    createdAt: payment.createdAt.toISOString(),
    workspace: payment.workspace?.name ?? '',
    provider: payment.provider,
    providerId: payment.providerId,
    kind: payment.kind,
    status: payment.status,
    amount: Number(payment.amount).toFixed(2),
    currency: payment.currency,
    email: payment.email ?? '',
  }));
}
