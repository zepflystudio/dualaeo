import { prisma } from '@/lib/db';
import { toUsd } from '@/lib/admin/metrics';
import type { Prisma } from '@/generated/prisma/client';

/**
 * First-party funnel (spec 14.6.6): free checks and tool uses → emails →
 * checkouts started → paid → MRR. Everything comes from our own tables, so it
 * works without consent-gated analytics.
 */

export type FunnelFilters = {
  source?: string;
  medium?: string;
  campaign?: string;
  landing?: string;
  country?: string;
  from?: Date;
  to?: Date;
};

export type FunnelResult = {
  steps: { key: string; label: string; count: number; rate: number | null }[];
  mrrUsd: number;
  bySource: { source: string; leads: number; customers: number }[];
  byLanding: { landing: string; leads: number; customers: number }[];
};

function utmWhere(filters: FunnelFilters): Prisma.LeadWhereInput {
  const conditions: Prisma.LeadWhereInput[] = [];
  const utm: Record<string, string> = {};
  if (filters.source) utm.utm_source = filters.source;
  if (filters.medium) utm.utm_medium = filters.medium;
  if (filters.campaign) utm.utm_campaign = filters.campaign;
  if (filters.landing) utm.landing = filters.landing;
  for (const [key, value] of Object.entries(utm)) {
    conditions.push({ utm: { path: [key], equals: value } });
  }
  if (filters.country) conditions.push({ country: filters.country.toUpperCase() });
  if (filters.from || filters.to) {
    conditions.push({ createdAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } });
  }
  return conditions.length ? { AND: conditions } : {};
}

function utmValue(utm: unknown, key: string): string {
  const record = utm && typeof utm === 'object' ? (utm as Record<string, unknown>) : {};
  const value = record[key];
  return typeof value === 'string' && value ? value : 'direct';
}

export async function loadFunnel(filters: FunnelFilters = {}): Promise<FunnelResult> {
  const where = utmWhere(filters);
  const leads = await prisma.lead.findMany({
    where,
    select: { id: true, email: true, utm: true, source: true, emailVerifiedAt: true, convertedWorkspaceId: true, createdAt: true },
    take: 5000,
  });

  // CheckoutSession keeps the lead id inside details, so match on email too.
  const leadEmails = leads.length ? [...new Set(leads.map((lead) => lead.email))] : [];
  const checkouts = leadEmails.length
    ? await prisma.checkoutSession.findMany({ where: { email: { in: leadEmails } }, select: { id: true, email: true, status: true } })
    : [];

  const toolUses = leads.filter((lead) => lead.source.startsWith('tool:')).length;
  const freeChecks = leads.length - toolUses;
  // Every lead row starts with an email address, so captured emails equals leads.
  const emails = leads.length;
  const started = new Set(checkouts.map((session) => session.email)).size;
  const paid = leads.filter((lead) => lead.convertedWorkspaceId).length;

  const workspaceIds = leads.map((lead) => lead.convertedWorkspaceId).filter((id): id is string => Boolean(id));
  const mrrRows = workspaceIds.length
    ? await prisma.subscription.findMany({
        where: { workspaceId: { in: workspaceIds }, status: { in: ['ACTIVE', 'PAST_DUE'] } },
        select: { amount: true, currency: true, interval: true, plan: { select: { prices: { select: { currency: true, interval: true, amount: true } } } } },
      })
    : [];
  const mrrUsd = mrrRows.reduce((sum, row) => {
    const usd = toUsd(row);
    return sum + (row.interval === 'YEAR' ? usd / 12 : usd);
  }, 0);

  const group = (pick: (lead: (typeof leads)[number]) => string) => {
    const map = new Map<string, { leads: number; customers: number }>();
    for (const lead of leads) {
      const key = pick(lead);
      const row = map.get(key) ?? { leads: 0, customers: 0 };
      row.leads++;
      if (lead.convertedWorkspaceId) row.customers++;
      map.set(key, row);
    }
    return [...map.entries()].sort((a, b) => b[1].leads - a[1].leads).slice(0, 10);
  };

  const steps = [
    { key: 'checks', label: 'Free checks', count: freeChecks, rate: null as number | null },
    { key: 'tools', label: 'Tool uses', count: toolUses, rate: null as number | null },
    { key: 'emails', label: 'Emails captured', count: emails, rate: leads.length ? emails / leads.length : null },
    { key: 'checkout', label: 'Checkouts started', count: started, rate: emails ? started / emails : null },
    { key: 'paid', label: 'Paid', count: paid, rate: started ? paid / started : null },
  ];

  return {
    steps,
    mrrUsd,
    bySource: group((lead) => utmValue(lead.utm, 'utm_source')).map(([source, row]) => ({ source, ...row })),
    byLanding: group((lead) => utmValue(lead.utm, 'landing')).map(([landing, row]) => ({ landing, ...row })),
  };
}
