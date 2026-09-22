import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { snapshotForPlan } from '@/lib/entitlements';
import { ensureProviderPlan } from './checkout';
import type { ProviderKey } from './provider';
import { adapterFor } from './providers';

const LIVE = ['ACTIVE', 'TRIALING', 'PAST_DUE'] as const;

function monthly(amount: number, interval: string): number {
  return interval === 'YEAR' ? amount / 12 : amount;
}

export async function liveSubscription(workspaceId: string) {
  return prisma.subscription.findFirst({
    where: { workspaceId, status: { in: [...LIVE] } },
    orderBy: { createdAt: 'desc' },
    include: { plan: true },
  });
}

/**
 * Plan change (spec 13.3): upgrades apply now, downgrades at the end of the
 * cycle. Entitlements move when the gateway's `subscription.updated` webhook
 * arrives (immediately for the mock gateway).
 */
export async function changePlan(input: {
  workspaceId: string;
  planKey: string;
  interval?: 'MONTH' | 'YEAR';
  actorId: string | null;
}): Promise<{ when: 'now' | 'cycle_end'; message: string }> {
  const subscription = await liveSubscription(input.workspaceId);
  if (!subscription) throw new Error('There is no active subscription to change.');

  const plan = await prisma.plan.findUnique({ where: { key: input.planKey } });
  if (!plan || !plan.active || plan.kind !== 'RECURRING') throw new Error('That plan cannot be switched to.');

  const interval = input.interval ?? (subscription.interval === 'YEAR' ? 'YEAR' : 'MONTH');
  const price = await prisma.planPrice.findFirst({
    where: { planId: plan.id, currency: subscription.currency.toUpperCase(), interval, active: true },
  });
  if (!price) throw new Error(`${plan.name} has no ${subscription.currency.toUpperCase()} price for that billing period.`);
  if (price.planId === subscription.planId && price.interval === subscription.interval) {
    return { when: 'now', message: 'You are already on that plan.' };
  }

  const upgrade = monthly(Number(price.amount), price.interval) > monthly(Number(subscription.amount), subscription.interval);
  const when = upgrade ? 'now' : 'cycle_end';
  const provider = subscription.provider as ProviderKey;

  if (subscription.billingMode === 'PAYMENT_LINK') {
    // No gateway subscription to patch: upgrades take effect now, downgrades with the next link.
    if (upgrade) await moveToPrice(subscription.id, price.id);
    else await prisma.subscription.update({ where: { id: subscription.id }, data: { scheduledPlanId: plan.id } });
  } else {
    const providerPlanId = await ensureProviderPlan(price, plan, provider);
    await adapterFor(provider).changePlan({ subscriptionId: subscription.providerSubId ?? '', providerPlanId, when });
    if (!upgrade) {
      await prisma.subscription.update({ where: { id: subscription.id }, data: { scheduledPlanId: plan.id } });
    }
    // The mock gateway sends no webhook, so apply what `subscription.updated` would.
    if (provider === 'MOCK' && upgrade) await moveToPrice(subscription.id, price.id, providerPlanId);
  }

  await writeAuditLog({
    actorId: input.actorId,
    action: 'subscription.change_requested',
    entity: 'Subscription',
    entityId: subscription.id,
    diff: { from: subscription.plan.key, to: plan.key, interval, when },
  });

  return {
    when,
    message: upgrade
      ? `Switched to ${plan.name}. The new features are yours now.`
      : `${plan.name} starts at the end of this billing period.`,
  };
}

async function moveToPrice(subscriptionId: string, priceId: string, providerPlanId?: string): Promise<void> {
  const price = await prisma.planPrice.findUniqueOrThrow({ where: { id: priceId } });
  const subscription = await prisma.subscription.update({
    where: { id: subscriptionId },
    data: {
      planId: price.planId,
      planPriceId: price.id,
      amount: price.amount,
      interval: price.interval,
      scheduledPlanId: null,
      ...(providerPlanId ? { providerPlanId } : {}),
      entitlementSnapshot: await snapshotForPlan(price.planId),
    },
  });
  await prisma.workspace.update({ where: { id: subscription.workspaceId }, data: { planId: price.planId } });
}

