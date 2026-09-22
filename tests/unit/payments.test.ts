import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '@/lib/db';
import { stopBoss } from '@/jobs/boss';
import { defaultGatewayFor, toPaymentProvider } from '@/lib/payments/gateways';
import { provisionPurchase } from '@/lib/payments/provision';
import { startCheckout } from '@/lib/payments/checkout';
import {
  claimWebhookEvent,
  detailsFromMetadata,
  handleFailedPayment,
  handleRefund,
  handleSuccessfulPayment,
  markWebhookProcessed,
  recordInvoice,
  updateSubscriptionStatus,
} from '@/lib/payments/webhooks';
import { safeEqual } from '@/lib/crypto';
import { describeDb, uniqueSuffix } from '../helpers/db';
import { testIndustry } from '../helpers/plans';

const suffix = uniqueSuffix();
const EMAIL = `buyer-${suffix}@realbusiness.com`;
const DOMAIN = `buyer-${suffix}.test.local`;

async function cleanup() {
  const workspaces = await prisma.workspace.findMany({
    where: { domain: { contains: suffix } },
    select: { id: true },
  });
  const ids = workspaces.map((workspace) => workspace.id);
  await prisma.payment.deleteMany({ where: { workspaceId: { in: ids } } });
  await prisma.invoice.deleteMany({ where: { workspaceId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { workspaceId: { in: ids } } });
  await prisma.costLog.deleteMany({ where: { workspaceId: { in: ids } } });
  await prisma.workspace.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
  await prisma.lead.deleteMany({ where: { email: { contains: suffix } } });
  await prisma.webhookEvent.deleteMany({ where: { eventId: { contains: suffix } } });
}

describe('gateway routing', () => {
  it('maps a gateway to its payment provider', () => {
    expect(toPaymentProvider('RAZORPAY')).toBe('RAZORPAY');
    expect(toPaymentProvider('STRIPE')).toBe('STRIPE');
    // Simulated purchases get their own provider value (and `meta.simulated`).
    expect(toPaymentProvider('MOCK')).toBe('MOCK');
  });
});

describe('razorpay signature', () => {
  it('accepts a correct HMAC and rejects a tampered body', () => {
    const secret = 'whsec-test';
    const body = JSON.stringify({ event: 'payment.captured' });
    const signature = createHmac('sha256', secret).update(body).digest('hex');

    expect(safeEqual(createHmac('sha256', secret).update(body).digest('hex'), signature)).toBe(true);
    expect(
      safeEqual(createHmac('sha256', secret).update(`${body} `).digest('hex'), signature),
    ).toBe(false);
  });
});

describe('gateway metadata', () => {
  it('reads the fields the webhook needs and tolerates blanks', () => {
    const details = detailsFromMetadata({
      planKey: 'growth',
      email: 'a@b.com',
      businessName: '',
      domain: 'b.com',
      leadId: '',
    });
    expect(details.planKey).toBe('growth');
    expect(details.businessName).toBeUndefined();
    expect(details.domain).toBe('b.com');
    expect(details.leadId).toBeNull();
  });
});

describeDb('purchase provisioning', () => {
  let growthPlanId: string;
  let auditPlanId: string;

  beforeAll(async () => {
    const growth = await prisma.plan.findUniqueOrThrow({ where: { key: 'growth' } });
    const audit = await prisma.plan.findUniqueOrThrow({ where: { key: 'audit' } });
    growthPlanId = growth.id;
    auditPlanId = audit.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await stopBoss();
    await disconnectPrisma();
  });

  it('creates a user, workspace, membership and subscription from one payment', async () => {
    const result = await provisionPurchase({
      planKey: 'growth',
      email: EMAIL,
      businessName: `Buyer Roofing ${suffix}`,
      domain: DOMAIN,
      city: 'Austin',
      provider: 'STRIPE',
      providerPaymentId: `pi_${suffix}`,
      providerSubscriptionId: `sub_${suffix}`,
      providerCustomerId: `cus_${suffix}`,
      amount: 997,
      currency: 'usd',
    });

    expect(result.alreadyProcessed).toBe(false);
    expect(result.subscriptionId).not.toBeNull();

    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: result.workspaceId },
      include: { memberships: true },
    });
    expect(workspace.status).toBe('ACTIVE');
    expect(workspace.planId).toBe(growthPlanId);
    expect(workspace.memberships).toHaveLength(1);
    expect(workspace.memberships[0].role).toBe('OWNER');

    const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(user.role).toBe('CLIENT');
    expect(workspace.memberships[0].userId).toBe(user.id);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { id: result.subscriptionId! },
    });
    expect(subscription.status).toBe('ACTIVE');
    expect(Number(subscription.amount)).toBe(997);
    expect(subscription.periodEnd).not.toBeNull();

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'STRIPE', providerId: `pi_${suffix}` } },
    });
    expect(payment.status).toBe('SUCCEEDED');
    expect(payment.kind).toBe('subscription');
  });

  it('is idempotent — a replayed webhook creates nothing new', async () => {
    const before = await prisma.workspace.count({ where: { domain: DOMAIN } });

    const replay = await provisionPurchase({
      planKey: 'growth',
      email: EMAIL,
      domain: DOMAIN,
      provider: 'STRIPE',
      providerPaymentId: `pi_${suffix}`,
      providerSubscriptionId: `sub_${suffix}`,
      amount: 997,
      currency: 'usd',
    });

    expect(replay.alreadyProcessed).toBe(true);
    expect(await prisma.workspace.count({ where: { domain: DOMAIN } })).toBe(before);
    expect(await prisma.payment.count({ where: { providerId: `pi_${suffix}` } })).toBe(1);
  });

  it('queues the full audit for a one-time purchase instead of a subscription', async () => {
    const auditEmail = `audit-${suffix}@realbusiness.com`;
    const result = await provisionPurchase({
      planKey: 'audit',
      email: auditEmail,
      businessName: `Audit Buyer ${suffix}`,
      domain: `audit-${suffix}.test.local`,
      city: 'Phoenix',
      provider: 'STRIPE',
      providerPaymentId: `pi_audit_${suffix}`,
      amount: 297,
      currency: 'usd',
    });

    expect(result.subscriptionId).toBeNull();

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'STRIPE', providerId: `pi_audit_${suffix}` } },
    });
    expect(payment.kind).toBe('one_time');

    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: result.workspaceId },
    });
    expect(workspace.planId).toBe(auditPlanId);
  });

  it('attaches a converted lead to the new workspace', async () => {
    const leadEmail = `lead-${suffix}@realbusiness.com`;
    const plumbing = await testIndustry('plumbing');
    const lead = await prisma.lead.create({
      data: {
        email: leadEmail,
        businessName: `Lead Plumbing ${suffix}`,
        domain: `lead-${suffix}.test.local`,
        city: 'Charlotte',
        region: 'NC',
        industryId: plumbing.id,
      },
    });

    const result = await provisionPurchase({
      planKey: 'growth',
      email: leadEmail,
      leadId: lead.id,
      provider: 'STRIPE',
      providerPaymentId: `pi_lead_${suffix}`,
      providerSubscriptionId: `sub_lead_${suffix}`,
      amount: 997,
      currency: 'usd',
    });

    const updated = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(updated.convertedWorkspaceId).toBe(result.workspaceId);

    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: result.workspaceId },
    });
    // Business details come from the lead when the checkout form omits them.
    expect(workspace.city).toBe('Charlotte');
    expect(workspace.industryId).toBe(plumbing.id);
    expect(workspace.isLocalBusiness).toBe(true);
  });

  it('simulates the whole purchase when no gateway is connected', async () => {
    const result = await startCheckout({
      planKey: 'growth',
      email: `sim-${suffix}@realbusiness.com`,
      businessName: `Simulated ${suffix}`,
      domain: `sim-${suffix}.test.local`,
      city: 'Austin',
    });

    expect(result.simulated).toBe(true);
    expect(result.gateway).toBe('MOCK');
    // A paid buyer is signed in and sent to onboarding, never to the sign-in page.
    expect(result.redirectUrl).toContain('/api/auth/magic-link/verify');
    expect(result.redirectUrl).toContain(encodeURIComponent('/app/onboarding'));

    const workspace = await prisma.workspace.findFirstOrThrow({
      where: { domain: `sim-${suffix}.test.local` },
    });
    expect(workspace.status).toBe('ACTIVE');

    const payment = await prisma.payment.findFirstOrThrow({
      where: { workspaceId: workspace.id },
    });
    expect((payment.meta as { simulated?: boolean }).simulated).toBe(true);
  });
});

