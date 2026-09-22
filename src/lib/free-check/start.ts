import { prisma } from '@/lib/db';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { checkFreeCheckLimits, normalizeDomain, type LimitCode } from './limits';

export type StartFreeCheckInput = {
  businessName: string;
  website: string;
  industrySlug: string;
  country: string;
  /** Only kept when the industry is local. */
  city?: string;
  email: string;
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
  const domain = normalizeDomain(input.website);
  const industry = await prisma.industry.findFirst({
    where: { slug: input.industrySlug, active: true },
    select: { id: true, isLocal: true },
  });
  const location = {
    industryId: industry?.id ?? null,
    country: input.country.toUpperCase(),
    city: industry?.isLocal && input.city ? input.city : null,
  };
  const email = input.email.toLowerCase().trim();

  const decision = await checkFreeCheckLimits({ email, domain, ip: input.ip });

  if (!decision.allowed && decision.code === 'DOMAIN_RECENT' && decision.existingLeadId) {
    return { status: 'existing', leadId: decision.existingLeadId, message: decision.reason };
  }

  if (!decision.allowed && decision.code === 'WAITLIST') {
    const lead = await prisma.lead.create({
      data: {
        email,
        businessName: input.businessName,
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
      businessName: input.businessName,
      domain,
      ...location,
      phone: input.phone ?? null,
      source: 'free-check',
      utm: (input.utm ?? {}) as object,
    },
  });

  const scanRun = await prisma.scanRun.create({
    data: { leadId: lead.id, kind: 'FREE', status: 'QUEUED' },
  });

  await prisma.publicProfile.create({
    data: {
      slug: await uniqueSlug(profileSlug(domain, location.city ?? location.country)),
      leadId: lead.id,
      score: 0,
      // Never indexable until the owner opts in.
      indexable: false,
      summary: { businessName: input.businessName, industry: input.industrySlug, country: location.country, city: location.city },
    },
  });

  await enqueue(QUEUES.freeCheck, { leadId: lead.id }, { singletonKey: `free-check:${lead.id}` });

  return { status: 'started', leadId: lead.id, scanRunId: scanRun.id };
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
