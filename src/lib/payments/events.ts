import { writeAuditLog } from '@/lib/audit';
import { randomToken } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { snapshotForPlan } from '@/lib/entitlements';
import type { CheckoutSessionModel } from '@/generated/prisma/models';
import type { PaymentProvider } from '@/generated/prisma/enums';
import type { NormalizedEvent, ProviderKey } from './provider';
import { addInterval, provisionPurchase, recordPayment, type PurchaseDetails } from './provision';
import { handleFailedPayment } from './webhooks';
import { storedAnalytics } from '@/lib/analytics/attribution';
import { trackEvent } from '@/lib/analytics/events';

/**
 * Business logic for billing consumes only NormalizedEvents (spec 13.2). The
 * webhook routes, the mock gateway and payment-link renewals all end here, and
 * every branch is idempotent so a replayed or duplicated event changes nothing.
 */

export type EventOutcome = { handled: boolean; note: string };

const AUDIT_CREDIT_DAYS = 30;

export async function applyEvent(provider: ProviderKey, event: NormalizedEvent): Promise<EventOutcome> {
  switch (event.type) {
    case 'SUB_ACTIVATED':
      return activate(provider, event);
    case 'SUB_RENEWED':
      return renew(provider, event);
    case 'SUB_PAYMENT_FAILED':
      if (!event.providerSubId) return { handled: false, note: 'Failed payment without a subscription.' };
      return handleFailedPayment({
        provider,
        providerSubId: event.providerSubId,
        providerPaymentId: event.paymentId,
        amount: event.amount,
        currency: event.currency,
      });
    case 'SUB_HALTED':
      return halt(provider, event.providerSubId);
    case 'SUB_CANCELLED':
      return cancelled(provider, event.providerSubId, event.endsAt);
    case 'SUB_PLAN_CHANGED':
      return planChanged(provider, event.providerSubId, event.providerPlanId);
    case 'ORDER_PAID':
      return orderPaid(provider, event);
    case 'REFUNDED':
      return refunded(provider, event.paymentId, event.refundId, event.amount);
    case 'IGNORED':
      return { handled: false, note: event.reason };
  }
}

// ───────────────────────────── sessions ─────────────────────────────

async function findSession(
  provider: PaymentProvider,
  ref: string | null | undefined,
  notes: Record<string, string>,
): Promise<CheckoutSessionModel | null> {
  if (notes.checkoutSessionId) {
    const byId = await prisma.checkoutSession.findUnique({ where: { id: notes.checkoutSessionId } });
    if (byId) return byId;
  }
  if (!ref) return null;
  return prisma.checkoutSession.findUnique({ where: { provider_providerRef: { provider, providerRef: ref } } });
}

async function detailsFrom(session: CheckoutSessionModel | null, notes: Record<string, string>): Promise<PurchaseDetails | null> {
  const stored = (session?.details ?? {}) as Record<string, string | null | undefined>;
  const plan = session ? await prisma.plan.findUnique({ where: { id: session.planId }, select: { key: true } }) : null;
  const planKey = plan?.key ?? notes.planKey;
  const email = session?.email ?? notes.email;
  if (!planKey || !email) return null;
  return {
    planKey,
    email,
    interval: session?.interval === 'YEAR' || notes.interval === 'YEAR' ? 'YEAR' : 'MONTH',
    businessName: stored.businessName ?? notes.businessName ?? undefined,
    domain: stored.domain ?? notes.domain ?? undefined,
    industrySlug: stored.industrySlug ?? notes.industrySlug ?? undefined,
    country: stored.country ?? notes.country ?? undefined,
    city: stored.city ?? notes.city ?? undefined,
    leadId: stored.leadId ?? notes.leadId ?? null,
    workspaceId: stored.workspaceId ?? notes.workspaceId ?? null,
    utm: (session?.utm ?? {}) as Record<string, string>,
  };
}

async function completeSession(session: CheckoutSessionModel | null, workspaceId: string): Promise<void> {
  if (!session || session.status === 'COMPLETED') return;
  await prisma.checkoutSession.update({
    where: { id: session.id },
    data: { status: 'COMPLETED', workspaceId, completedAt: new Date() },
  });
}

// ─────────────────────────── subscriptions ───────────────────────────

