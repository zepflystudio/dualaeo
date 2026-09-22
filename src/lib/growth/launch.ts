import { prisma } from '@/lib/db';
import { appUrl, isAiMock } from '@/lib/env';
import { getSetting } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { currentPeriods } from './period';

/**
 * Go-live readiness (spec 14.3). Automatic where we can check it, manual tick
 * where only a person can confirm it. Manual ticks live in the LAUNCH
 * checklist so they are auditable.
 */

export type LaunchItem = {
  key: string;
  group: string;
  label: string;
  detail: string;
  status: 'ok' | 'warn' | 'fail' | 'manual';
  href?: string;
};

export type LaunchReport = { items: LaunchItem[]; readiness: number };

const REQUIRED_PROVIDERS = ['openrouter', 'perplexity', 'dataforseo', 'razorpay', 'resend', 'turnstile'];
const LEGAL_PATHS = ['/privacy', '/terms', '/refund-policy', '/delivery-policy', '/cookie-policy', '/disclaimer', '/contact'];

export const MANUAL_ITEMS = [
  { key: 'backups', label: 'Database backups configured and tested' },
  { key: 'ten-scans', label: '10 real scans run; average cost checked against the estimate' },
  { key: 'gst-lut', label: 'CA has confirmed GST/LUT handling for export invoices' },
] as const;

