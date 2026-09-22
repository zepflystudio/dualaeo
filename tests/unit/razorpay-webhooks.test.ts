import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST } from '@/app/api/webhooks/razorpay/route';
import { stopBoss } from '@/jobs/boss';
import { disconnectPrisma, prisma } from '@/lib/db';
import { can } from '@/lib/entitlements';
import { runDunningStep } from '@/lib/payments/dunning';
import { expireSubscriptions } from '@/lib/payments/lifecycle';
import { parseRazorpayWebhook } from '@/lib/payments/razorpay';
import { setProviderConfig } from '@/lib/settings';
import { describeDb, uniqueSuffix } from '../helpers/db';
import { paymentCapturedEvent, refundEvent, subscriptionEvent } from '../fixtures/razorpay';
import type { CredentialStatus } from '@/generated/prisma/enums';

const suffix = uniqueSuffix();
const SECRET = `whsec_${suffix}`;
const SUB_ID = `sub_${suffix}`;
const EMAIL = `rzp-${suffix}@realbusiness.com`;
const DAY = 24 * 60 * 60 * 1000;

function sign(body: string): string {
  return createHmac('sha256', SECRET).update(body).digest('hex');
}

async function deliver(body: unknown, eventId: string, signature?: string) {
  const raw = JSON.stringify(body);
  const response = await POST(
    new Request('http://localhost/api/webhooks/razorpay', {
      method: 'POST',
      body: raw,
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': signature ?? sign(raw),
        'x-razorpay-event-id': eventId,
      },
    }),
  );
  return { status: response.status, json: (await response.json()) as Record<string, unknown> };
}

describe('Razorpay payload parsing', () => {
  it('maps subscription and payment events to NormalizedEvents', () => {
    const start = new Date();
    const end = new Date(start.getTime() + 30 * DAY);
    const charged = parseRazorpayWebhook(
      subscriptionEvent('subscription.charged', { id: 'sub_1', planId: 'plan_1', status: 'active', start, end }, { id: 'pay_1', amount: 149, currency: 'USD' }),
      'evt_1',
    );
    expect(charged).toMatchObject({ type: 'SUB_RENEWED', providerSubId: 'sub_1', paymentId: 'pay_1', amount: 149, currency: 'USD' });

    const cancelled = parseRazorpayWebhook(
      subscriptionEvent('subscription.cancelled', { id: 'sub_1', planId: 'plan_1', status: 'cancelled', start, end }),
      'evt_2',
    );
    expect(cancelled).toMatchObject({ type: 'SUB_CANCELLED', providerSubId: 'sub_1' });

    // Subscription charges also fire payment.captured; without an order kind it is ignored.
    const captured = parseRazorpayWebhook(paymentCapturedEvent({ id: 'pay_2', amount: 297, currency: 'USD', orderId: 'order_1', notes: {} }), 'evt_3');
    expect(captured.type).toBe('IGNORED');
  });
});