async function activate(
  provider: ProviderKey,
  event: Extract<NormalizedEvent, { type: 'SUB_ACTIVATED' | 'SUB_RENEWED' }>,
): Promise<EventOutcome> {
  const existing = await prisma.subscription.findUnique({
    where: { provider_providerSubId: { provider, providerSubId: event.providerSubId } },
  });
  if (existing) {
    // activated after charged, a resume, or a duplicate: make sure it is live.
    if (event.paymentId) return renew(provider, { ...event, type: 'SUB_RENEWED' });
    await prisma.subscription.update({
      where: { id: existing.id },
      data: {
        status: 'ACTIVE',
        graceUntil: null,
        periodStart: event.periodStart ?? existing.periodStart,
        periodEnd: event.periodEnd ?? existing.periodEnd,
      },
    });
    await prisma.workspace.update({ where: { id: existing.workspaceId }, data: { status: 'ACTIVE' } });
    return { handled: true, note: `Subscription ${existing.id} is active.` };
  }

  const session = await findSession(provider, event.providerSubId, event.notes);
  const details = await detailsFrom(session, event.notes);
  if (!details) return { handled: false, note: 'No checkout session or plan/email in the notes.' };

  const result = await provisionPurchase({
    ...details,
    provider,
    providerPaymentId: event.paymentId ?? null,
    providerSubscriptionId: event.providerSubId,
    providerCustomerId: event.customerId ?? null,
    providerPlanId: event.providerPlanId ?? null,
    planPriceId: session?.planPriceId ?? null,
    periodStart: event.periodStart ?? null,
    periodEnd: event.periodEnd ?? null,
    checkoutSessionId: session?.id ?? null,
    amount: event.amount ?? Number(session?.amount ?? 0),
    currency: event.currency ?? session?.currency ?? 'USD',
    simulated: provider === 'MOCK',
  });
  await completeSession(session, result.workspaceId);
  if (result.subscriptionId) await redeemAuditCredit(result.workspaceId, result.subscriptionId);
  if (!result.alreadyProcessed) await trackPurchase(session, details.planKey, event.paymentId ?? event.providerSubId, event.amount ?? Number(session?.amount ?? 0), event.currency ?? session?.currency ?? 'USD');

  return {
    handled: true,
    note: result.alreadyProcessed ? `Already provisioned ${result.workspaceId}.` : `Provisioned workspace ${result.workspaceId}.`,
  };
}

async function renew(
  provider: ProviderKey,
  event: Extract<NormalizedEvent, { type: 'SUB_ACTIVATED' | 'SUB_RENEWED' }>,
): Promise<EventOutcome> {
  const subscription = await prisma.subscription.findUnique({
    where: { provider_providerSubId: { provider, providerSubId: event.providerSubId } },
    include: { plan: true, workspace: { select: { id: true } } },
  });
  // A charge can arrive before the activation event; it then provisions.
  if (!subscription) return activate(provider, { ...event, type: 'SUB_ACTIVATED' });

  const periodStart = event.periodStart ?? subscription.periodEnd ?? new Date();
  const periodEnd = event.periodEnd ?? addInterval(periodStart, subscription.interval);

  if (event.paymentId) {
    const email = await ownerEmail(subscription.workspaceId);
    const payment = await recordPayment({
      workspaceId: subscription.workspaceId,
      subscriptionId: subscription.id,
      provider,
      providerPaymentId: event.paymentId,
      kind: 'subscription',
      amount: event.amount ?? Number(subscription.amount),
      currency: event.currency ?? subscription.currency,
      email,
      description: `${subscription.plan.name} (${subscription.interval === 'YEAR' ? 'yearly' : 'monthly'})`,
      periodStart,
      periodEnd,
    });
    if (!payment.fresh) return { handled: true, note: `Payment ${event.paymentId} already recorded.` };
  }

  // Payment-link billing has no gateway plan to switch: a scheduled downgrade starts with the new period.
  let planId = subscription.planId;
  let scheduled: { planPriceId: string; amount: number } | null = null;
  if (subscription.billingMode === 'PAYMENT_LINK' && subscription.scheduledPlanId) {
    const price = await prisma.planPrice.findFirst({
      where: { planId: subscription.scheduledPlanId, currency: subscription.currency, interval: subscription.interval },
    });
    if (price) {
      planId = subscription.scheduledPlanId;
      scheduled = { planPriceId: price.id, amount: Number(price.amount) };
    }
  }

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      status: 'ACTIVE',
      graceUntil: null,
      periodStart,
      periodEnd,
      ...(scheduled ? { planId, planPriceId: scheduled.planPriceId, amount: scheduled.amount, scheduledPlanId: null } : {}),
      // Renewal is when plan edits reach existing subscribers (unless applied immediately).
      entitlementSnapshot: await snapshotForPlan(planId),
    },
  });
  await prisma.workspace.update({ where: { id: subscription.workspaceId }, data: { status: 'ACTIVE', planId } });
  return { handled: true, note: `Subscription ${subscription.id} renewed to ${periodEnd.toISOString().slice(0, 10)}.` };
}

