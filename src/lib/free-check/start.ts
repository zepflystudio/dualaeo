import { prisma } from '@/lib/db';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { checkFreeCheckLimits, normalizeDomain, type LimitCode } from './limits';

export type StartFreeCheckInput = {
  businessName?: string;
  website: string;
  industrySlug: string;
  country: string;
  /** Only kept when the industry is local. */
  city?: string;
  email?: string;
  phone?: string;
  ip: string | null;
  utm?: Record<string, string>;
};

export type StartFreeCheckResult =
  | { status: 'started'; leadId: string; scanRunId: string }
  | { status: 'existing'; leadId: string; message: string }
  | { status: 'waitlisted'; leadId: string; message: string }
  | { status: 'rejected'; code: LimitCode; message: string };

/** Slug for the public profile: domain plus city, collision-safe. */
export function profileSlug(domain: string, city: string): string {
  const base = `${normalizeDomain(domain).replace(/\./g, '-')}-${city}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return base.slice(0, 80);
}

/**
 * Creates the Lead, its (noindex) PublicProfile and a QUEUED ScanRun, then
 * hands the work to the `free-check` queue. Returns immediately — the progress
 * screen polls `getFreeCheckStatus`.
 */
export async function startFreeCheck(input: StartFreeCheckInput): Promise<StartFreeCheckResult> {
  // Global kill switch (admin): off means off, before any spend or row is created.
  const { getFreeCheckSettings } = await import('./settings');
  if (!(await getFreeCheckSettings()).enabled) {
    return { status: 'rejected', code: 'DISABLED', message: 'The free check is paused for a short while. Please try again later.' };
  }

  const domain = normalizeDomain(input.website);
  // Step 1 only asks for the website, so the name falls back to the domain.
  const businessName = input.businessName?.trim() || domain;
  const industry = await prisma.industry.findFirst({
    where: { slug: input.industrySlug, active: true },
    select: { id: true, isLocal: true },
  });
  const location = {
    industryId: industry?.id ?? null,
    country: input.country.toUpperCase(),
    city: industry?.isLocal && input.city ? input.city : null,
  };
  const email = (input.email ?? '').toLowerCase().trim();

  const decision = await checkFreeCheckLimits({ email, domain, ip: input.ip });

  if (!decision.allowed && decision.code === 'DOMAIN_RECENT' && decision.existingLeadId) {
    return { status: 'existing', leadId: decision.existingLeadId, message: decision.reason };
  }

  if (!decision.allowed && decision.code === 'WAITLIST') {
    const lead = await prisma.lead.create({
      data: {
        email,
        businessName: businessName,
        domain,
        ...location,
        phone: input.phone ?? null,
        source: 'waitlist',
        utm: (input.utm ?? {}) as object,
      },
    });
    return { status: 'waitlisted', leadId: lead.id, message: decision.reason };
  }

  if (!decision.allowed) {
    return { status: 'rejected', code: decision.code, message: decision.reason };
  }

  const lead = await prisma.lead.create({
    data: {
      email,
      businessName: businessName,
      domain,
      ...location,
      phone: input.phone ?? null,
      source: 'free-check',
      utm: (input.utm ?? {}) as object,
    },
  });

  const scanRunId = await queueFreeCheck(lead.id);
  return { status: 'started', leadId: lead.id, scanRunId };
}

/**
 * Profile (noindex) + QUEUED ScanRun + job. Shared by a fresh check and by the
 * next-day release of waitlisted leads, which also get the report by email.
 */
export async function queueFreeCheck(leadId: string, options: { notifyByEmail?: boolean } = {}): Promise<string> {
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId }, include: { industry: true } });
  const scanRun = await prisma.scanRun.create({ data: { leadId: lead.id, kind: 'FREE', status: 'QUEUED' } });

  const hasProfile = await prisma.publicProfile.findFirst({ where: { leadId: lead.id }, select: { id: true } });
  if (!hasProfile) {
    await prisma.publicProfile.create({
      data: {
        slug: await uniqueSlug(profileSlug(lead.domain, lead.city ?? lead.country)),
        leadId: lead.id,
        score: 0,
        // Never indexable until the owner opts in.
        indexable: false,
        summary: { businessName: lead.businessName, industry: lead.industry?.slug ?? null, country: lead.country, city: lead.city },
      },
    });
  }

  await enqueue(
    QUEUES.freeCheck,
    { leadId: lead.id, ...(options.notifyByEmail ? { notify: true } : {}) },
    { singletonKey: `free-check:${lead.id}:${scanRun.id}` },
  );
  return scanRun.id;
}

/** Daily: waitlisted leads (spend cap was hit) run first thing the next UTC day. */
export async function releaseWaitlist(now: Date = new Date()): Promise<{ released: number }> {
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const waiting = await prisma.lead.findMany({
    where: { source: 'waitlist', createdAt: { lt: dayStart }, scanRuns: { none: {} } },
    orderBy: { createdAt: 'asc' },
    take: 500,
  });
  for (const lead of waiting) {
    await prisma.lead.update({ where: { id: lead.id }, data: { source: 'free-check' } });
    await queueFreeCheck(lead.id, { notifyByEmail: true });
  }
  return { released: waiting.length };
}

async function uniqueSlug(base: string): Promise<string> {
  const existing = await prisma.publicProfile.findUnique({ where: { slug: base } });
  if (!existing) return base;
  for (let suffix = 2; suffix < 50; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    const clash = await prisma.publicProfile.findUnique({ where: { slug: candidate } });
    if (!clash) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}
