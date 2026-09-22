import { prisma } from '@/lib/db';
import { evaluateSpendCaps } from '@/lib/cost/spend-caps';
import { consumeRateLimit } from '@/lib/rate-limit';

/** Throwaway-inbox providers — a free check from one is never a real lead. */
const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com',
  'guerrillamail.com',
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'throwawaymail.com',
  'yopmail.com',
  'sharklasers.com',
  'trashmail.com',
  'getnada.com',
  'dispostable.com',
  'fakeinbox.com',
  'maildrop.cc',
  'mintemail.com',
  'moakt.com',
  'tempr.email',
  'emailondeck.com',
  'spam4.me',
]);

export const FREE_CHECK_LIMITS = {
  /** One check per domain per 30 days. */
  domainDays: 30,
  /** Three checks per email address, ever. */
  perEmailLifetime: 3,
  /** Five checks per hour from one IP. */
  perIpPerHour: 5,
} as const;

export type LimitDecision =
  | { allowed: true }
  | { allowed: false; reason: string; code: LimitCode; existingLeadId?: string };

export type LimitCode =
  | 'DISPOSABLE_EMAIL'
  | 'DOMAIN_RECENT'
  | 'EMAIL_LIFETIME'
  | 'IP_HOURLY'
  | 'WAITLIST'
  | 'DISABLED';

export function isDisposableEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  return domain ? DISPOSABLE_DOMAINS.has(domain) : false;
}

export function normalizeDomain(input: string): string {
  let value = input.trim().toLowerCase();
  value = value.replace(/^https?:\/\//, '').replace(/^www\./, '');
  value = value.split('/')[0].split('?')[0].split('#')[0];
  return value;
}

/**
 * Every gate on the free check, in the order the visitor meets them. The daily
 * spend cap is last: over it we still capture the lead, as a waitlist row.
 */
export async function checkFreeCheckLimits(input: {
  email: string;
  domain: string;
  ip: string | null;
  now?: Date;
}): Promise<LimitDecision> {
  const now = input.now ?? new Date();
  const email = input.email.toLowerCase().trim();
  const domain = normalizeDomain(input.domain);

  // An anonymous check has no email yet; the domain and IP limits still apply.
  if (email && isDisposableEmail(email)) {
    return {
      allowed: false,
      code: 'DISPOSABLE_EMAIL',
      reason: 'Please use your business email address — we send the report there.',
    };
  }

  const since = new Date(now.getTime() - FREE_CHECK_LIMITS.domainDays * 24 * 60 * 60 * 1000);
  const recentForDomain = await prisma.lead.findFirst({
    where: { domain, createdAt: { gte: since }, source: { not: 'waitlist' } },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (recentForDomain) {
    return {
      allowed: false,
      code: 'DOMAIN_RECENT',
      reason: `We already checked ${domain} in the last ${FREE_CHECK_LIMITS.domainDays} days. Here is that report.`,
      existingLeadId: recentForDomain.id,
    };
  }

  // Anonymous checks share the empty string, so only count a real address.
  const emailCount = email
    ? await prisma.lead.count({ where: { email, source: { not: 'waitlist' } } })
    : 0;
  if (emailCount >= FREE_CHECK_LIMITS.perEmailLifetime) {
    return {
      allowed: false,
      code: 'EMAIL_LIFETIME',
      reason: `This email has used all ${FREE_CHECK_LIMITS.perEmailLifetime} free checks. Talk to us about a full audit.`,
    };
  }

  if (input.ip) {
    const limited = await consumeRateLimit({
      bucket: 'free-check:ip',
      key: input.ip,
      limit: FREE_CHECK_LIMITS.perIpPerHour,
      windowSeconds: 3600,
      now,
    });
    if (!limited.allowed) {
      return {
        allowed: false,
        code: 'IP_HOURLY',
        reason: 'That is a lot of checks from one connection. Try again in an hour.',
      };
    }
  }

  const violations = await evaluateSpendCaps({ workspaceId: null, kind: 'FREE_CHECK' }, now);
  if (violations.some((violation) => violation.action === 'BLOCK')) {
    return {
      allowed: false,
      code: 'WAITLIST',
      reason: 'Your report will arrive by email. Checks are busy today, so yours runs first thing tomorrow.',
    };
  }

  return { allowed: true };
}