describeDb('Razorpay webhooks (fixture payloads)', () => {
  let previousCredential: { encryptedJson: string | null; status: CredentialStatus } | null = null;
  let growthPriceId = '';
  let growthPlanRzp = '';
  let proPriceId = '';
  let workspaceId = '';
  let periodEnd = new Date();

  beforeAll(async () => {
    const row = await prisma.providerCredential.findUnique({ where: { provider: 'razorpay' } });
    previousCredential = row ? { encryptedJson: row.encryptedJson, status: row.status } : null;
    await setProviderConfig('razorpay', { keyId: 'rzp_test_key', keySecret: 'rzp_test_secret', webhookSecret: SECRET });

    const pro = await prisma.plan.findUniqueOrThrow({ where: { key: 'pro' } });
    const growth = await prisma.plan.findUniqueOrThrow({ where: { key: 'growth' } });
    const proPrice = await prisma.planPrice.findUniqueOrThrow({
      where: { planId_currency_interval: { planId: pro.id, currency: 'USD', interval: 'MONTH' } },
    });
    const growthPrice = await prisma.planPrice.findUniqueOrThrow({
      where: { planId_currency_interval: { planId: growth.id, currency: 'USD', interval: 'MONTH' } },
    });
    proPriceId = proPrice.id;
    growthPriceId = growthPrice.id;
    growthPlanRzp = `plan_growth_${suffix}`;
    await prisma.planPrice.update({ where: { id: growthPrice.id }, data: { razorpayPlanId: growthPlanRzp } });

    // What beginCheckout stores before the buyer pays.
    await prisma.checkoutSession.create({
      data: {
        email: EMAIL,
        planId: pro.id,
        planPriceId: proPrice.id,
        currency: 'USD',
        interval: 'MONTH',
        amount: proPrice.amount,
        provider: 'RAZORPAY',
        providerRef: SUB_ID,
        details: { businessName: `Rzp Dental ${suffix}`, domain: `rzp-${suffix}.test.local`, industrySlug: 'dentist', country: 'GB', city: 'London' },
      },
    });
  });

  afterAll(async () => {
    await prisma.planPrice.update({ where: { id: growthPriceId }, data: { razorpayPlanId: null } });
    if (previousCredential) {
      await prisma.providerCredential.update({ where: { provider: 'razorpay' }, data: previousCredential });
    } else {
      await prisma.providerCredential.deleteMany({ where: { provider: 'razorpay' } });
    }
    const workspaces = await prisma.workspace.findMany({ where: { domain: { contains: suffix } }, select: { id: true } });
    const ids = workspaces.map((w) => w.id);
    await prisma.invoice.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.payment.deleteMany({ where: { workspaceId: { in: ids } } });
    await prisma.workspace.deleteMany({ where: { id: { in: ids } } });
    await prisma.checkoutSession.deleteMany({ where: { email: EMAIL } });
    await prisma.user.deleteMany({ where: { email: EMAIL } });
    await prisma.webhookEvent.deleteMany({ where: { eventId: { contains: suffix } } });
    await stopBoss();
    await disconnectPrisma();
  });

  it('rejects a bad signature with 401', async () => {
    const body = subscriptionEvent('subscription.activated', { id: SUB_ID, planId: 'plan_x', status: 'active', start: new Date(), end: new Date() });
    const result = await deliver(body, `evt_bad_${suffix}`, 'not-the-signature');
    expect(result.status).toBe(401);
  });

  it('activated → ACTIVE subscription, workspace and entitlements', async () => {
    const start = new Date();
    periodEnd = new Date(start.getTime() + 30 * DAY);
    const body = subscriptionEvent('subscription.activated', { id: SUB_ID, planId: 'plan_pro_old', status: 'active', start, end: periodEnd });
    const result = await deliver(body, `evt_act_${suffix}`);
    expect(result.status).toBe(200);
    expect(result.json.handled).toBe(true);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'RAZORPAY', providerSubId: SUB_ID } },
      include: { workspace: true },
    });
    workspaceId = subscription.workspaceId;
    expect(subscription.status).toBe('ACTIVE');
    expect(subscription.planPriceId).toBe(proPriceId);
    expect(subscription.workspace.country).toBe('GB');
    expect(subscription.workspace.city).toBe('London');
    expect(await can(workspaceId, 'wordpress_publish')).toBe(true);
    expect(await can(workspaceId, 'done_for_you')).toBe(false);

    const session = await prisma.checkoutSession.findFirstOrThrow({ where: { providerRef: SUB_ID } });
    expect(session.status).toBe('COMPLETED');
  });

  it('ignores a duplicate delivery of the same event', async () => {
    const body = subscriptionEvent('subscription.activated', { id: SUB_ID, planId: 'plan_pro_old', status: 'active', start: new Date(), end: periodEnd });
    const result = await deliver(body, `evt_act_${suffix}`);
    expect(result.json.duplicate).toBe(true);
    expect(await prisma.workspace.count({ where: { domain: { contains: suffix } } })).toBe(1);
  });

  it('charged → payment, invoice and a longer period', async () => {
    const start = new Date(periodEnd.getTime());
    const end = new Date(start.getTime() + 30 * DAY);
    const body = subscriptionEvent(
      'subscription.charged',
      { id: SUB_ID, planId: 'plan_pro_old', status: 'active', start, end },
      { id: `pay_${suffix}`, amount: 149, currency: 'USD' },
    );
    const result = await deliver(body, `evt_chg_${suffix}`);
    expect(result.json.handled).toBe(true);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'RAZORPAY', providerSubId: SUB_ID } },
    });
    expect(subscription.periodEnd?.getTime()).toBe(Math.floor(end.getTime() / 1000) * 1000);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'RAZORPAY', providerId: `pay_${suffix}` } },
    });
    expect(payment.status).toBe('SUCCEEDED');
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { paymentId: payment.id } });
    expect(invoice.number).toMatch(/^INV-\d{4}-\d{2}-\d{4}$/);
  });

  it('pending → PAST_DUE and the day-0 dunning email', async () => {
    const body = subscriptionEvent('subscription.pending', { id: SUB_ID, planId: 'plan_pro_old', status: 'pending', start: new Date(), end: periodEnd });
    await deliver(body, `evt_pend_${suffix}`);
    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'RAZORPAY', providerSubId: SUB_ID } },
    });
    expect(subscription.status).toBe('PAST_DUE');

    const step = await runDunningStep({ subscriptionId: subscription.id, step: 0 });
    expect(step.sent).toBeGreaterThan(0);
    expect(await prisma.emailLog.count({ where: { workspaceId, template: 'payment-failed-0' } })).toBeGreaterThan(0);
  });

  it('halted → workspace PAUSED; a later charge restores it', async () => {
    const halted = subscriptionEvent('subscription.halted', { id: SUB_ID, planId: 'plan_pro_old', status: 'halted', start: new Date(), end: periodEnd });
    await deliver(halted, `evt_halt_${suffix}`);
    expect((await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).status).toBe('PAUSED');

    const charged = subscriptionEvent(
      'subscription.charged',
      { id: SUB_ID, planId: 'plan_pro_old', status: 'active', start: new Date(), end: new Date(Date.now() + 30 * DAY) },
      { id: `pay2_${suffix}`, amount: 149, currency: 'USD' },
    );
    await deliver(charged, `evt_chg2_${suffix}`);
    expect((await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).status).toBe('ACTIVE');
  });

  it('updated → the new plan and its features', async () => {
    const body = subscriptionEvent('subscription.updated', { id: SUB_ID, planId: growthPlanRzp, status: 'active', start: new Date(), end: periodEnd });
    await deliver(body, `evt_upd_${suffix}`);
    const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { plan: true } });
    expect(workspace.plan?.key).toBe('growth');
    expect(await can(workspaceId, 'done_for_you')).toBe(true);
  });

  it('refund → Payment REFUNDED', async () => {
    await deliver(refundEvent({ id: `rfnd_${suffix}`, paymentId: `pay_${suffix}`, amount: 149, currency: 'USD' }), `evt_rfnd_${suffix}`);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { provider_providerId: { provider: 'RAZORPAY', providerId: `pay_${suffix}` } },
    });
    expect(payment.status).toBe('REFUNDED');
    expect(Number(payment.refundedAmount)).toBe(149);
  });

  it('cancelled → access until the period ends, then CANCELLED', async () => {
    const end = new Date(Date.now() + 10 * DAY);
    const body = subscriptionEvent('subscription.cancelled', { id: SUB_ID, planId: growthPlanRzp, status: 'cancelled', start: new Date(), end });
    await deliver(body, `evt_can_${suffix}`);

    const subscription = await prisma.subscription.findUniqueOrThrow({
      where: { provider_providerSubId: { provider: 'RAZORPAY', providerSubId: SUB_ID } },
    });
    expect(subscription.cancelAtPeriodEnd).toBe(true);
    expect(subscription.status).toBe('ACTIVE');
    expect(await can(workspaceId, 'done_for_you')).toBe(true);

    await prisma.subscription.update({ where: { id: subscription.id }, data: { periodEnd: end } });
    await expireSubscriptions(new Date(end.getTime() + DAY));
    expect((await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } })).status).toBe('CANCELLED');
    expect((await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).status).toBe('CANCELLED');
    expect(await can(workspaceId, 'done_for_you')).toBe(false);
  });
});