async function halt(provider: ProviderKey, providerSubId: string): Promise<EventOutcome> {
  const subscription = await prisma.subscription.findUnique({
    where: { provider_providerSubId: { provider, providerSubId } },
  });
  if (!subscription) return { handled: false, note: 'Unknown subscription.' };
  await prisma.subscription.update({ where: { id: subscription.id }, data: { status: 'PAST_DUE' } });
  // Paused = read-only; any later successful charge restores it.
  await prisma.workspace.update({ where: { id: subscription.workspaceId }, data: { status: 'PAUSED' } });
  return { handled: true, note: `Subscription ${subscription.id} halted; workspace paused.` };
}

async function cancelled(provider: ProviderKey, providerSubId: string, endsAt: Date | null): Promise<EventOutcome> {
  const subscription = await prisma.subscription.findUnique({
    where: { provider_providerSubId: { provider, providerSubId } },
  });
  if (!subscription) return { handled: false, note: 'Unknown subscription.' };

  if (endsAt && endsAt.getTime() > Date.now()) {
    // Access runs until the period ends; the subscription-expiry job closes it then.
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { cancelAtPeriodEnd: true, cancelAt: endsAt, periodEnd: subscription.periodEnd ?? endsAt },
    });
    return { handled: true, note: `Subscription ${subscription.id} ends ${endsAt.toISOString().slice(0, 10)}.` };
  }

  await closeSubscription(subscription.id);
  return { handled: true, note: `Subscription ${subscription.id} cancelled.` };
}

/** Ends access now: CANCELLED workspace is read-only, data kept 90 days. */
export async function closeSubscription(subscriptionId: string): Promise<void> {
  const subscription = await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { status: 'CANCELLED', cancelAt: new Date() },
  });
  const other = await prisma.subscription.count({
    where: { workspaceId: subscription.workspaceId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
  });
  if (other === 0) {
    await prisma.workspace.update({ where: { id: subscription.workspaceId }, data: { status: 'CANCELLED' } });
  }
}

async function planChanged(provider: ProviderKey, providerSubId: string, providerPlanId: string): Promise<EventOutcome> {
  const subscription = await prisma.subscription.findUnique({
    where: { provider_providerSubId: { provider, providerSubId } },
  });
  if (!subscription) return { handled: false, note: 'Unknown subscription.' };
  if (subscription.providerPlanId === providerPlanId) return { handled: true, note: 'Plan unchanged.' };

  const price = await prisma.planPrice.findFirst({
    where: provider === 'STRIPE' ? { stripePriceId: providerPlanId } : { razorpayPlanId: providerPlanId },
  });
  if (!price) return { handled: false, note: `No PlanPrice for gateway plan ${providerPlanId}.` };

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      planId: price.planId,
      planPriceId: price.id,
      providerPlanId,
      amount: price.amount,
      interval: price.interval,
      scheduledPlanId: null,
      entitlementSnapshot: await snapshotForPlan(price.planId),
    },
  });
  await prisma.workspace.update({ where: { id: subscription.workspaceId }, data: { planId: price.planId } });
  await writeAuditLog({
    actorId: null,
    action: 'subscription.plan_changed',
    entity: 'Subscription',
    entityId: subscription.id,
    diff: { from: subscription.planId, to: price.planId },
  });
  return { handled: true, note: `Subscription ${subscription.id} moved to plan ${price.planId}.` };
}

// ─────────────────────────── one-time + links ───────────────────────────

async function orderPaid(provider: ProviderKey, event: Extract<NormalizedEvent, { type: 'ORDER_PAID' }>): Promise<EventOutcome> {
  const kind = event.notes.kind;

  if (kind === 'link_renewal') {
    const subscription = event.notes.subscriptionId
      ? await prisma.subscription.findUnique({ where: { id: event.notes.subscriptionId } })
      : null;
    if (!subscription) return { handled: false, note: 'Payment link without a subscription.' };
    const from = subscription.periodEnd && subscription.periodEnd > new Date() ? subscription.periodEnd : new Date();
    return renew(subscription.provider as ProviderKey, {
      eventId: event.eventId,
      rawType: event.rawType,
      type: 'SUB_RENEWED',
      providerSubId: subscription.providerSubId ?? '',
      paymentId: event.paymentId,
      amount: event.amount,
      currency: event.currency,
      periodStart: from,
      periodEnd: addInterval(from, subscription.interval),
      notes: event.notes,
    });
  }

  const session = await findSession(provider, event.orderId, event.notes);
  const details = await detailsFrom(session, event.notes);
  if (!details) return { handled: false, note: 'No checkout session or plan/email in the notes.' };

  const recurring = kind === 'link_first';
  const result = await provisionPurchase({
    ...details,
    provider,
    providerPaymentId: event.paymentId,
    providerSubscriptionId: recurring ? `link_${session?.id ?? event.paymentId}` : null,
    billingMode: recurring ? 'PAYMENT_LINK' : 'SUBSCRIPTION',
    planPriceId: session?.planPriceId ?? null,
    checkoutSessionId: session?.id ?? null,
    amount: event.amount,
    currency: event.currency,
    simulated: provider === 'MOCK',
  });
  await completeSession(session, result.workspaceId);
  if (!result.alreadyProcessed) await trackPurchase(session, details.planKey, event.paymentId, event.amount, event.currency);

  if (!recurring && result.paymentId && !result.alreadyProcessed) {
    await issueAuditCredit(result.workspaceId, result.paymentId, event.amount, event.currency);
  }
  if (recurring && result.subscriptionId) await redeemAuditCredit(result.workspaceId, result.subscriptionId);

  return { handled: true, note: `Order ${event.paymentId} provisioned workspace ${result.workspaceId}.` };
}