describeDb('webhook handling', () => {
  afterAll(async () => {
    await cleanup();
    await stopBoss();
    await disconnectPrisma();
  });

  it('claims an event id once, so replays are skipped', async () => {
    const eventId = `evt_${suffix}_dup`;
    const first = await claimWebhookEvent({
      provider: 'stripe',
      eventId,
      type: 'checkout.session.completed',
      payload: {},
    });
    expect(first.fresh).toBe(true);

    await markWebhookProcessed(first.id);

    const second = await claimWebhookEvent({
      provider: 'stripe',
      eventId,
      type: 'checkout.session.completed',
      payload: {},
    });
    expect(second.fresh).toBe(false);
    expect(second.id).toBe(first.id);
    expect(await prisma.webhookEvent.count({ where: { eventId } })).toBe(1);
  });

  it('refuses to provision without planKey or email in the metadata', async () => {
    const outcome = await handleSuccessfulPayment({
      provider: 'STRIPE',
      providerPaymentId: `pi_nometa_${suffix}`,
      amount: 10,
      currency: 'usd',
      details: { planKey: '', email: '' },
    });
    expect(outcome.handled).toBe(false);
    expect(outcome.note).toMatch(/metadata/);
  });

  it('starts dunning and a 7-day grace period on a failed payment', async () => {
    const email = `dunning-${suffix}@realbusiness.com`;
    const provisioned = await provisionPurchase({
      planKey: 'growth',
      email,
      businessName: `Dunning ${suffix}`,
      domain: `dunning-${suffix}.test.local`,
      city: 'Austin',
      provider: 'STRIPE',
      providerPaymentId: `pi_dun_${suffix}`,
      providerSubscriptionId: `sub_dun_${suffix}`,
      amount: 997,
      currency: 'usd',
    });

    const outcome = await handleFailedPayment({
      provider: 'STRIPE',
      providerSubId: `sub_dun_${suffix}`,
      providerPaymentId: `pi_failed_${suffix}`,
      amount: 997,
      currency: 'usd',
    });
    expect(outcome.handled).toBe(true);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { id: provisioned.subscriptionId! },
    });
    expect(subscription.status).toBe('PAST_DUE');
    expect(subscription.graceUntil).not.toBeNull();
    const graceDays = Math.round(
      (subscription.graceUntil!.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
    );
    expect(graceDays).toBe(7);

    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: provisioned.workspaceId },
    });
    expect(workspace.status).toBe('PAST_DUE');

    const failedPayment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'STRIPE', providerId: `pi_failed_${suffix}` } },
    });
    expect(failedPayment.status).toBe('FAILED');
  });

  it('reactivates the workspace when the subscription goes active again', async () => {
    const outcome = await updateSubscriptionStatus({
      provider: 'STRIPE',
      providerSubId: `sub_dun_${suffix}`,
      status: 'ACTIVE',
    });
    expect(outcome.handled).toBe(true);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'STRIPE', providerSubId: `sub_dun_${suffix}` } },
    });
    expect(subscription.status).toBe('ACTIVE');
    expect(subscription.graceUntil).toBeNull();

    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: subscription.workspaceId },
    });
    expect(workspace.status).toBe('ACTIVE');
  });

  it('cancels the workspace with the subscription', async () => {
    await updateSubscriptionStatus({
      provider: 'STRIPE',
      providerSubId: `sub_dun_${suffix}`,
      status: 'CANCELLED',
    });
    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'STRIPE', providerSubId: `sub_dun_${suffix}` } },
    });
    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: subscription.workspaceId },
    });
    expect(workspace.status).toBe('CANCELLED');
  });

  it('records invoices idempotently against the subscription', async () => {
    const invoiceId = `in_${suffix}`;
    for (let i = 0; i < 2; i += 1) {
      await recordInvoice({
        provider: 'STRIPE',
        providerId: invoiceId,
        providerSubId: `sub_dun_${suffix}`,
        number: 'AEO-0001',
        amount: 997,
        currency: 'usd',
        status: 'PAID',
      });
    }
    expect(await prisma.invoice.count({ where: { providerId: invoiceId } })).toBe(1);

    const invoice = await prisma.invoice.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'STRIPE', providerId: invoiceId } },
    });
    expect(invoice.subscriptionId).not.toBeNull();
    expect(invoice.status).toBe('PAID');
  });

  it('marks a payment refunded', async () => {
    const outcome = await handleRefund({
      provider: 'STRIPE',
      providerPaymentId: `pi_dun_${suffix}`,
    });
    expect(outcome.handled).toBe(true);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'STRIPE', providerId: `pi_dun_${suffix}` } },
    });
    expect(payment.status).toBe('REFUNDED');
  });

  it('ignores a refund for an unknown payment instead of throwing', async () => {
    const outcome = await handleRefund({ provider: 'STRIPE', providerPaymentId: 'pi_nope' });
    expect(outcome.handled).toBe(false);
  });
});

describeDb('payment routing settings', () => {
  afterAll(async () => {
    await disconnectPrisma();
  });

  it('routes every launch currency to Razorpay by default', async () => {
    for (const currency of ['usd', 'gbp', 'cad', 'aud', 'eur', 'aed']) {
      expect(await defaultGatewayFor(currency)).toBe('RAZORPAY');
    }
  });
});
