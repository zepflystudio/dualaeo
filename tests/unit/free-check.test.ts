import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '@/lib/db';
import {
  checkFreeCheckLimits,
  isDisposableEmail,
  normalizeDomain,
  FREE_CHECK_LIMITS,
} from '@/lib/free-check/limits';
import { buildFreeCheckReport, getFreeCheckStatus } from '@/lib/free-check/report';
import { profileSlug } from '@/lib/free-check/start';
import { runScan } from '@/lib/scan/run';
import { consumeRateLimit, peekRateLimit, purgeExpiredRateLimits } from '@/lib/rate-limit';
import type { FetchLike } from '@/lib/scan/site-audit';
import { describeDb, uniqueSuffix } from '../helpers/db';
import { HOMEPAGE_HTML_BARE, ROBOTS_BLOCKING } from '../fixtures/answers';

const suffix = uniqueSuffix();
const DOMAIN = `freecheck-${suffix}.test.local`;
const EMAIL = `owner-${suffix}@realbusiness.com`;

const siteFetch: FetchLike = async (url) => {
  const path = new URL(url).pathname;
  if (path === '/') return new Response(HOMEPAGE_HTML_BARE, { status: 200 });
  if (path === '/robots.txt') return new Response(ROBOTS_BLOCKING, { status: 200 });
  return new Response('', { status: 404 });
};

describe('free-check input handling', () => {
  it('normalises whatever the visitor pastes into the website field', () => {
    expect(normalizeDomain('https://www.Acme.com/contact?utm=1')).toBe('acme.com');
    expect(normalizeDomain('  ACME.com  ')).toBe('acme.com');
    expect(normalizeDomain('http://sub.acme.co.uk/')).toBe('sub.acme.co.uk');
  });

  it('spots throwaway inboxes', () => {
    expect(isDisposableEmail('me@mailinator.com')).toBe(true);
    expect(isDisposableEmail('me@YOPMAIL.com')).toBe(true);
    expect(isDisposableEmail('owner@summitroofing.com')).toBe(false);
  });

  it('builds a stable, URL-safe profile slug', () => {
    expect(profileSlug('www.Summit-Roofing.com', 'Austin')).toBe('summit-roofing-com-austin');
    expect(profileSlug('acme.com', 'St. Louis')).toBe('acme-com-st-louis');
  });
});

describeDb('rate limiting', () => {
  const bucket = `test-bucket-${suffix}`;

  afterAll(async () => {
    await prisma.rateLimit.deleteMany({ where: { bucket } });
    await disconnectPrisma();
  });

  it('allows up to the limit then refuses', async () => {
    const key = `1.2.3.${Math.floor(Math.random() * 250)}`;
    const take = () => consumeRateLimit({ bucket, key, limit: 3, windowSeconds: 3600 });

    expect((await take()).allowed).toBe(true);
    expect((await take()).allowed).toBe(true);
    const third = await take();
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
    expect((await take()).allowed).toBe(false);
  });

  it('counts each key separately and can be read without spending', async () => {
    const key = `9.9.9.${Math.floor(Math.random() * 250)}`;
    await consumeRateLimit({ bucket, key, limit: 5, windowSeconds: 3600 });
    expect(await peekRateLimit({ bucket, key, windowSeconds: 3600 })).toBe(1);
    expect(await peekRateLimit({ bucket, key: 'other-key', windowSeconds: 3600 })).toBe(0);
  });

  it('drops expired windows', async () => {
    await expect(purgeExpiredRateLimits()).resolves.toBeTypeOf('number');
  });
});