/** Cancel at the end of the cycle: access runs until periodEnd, then the expiry job closes it. */
export async function cancelAtPeriodEnd(input: { workspaceId: string; actorId: string | null }): Promise<{ endsAt: Date | null }> {
  const subscription = await liveSubscription(input.workspaceId);
  if (!subscription) throw new Error('There is no active subscription to cancel.');

  if (subscription.billingMode === 'SUBSCRIPTION' && subscription.providerSubId) {
    await adapterFor(subscription.provider as ProviderKey).cancel({ subscriptionId: subscription.providerSubId, atCycleEnd: true });
  }
  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { cancelAtPeriodEnd: true, cancelAt: subscription.periodEnd },
  });
  await writeAuditLog({
    actorId: input.actorId,
    action: 'subscription.cancel_at_period_end',
    entity: 'Subscription',
    entityId: subscription.id,
    diff: { periodEnd: subscription.periodEnd?.toISOString() ?? null },
  });
  return { endsAt: subscription.periodEnd };
}

/** Admin refund, full or partial (spec 13.3). The gateway's refund webhook confirms it too; both paths are idempotent. */
export async function refundPayment(input: {
  paymentId: string;
  amount?: number;
  reason: string;
  actorId: string;
}): Promise<{ refundId: string }> {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: input.paymentId } });
  if (payment.status !== 'SUCCEEDED') throw new Error('Only successful payments can be refunded.');
  const remaining = Number(payment.amount) - Number(payment.refundedAmount);
  const amount = input.amount ?? remaining;
  if (amount <= 0 || amount > remaining + 0.001) throw new Error(`You can refund at most ${remaining.toFixed(2)}.`);

  const provider = payment.provider as ProviderKey;
  const { refundId } = await adapterFor(provider).refund({
    paymentId: payment.providerId,
    amount,
    notes: { reason: input.reason.slice(0, 200) },
  });
  const { applyEvent } = await import('./events');
  await applyEvent(provider, {
    eventId: `admin_refund_${refundId}`,
    rawType: 'admin.refund',
    type: 'REFUNDED',
    paymentId: payment.providerId,
    refundId,
    amount,
  });
  await prisma.payment.update({ where: { id: payment.id }, data: { refundReason: input.reason } });
  await writeAuditLog({
    actorId: input.actorId,
    action: 'payment.refund',
    entity: 'Payment',
    entityId: payment.id,
    diff: { amount, reason: input.reason, refundId },
  });
  return { refundId };
}

/** "Apply to existing subscribers now": rewrites every live snapshot on the plan. */
export async function applyPlanToSubscribers(planId: string): Promise<number> {
  const snapshot = await snapshotForPlan(planId);
  const result = await prisma.subscription.updateMany({
    where: { planId, status: { in: [...LIVE] } },
    data: { entitlementSnapshot: snapshot },
  });
  return result.count;
}

/** Creates gateway plans for every recurring price that has none yet ("Sync to Razorpay"). */
export async function syncPlanPrices(planId: string, provider: ProviderKey = 'RAZORPAY'): Promise<number> {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId }, include: { prices: true } });
  let synced = 0;
  for (const price of plan.prices) {
    if (!price.active || price.interval === 'ONCE' || price.billingMode !== 'SUBSCRIPTION') continue;
    const existing = provider === 'RAZORPAY' ? price.razorpayPlanId : price.stripePriceId;
    if (existing) continue;
    await ensureProviderPlan(price, plan, provider);
    synced += 1;
  }
  return synced;
}

/** Moves grandfathered subscribers (older gateway plan ids) onto the current price at their next cycle. */
export async function migrateSubscribers(priceId: string): Promise<number> {
  const price = await prisma.planPrice.findUniqueOrThrow({ where: { id: priceId } });
  if (!price.razorpayPlanId) throw new Error('Sync this price to Razorpay first.');
  const subscriptions = await prisma.subscription.findMany({
    where: {
      planId: price.planId,
      currency: price.currency,
      interval: price.interval,
      provider: 'RAZORPAY',
      billingMode: 'SUBSCRIPTION',
      status: { in: [...LIVE] },
      NOT: { providerPlanId: price.razorpayPlanId },
    },
  });
  for (const subscription of subscriptions) {
    await adapterFor('RAZORPAY').changePlan({
      subscriptionId: subscription.providerSubId ?? '',
      providerPlanId: price.razorpayPlanId,
      when: 'cycle_end',
    });
  }
  return subscriptions.length;
}