export async function launchReport(now: Date = new Date()): Promise<LaunchReport> {
  const site = await getSiteSettings().catch(() => null);
  const items: LaunchItem[] = [];

  // Domain and SSL
  const configured = appUrl().replace(/\/$/, '');
  const expected = `https://${(site?.primaryDomain ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  const domainOk = Boolean(site?.primaryDomain) && configured === expected;
  items.push({
    key: 'domain',
    group: 'Domain',
    label: 'Primary domain matches APP_URL and serves HTTPS',
    detail: `APP_URL ${configured} · setting ${expected}`,
    status: domainOk ? 'ok' : 'fail',
    href: '/admin/settings',
  });

  // Integrations
  const credentials = await prisma.providerCredential.findMany({
    where: { provider: { in: REQUIRED_PROVIDERS } },
    select: { provider: true, status: true, lastTestedAt: true },
  });
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  for (const provider of REQUIRED_PROVIDERS) {
    const row = credentials.find((credential) => credential.provider === provider);
    const connected = row?.status === 'CONNECTED';
    const fresh = row?.lastTestedAt ? row.lastTestedAt > weekAgo : false;
    items.push({
      key: `integration.${provider}`,
      group: 'Integrations',
      label: `${provider} connected and tested this week`,
      detail: row ? `${row.status}${row.lastTestedAt ? ` · tested ${row.lastTestedAt.toISOString().slice(0, 10)}` : ''}` : 'Not set',
      status: connected && fresh ? 'ok' : connected ? 'warn' : 'fail',
      href: '/admin/integrations',
    });
  }

  // Razorpay live
  const [liveWebhook, livePayment, refund] = await Promise.all([
    prisma.webhookEvent.count({ where: { provider: 'razorpay', createdAt: { gte: weekAgo } } }),
    prisma.payment.count({ where: { status: 'SUCCEEDED' } }),
    prisma.payment.count({ where: { status: 'REFUNDED' } }),
  ]);
  items.push({
    key: 'razorpay.webhook',
    group: 'Payments',
    label: 'Razorpay webhook received in the last 7 days',
    detail: `${liveWebhook} events`,
    status: liveWebhook > 0 ? 'ok' : 'fail',
    href: '/admin/webhooks',
  });
  items.push({
    key: 'razorpay.live',
    group: 'Payments',
    label: 'One live payment made and refunded',
    detail: `${livePayment} paid · ${refund} refunded`,
    status: livePayment > 0 && refund > 0 ? 'ok' : 'warn',
    href: '/admin/revenue',
  });

  // Legal pages
  const legal = await prisma.contentPage.findMany({
    where: { path: { in: LEGAL_PATHS }, status: 'PUBLISHED' },
    select: { path: true },
  });
  const missing = LEGAL_PATHS.filter((path) => !legal.some((page) => page.path === path));
  items.push({
    key: 'legal',
    group: 'Legal',
    label: 'Legal pages published',
    detail: missing.length ? `Missing: ${missing.join(', ')}` : 'All published',
    status: missing.length ? 'fail' : 'ok',
    href: '/admin/content',
  });
  items.push({
    key: 'legal.address',
    group: 'Legal',
    label: 'Company details filled in (legal name and address)',
    detail: site?.legalEntity && site?.address ? `${site.legalEntity}` : 'Set the legal entity and address in Settings',
    status: site?.legalEntity && site?.address ? 'ok' : 'fail',
    href: '/admin/settings',
  });
  items.push({
    key: 'legal.review',
    group: 'Legal',
    label: 'A lawyer has reviewed the legal pages',
    detail: 'Templates written by us; get them checked for your jurisdiction.',
    status: 'manual',
    href: '/admin/launch',
  });

  // Analytics and consoles
  const seoProviders = await prisma.providerCredential.findMany({
    where: { provider: { in: ['ga4', 'gsc', 'bing', 'indexnow'] } },
    select: { provider: true, status: true },
  });
  for (const provider of ['ga4', 'gsc', 'bing', 'indexnow']) {
    const row = seoProviders.find((credential) => credential.provider === provider);
    items.push({
      key: `analytics.${provider}`,
      group: 'Analytics and search',
      label: `${provider.toUpperCase()} configured`,
      detail: row?.status ?? 'Not set',
      status: row?.status === 'CONNECTED' ? 'ok' : 'warn',
      href: '/admin/integrations',
    });
  }
  const sitemapPings = await prisma.indexNowPing.count({ where: { ok: true } });
  items.push({
    key: 'indexnow.ping',
    group: 'Analytics and search',
    label: 'IndexNow has pinged successfully',
    detail: `${sitemapPings} successful pings`,
    status: sitemapPings > 0 ? 'ok' : 'warn',
    href: '/admin/seo/redirects',
  });

  // App config
  items.push({
    key: 'ai_mock',
    group: 'App config',
    label: 'AI_MOCK is off in production',
    detail: isAiMock() ? 'AI_MOCK=1 — provider calls are mocked' : 'Live provider calls',
    status: isAiMock() ? 'fail' : 'ok',
  });
  const caps = await prisma.spendCap.count();
  items.push({
    key: 'caps',
    group: 'App config',
    label: 'Spend caps reviewed',
    detail: `${caps} caps configured`,
    status: caps > 0 ? 'ok' : 'fail',
    href: '/admin/caps',
  });
  const security = await getSetting<{ enforce2fa?: boolean }>('security', {});
  const admins2fa = await prisma.user.count({ where: { role: { in: ['SUPER_ADMIN', 'TEAM'] }, totpEnabledAt: { not: null } } });
  const admins = await prisma.user.count({ where: { role: { in: ['SUPER_ADMIN', 'TEAM'] } } });
  items.push({
    key: 'twofactor',
    group: 'App config',
    label: 'Two-factor authentication on for admins',
    detail: `${admins2fa}/${admins} enrolled${security.enforce2fa ? ' · enforced' : ' · not enforced'}`,
    status: security.enforce2fa && admins2fa === admins && admins > 0 ? 'ok' : 'warn',
    href: '/admin/security',
  });

  // Manual ticks, stored as LAUNCH checklist items.
  const { keys } = await currentPeriods(now);
  for (const manual of MANUAL_ITEMS) {
    const template = await prisma.checklistTemplate.findFirst({ where: { title: manual.label, frequency: 'LAUNCH' } });
    const run = template
      ? await prisma.checklistRun.findUnique({ where: { templateId_periodKey: { templateId: template.id, periodKey: keys.LAUNCH } } })
      : null;
    items.push({
      key: `manual.${manual.key}`,
      group: 'Manual',
      label: manual.label,
      detail: run?.done ? 'Confirmed' : 'Tick when done',
      status: run?.done ? 'ok' : 'manual',
      href: '/admin/launch',
    });
  }

  const scored = items.filter((item) => item.status !== 'manual');
  const readiness = scored.length
    ? Math.round((scored.filter((item) => item.status === 'ok').length / scored.length) * 100)
    : 0;

  return { items, readiness };
}

/** Makes sure the manual launch items exist as LAUNCH checklist templates. */
export async function ensureManualLaunchItems(): Promise<void> {
  let order = 900;
  for (const manual of MANUAL_ITEMS) {
    await prisma.checklistTemplate.upsert({
      where: { tab_title: { tab: 'MARKETING', title: manual.label } },
      create: { tab: 'MARKETING', frequency: 'LAUNCH', title: manual.label, detail: 'Launch readiness (manual)', order: order++ },
      update: {},
    });
  }
}