// ─────────────────────────────── refunds ───────────────────────────────

async function refunded(provider: ProviderKey, paymentId: string, refundId: string, amount: number | null): Promise<EventOutcome> {
  const payment = await prisma.payment.findUnique({
    where: { provider_providerId: { provider, providerId: paymentId } },
  });
  if (!payment) return { handled: false, note: 'Unknown payment.' };

  const meta = (payment.meta ?? {}) as { refunds?: string[] };
  if (meta.refunds?.includes(refundId)) return { handled: true, note: `Refund ${refundId} already recorded.` };

  const total = Number(payment.amount);
  const refundedAmount = Math.min(total, Number(payment.refundedAmount) + (amount ?? total));
  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      refundedAmount,
      status: refundedAmount >= total ? 'REFUNDED' : payment.status,
      meta: { ...meta, refunds: [...(meta.refunds ?? []), refundId] },
    },
  });
  await writeAuditLog({
    actorId: null,
    action: 'payment.refunded',
    entity: 'Payment',
    entityId: payment.id,
    diff: { refundId, amount: amount ?? total, refundedAmount },
  });
  return { handled: true, note: `Payment ${payment.id} refunded ${amount ?? total}.` };
}

// ─────────────────────────────── credits ───────────────────────────────

/** The audit fee comes back if the customer starts a done-for-you plan within 30 days. */
async function issueAuditCredit(workspaceId: string, paymentId: string, amount: number, currency: string): Promise<void> {
  const exists = await prisma.coupon.findFirst({ where: { sourcePaymentId: paymentId } });
  if (exists) return;
  await prisma.coupon.create({
    data: {
      code: `AUDIT-${randomToken(6).toUpperCase()}`,
      workspaceId,
      kind: 'AUDIT_CREDIT',
      amount,
      currency: currency.toUpperCase(),
      sourcePaymentId: paymentId,
      expiresAt: new Date(Date.now() + AUDIT_CREDIT_DAYS * 24 * 60 * 60 * 1000),
    },
  });
}

async function redeemAuditCredit(workspaceId: string, subscriptionId: string): Promise<void> {
  const subscription = await prisma.subscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
  if (subscription?.plan.group !== 'DONE_FOR_YOU') return;

  const coupon = await prisma.coupon.findFirst({
    where: { workspaceId, kind: 'AUDIT_CREDIT', redeemedAt: null, expiresAt: { gt: new Date() } },
  });
  if (!coupon?.sourcePaymentId) return;
  const source = await prisma.payment.findUnique({ where: { id: coupon.sourcePaymentId } });
  if (!source) return;

  // Claim first so two activations can never refund twice.
  const claimed = await prisma.coupon.updateMany({
    where: { id: coupon.id, redeemedAt: null },
    data: { redeemedAt: new Date(), redeemedSubscriptionId: subscriptionId },
  });
  if (claimed.count === 0) return;

  const { adapterFor } = await import('./providers');
  const refund = await adapterFor(source.provider as ProviderKey).refund({
    paymentId: source.providerId,
    amount: Number(coupon.amount),
    notes: { reason: 'Audit fee credited against a done-for-you plan', coupon: coupon.code },
  });
  await refunded(source.provider as ProviderKey, source.providerId, refund.refundId, Number(coupon.amount));
}

/** GA4 purchase through the Measurement Protocol, so revenue in GA is exact (spec 11.8). */
async function trackPurchase(
  session: CheckoutSessionModel | null,
  planKey: string,
  transactionId: string,
  value: number,
  currency: string,
): Promise<void> {
  const analytics = storedAnalytics(session?.utm);
  if (!analytics) return;
  // Accounts are created by the first purchase, so that is also the signup.
  await trackEvent('signup', { method: 'checkout', plan: planKey }, analytics);
  await trackEvent('purchase', { transaction_id: transactionId, value, currency: currency.toUpperCase(), plan: planKey }, analytics);
}

async function ownerEmail(workspaceId: string): Promise<string> {
  const owner = await prisma.membership.findFirst({
    where: { workspaceId, role: 'OWNER' },
    include: { user: { select: { email: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return owner?.user.email ?? '';
}
