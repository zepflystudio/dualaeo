import { prisma } from '@/lib/db';

/** Lead timeline events (spec 14.7). Recording one must never break a request. */
export type LeadEventType =
  | 'free_check'
  | 'report_view'
  | 'pricing_view'
  | 'tool_use'
  | 'email_sent'
  | 'email_unlock'
  | 'checkout_start'
  | 'purchase'
  | 'note';

export async function recordLeadEvent(
  leadId: string | null | undefined,
  type: LeadEventType,
  detail = '',
  meta: Record<string, unknown> = {},
): Promise<void> {
  if (!leadId) return;
  try {
    await prisma.leadEvent.create({ data: { leadId, type, detail, meta: meta as object } });
  } catch {
    // The timeline is a nice-to-have; never fail the caller.
  }
}

export type ScoredLead = {
  score: number;
  reasons: string[];
  hot: boolean;
};

/**
 * Lead score out of 100 from first-party signals only. "Hot" follows the
 * definition in spec 14.2: a weak AI visibility score plus real interest, or a
 * checkout started and not paid within 24 hours.
 */
export function scoreLead(input: {
  visibilityScore: number | null;
  events: { type: string; createdAt: Date }[];
  convertedWorkspaceId: string | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  now?: Date;
}): ScoredLead {
  const now = input.now ?? new Date();
  const types = new Set(input.events.map((event) => event.type));
  const reasons: string[] = [];
  let score = 0;

  if (input.visibilityScore !== null && input.visibilityScore < 40) {
    score += 30;
    reasons.push(`Low AI visibility (${input.visibilityScore})`);
  }
  if (types.has('report_view')) {
    score += 20;
    reasons.push('Opened the report');
  }
  if (types.has('pricing_view')) {
    score += 20;
    reasons.push('Viewed pricing');
  }
  if (types.has('tool_use')) {
    score += 10;
    reasons.push('Used a free tool');
  }
  if (input.emailVerifiedAt) {
    score += 5;
    reasons.push('Email verified');
  }

  const checkout = input.events.find((event) => event.type === 'checkout_start');
  const stalledCheckout =
    Boolean(checkout) && !input.convertedWorkspaceId && now.getTime() - (checkout as { createdAt: Date }).createdAt.getTime() > 86_400_000;
  if (checkout) {
    score += 25;
    reasons.push(stalledCheckout ? 'Checkout started, not paid in 24h' : 'Checkout started');
  }

  const ageDays = (now.getTime() - input.createdAt.getTime()) / 86_400_000;
  if (ageDays > 30) score -= 10;

  score = Math.max(0, Math.min(100, score));
  const hot =
    !input.convertedWorkspaceId &&
    (stalledCheckout ||
      (input.visibilityScore !== null && input.visibilityScore < 40 && types.has('report_view') && types.has('pricing_view')));

  return { score, reasons, hot };
}

/** The hot list for the Today page. */
export async function hotLeads(limit = 10, now: Date = new Date()) {
  const leads = await prisma.lead.findMany({
    where: { convertedWorkspaceId: null, createdAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { events: { select: { type: true, createdAt: true } } },
  });

  return leads
    .map((lead) => ({
      lead,
      scored: scoreLead({
        visibilityScore: lead.score,
        events: lead.events,
        convertedWorkspaceId: lead.convertedWorkspaceId,
        emailVerifiedAt: lead.emailVerifiedAt,
        createdAt: lead.createdAt,
        now,
      }),
    }))
    .filter((row) => row.scored.hot)
    .sort((a, b) => b.scored.score - a.scored.score)
    .slice(0, limit);
}