describeDb('free check end to end (mock mode)', () => {
  let leadId: string;

  beforeAll(async () => {
    const lead = await prisma.lead.create({
      data: {
        email: EMAIL,
        businessName: `Free Check Roofing ${suffix}`,
        domain: DOMAIN,
        city: 'Austin',
        state: 'TX',
        category: 'roofing',
        source: 'free-check',
      },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    await prisma.costLog.deleteMany({ where: { leadId } });
    await prisma.lead.deleteMany({ where: { domain: DOMAIN } });
    await prisma.rateLimit.deleteMany({ where: { bucket: 'free-check:ip' } });
    await disconnectPrisma();
  });

  it('runs 5 prompts and produces a teaser report', async () => {
    const result = await runScan({
      target: { kind: 'FREE', leadId },
      jobId: `free-${suffix}`,
      fetchImpl: siteFetch,
    });

    expect(result.status).toBe('COMPLETED');

    const report = await buildFreeCheckReport(leadId);
    expect(report).not.toBeNull();
    expect(report!.prompts).toHaveLength(5);
    expect(report!.engines.length).toBeGreaterThan(0);
    expect(report!.score).toBeGreaterThanOrEqual(0);
    expect(report!.quote).not.toBeNull();
    expect(report!.audit?.robotsBlocks).toContain('GPTBot');
    // Locked until the email is confirmed.
    expect(report!.unlocked).toBe(false);
  });

  it('writes the score back onto the lead and reports progress as done', async () => {
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead.score).toBeGreaterThanOrEqual(0);

    const status = await getFreeCheckStatus(leadId);
    expect(status?.progress).toBe(100);
    expect(status?.unlocked).toBe(false);
  });

  it('unlocks once the email is verified', async () => {
    await prisma.lead.update({ where: { id: leadId }, data: { emailVerifiedAt: new Date() } });
    const report = await buildFreeCheckReport(leadId);
    expect(report!.unlocked).toBe(true);
  });

  it('meters the run as FREE_CHECK against the lead, not a workspace', async () => {
    const costs = await prisma.costLog.findMany({ where: { leadId } });
    expect(costs.length).toBeGreaterThan(0);
    expect(costs.every((cost) => cost.workspaceId === null)).toBe(true);
    expect(costs.some((cost) => cost.kind === 'FREE_CHECK')).toBe(true);
  });
});

describeDb('free-check limits', () => {
  const domain = `limits-${suffix}.test.local`;

  beforeEach(async () => {
    await prisma.lead.deleteMany({ where: { domain } });
    await prisma.rateLimit.deleteMany({ where: { bucket: 'free-check:ip' } });
  });

  afterAll(async () => {
    await prisma.lead.deleteMany({ where: { domain } });
    await prisma.rateLimit.deleteMany({ where: { bucket: 'free-check:ip' } });
    await disconnectPrisma();
  });

  it('refuses a disposable address before anything else', async () => {
    const decision = await checkFreeCheckLimits({
      email: 'someone@mailinator.com',
      domain,
      ip: null,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.allowed === false && decision.code).toBe('DISPOSABLE_EMAIL');
  });

  it('returns the existing report for a domain checked in the last 30 days', async () => {
    const lead = await prisma.lead.create({
      data: {
        email: `first-${suffix}@realbusiness.com`,
        businessName: 'First',
        domain,
        city: 'Austin',
        state: 'TX',
        category: 'roofing',
      },
    });

    const decision = await checkFreeCheckLimits({
      email: `second-${suffix}@realbusiness.com`,
      domain,
      ip: null,
    });
    expect(decision.allowed).toBe(false);
    if (decision.allowed === false) {
      expect(decision.code).toBe('DOMAIN_RECENT');
      expect(decision.existingLeadId).toBe(lead.id);
    }
  });

  it('allows the same domain again after the window', async () => {
    await prisma.lead.create({
      data: {
        email: `old-${suffix}@realbusiness.com`,
        businessName: 'Old',
        domain,
        city: 'Austin',
        state: 'TX',
        category: 'roofing',
        createdAt: new Date(Date.now() - (FREE_CHECK_LIMITS.domainDays + 1) * 86_400_000),
      },
    });

    const decision = await checkFreeCheckLimits({
      email: `new-${suffix}@realbusiness.com`,
      domain,
      ip: null,
    });
    expect(decision.allowed).toBe(true);
  });

  it('caps an email at three checks for life', async () => {
    const email = `heavy-${suffix}@realbusiness.com`;
    for (let index = 0; index < FREE_CHECK_LIMITS.perEmailLifetime; index += 1) {
      await prisma.lead.create({
        data: {
          email,
          businessName: `Heavy ${index}`,
          domain: `${domain}`,
          city: 'Austin',
          state: 'TX',
          category: 'roofing',
        },
      });
    }

    const decision = await checkFreeCheckLimits({ email, domain: `other-${domain}`, ip: null });
    expect(decision.allowed).toBe(false);
    expect(decision.allowed === false && decision.code).toBe('EMAIL_LIFETIME');
  });

  it('caps one IP at five checks an hour', async () => {
    const ip = `203.0.113.${Math.floor(Math.random() * 250)}`;
    for (let index = 0; index < FREE_CHECK_LIMITS.perIpPerHour; index += 1) {
      const decision = await checkFreeCheckLimits({
        email: `ip-${index}-${suffix}@realbusiness.com`,
        domain: `ip-${index}-${domain}`,
        ip,
      });
      expect(decision.allowed).toBe(true);
    }

    const blocked = await checkFreeCheckLimits({
      email: `ip-last-${suffix}@realbusiness.com`,
      domain: `ip-last-${domain}`,
      ip,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.allowed === false && blocked.code).toBe('IP_HOURLY');
  });
});
