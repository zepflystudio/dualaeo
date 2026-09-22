import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { normalizeDomain } from '@/lib/free-check/limits';
import { getSetting, setSetting } from '@/lib/settings';
import { parseCsv, toCsv } from '@/lib/growth/csv';

/**
 * Outbound prospects (spec 14.6.7). We import, optionally run one cheap scan,
 * and export a CSV for the owner's own email tool. The product never sends
 * cold email from its transactional domain, and markets are opt-in.
 */

export type OutboundSettings = {
  markets: Record<string, boolean>;
  note: string;
};

export const OUTBOUND_DEFAULTS: OutboundSettings = {
  // US is allowed under CAN-SPAM; the others need a compliance check first.
  markets: { US: true, GB: false, CA: false, AU: false },
  note: 'UK (PECR), Canada (CASL) and Australia (Spam Act) need consent or a documented exemption before you email anyone.',
};

export const MARKET_NOTES: Record<string, string> = {
  US: 'CAN-SPAM: allowed without prior consent. Needs a real postal address and a working unsubscribe.',
  GB: 'PECR/UK GDPR: B2B email to a corporate subscriber is possible, but sole traders and partnerships need consent. Off by default.',
  CA: 'CASL: express or implied consent is required. Off by default.',
  AU: 'Spam Act 2003: consent required, plus sender identification and unsubscribe. Off by default.',
};

export async function outboundSettings(): Promise<OutboundSettings> {
  return getSetting<OutboundSettings>('outbound', OUTBOUND_DEFAULTS);
}

export async function setOutboundSettings(value: OutboundSettings): Promise<void> {
  await setSetting('outbound', value);
}

export async function importProspects(csv: string, source = 'import'): Promise<{ imported: number; skipped: number }> {
  const rows = parseCsv(csv);
  const suppressed = new Set((await prisma.suppression.findMany({ select: { email: true } })).map((row) => row.email.toLowerCase()));
  let imported = 0;
  let skipped = 0;

  for (const row of rows) {
    const email = (row.email ?? '').trim().toLowerCase();
    const business = (row.business ?? row.name ?? '').trim();
    if (!email || !business || !email.includes('@') || suppressed.has(email)) {
      skipped++;
      continue;
    }
    await prisma.prospect.upsert({
      where: { email },
      create: {
        business,
        website: normalizeDomain(row.website ?? ''),
        industry: row.industry ?? '',
        city: row.city ?? '',
        country: (row.country || 'US').toUpperCase(),
        email,
        source: row.source || source,
      },
      update: { business, industry: row.industry ?? '', city: row.city ?? '' },
    });
    imported++;
  }
  return { imported, skipped };
}

/** One prompt on one engine plus the site audit, as a normal (capped) free check. */
export async function lightScanProspect(prospectId: string): Promise<{ leadId: string }> {
  const prospect = await prisma.prospect.findUniqueOrThrow({ where: { id: prospectId } });
  const industry = prospect.industry
    ? await prisma.industry.findFirst({ where: { OR: [{ slug: prospect.industry }, { name: prospect.industry }] }, select: { id: true } })
    : null;

  const lead = await prisma.lead.create({
    data: {
      email: prospect.email,
      businessName: prospect.business,
      domain: normalizeDomain(prospect.website),
      industryId: industry?.id ?? null,
      country: prospect.country,
      city: prospect.city || null,
      source: 'prospect',
      utm: { utm_source: 'outbound', utm_medium: 'prospect' },
    },
  });

  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  await enqueue(QUEUES.freeCheck, { leadId: lead.id, notify: false, promptLimit: 1 }, { singletonKey: `prospect:${lead.id}` });

  await prisma.prospect.update({ where: { id: prospectId }, data: { status: 'SCANNED', leadId: lead.id } });
  return { leadId: lead.id };
}

/** CSV for the owner's own outreach tool: never sent from this product. */
export async function exportProspects(): Promise<string> {
  const settings = await outboundSettings();
  const allowed = Object.entries(settings.markets)
    .filter(([, enabled]) => enabled)
    .map(([market]) => market);

  const prospects = await prisma.prospect.findMany({
    where: { status: { in: ['NEW', 'SCANNED'] }, country: { in: allowed.length ? allowed : ['none'] } },
    orderBy: { createdAt: 'desc' },
    take: 1000,
  });
  const leadIds = prospects.map((prospect) => prospect.leadId).filter((id): id is string => Boolean(id));
  const leads = leadIds.length
    ? await prisma.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, score: true } })
    : [];
  const scores = new Map(leads.map((lead) => [lead.id, lead.score]));

  const rows = prospects.map((prospect) => {
    const score = prospect.leadId ? scores.get(prospect.leadId) : null;
    const firstLine =
      prospect.firstLine ||
      (score !== null && score !== undefined
        ? `I ran an AI visibility check on ${prospect.business} and it scored ${score}/100 for the questions ${prospect.industry || 'buyers'} in ${prospect.city || prospect.country} ask.`
        : `I looked at how AI tools answer ${prospect.industry || 'buyer'} questions in ${prospect.city || prospect.country} and ${prospect.business} was not named.`);
    return {
      business: prospect.business,
      website: prospect.website,
      email: prospect.email,
      industry: prospect.industry,
      city: prospect.city,
      country: prospect.country,
      score: score ?? '',
      first_line: firstLine,
      report_url: prospect.leadId ? `${appUrl()}/check/${prospect.leadId}` : '',
    };
  });

  await prisma.prospect.updateMany({
    where: { id: { in: prospects.map((prospect) => prospect.id) } },
    data: { status: 'EXPORTED' },
  });

  return toCsv(rows, ['business', 'website', 'email', 'industry', 'city', 'country', 'score', 'first_line', 'report_url']);
}

export async function suppress(email: string, reason: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  await prisma.suppression.upsert({ where: { email: clean }, create: { email: clean, reason }, update: { reason } });
  await prisma.prospect.updateMany({ where: { email: clean }, data: { status: 'SUPPRESSED' } });
}
