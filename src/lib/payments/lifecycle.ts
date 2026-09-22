import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { formatMoney } from '@/lib/plans';
import { closeSubscription } from './events';
import type { ProviderKey } from './provider';
import { adapterFor } from './providers';
import { handleFailedPayment } from './webhooks';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Daily: ends subscriptions whose "cancel at period end" date has passed, and
 * starts dunning for payment-link subscriptions that were not paid in time.
 */
export async function expireSubscriptions(now: Date = new Date()): Promise<{ closed: number; overdue: number }> {
  const ending = await prisma.subscription.findMany({
    where: { cancelAtPeriodEnd: true, status: { in: ['ACTIVE', 'PAST_DUE', 'TRIALING'] }, periodEnd: { lt: now } },
    select: { id: true },
  });
  for (const subscription of ending) await closeSubscription(subscription.id);

  const unpaid = await prisma.subscription.findMany({
    where: { billingMode: 'PAYMENT_LINK', status: 'ACTIVE', cancelAtPeriodEnd: false, periodEnd: { lt: now } },
  });
  for (const subscription of unpaid) {
    await handleFailedPayment({
      provider: subscription.provider,
      providerSubId: subscription.providerSubId ?? '',
      providerPaymentId: `link_unpaid_${subscription.id}_${subscription.periodEnd?.toISOString().slice(0, 10)}`,
      amount: Number(subscription.amount),
      currency: subscription.currency,
    });
  }

  return { closed: ending.length, overdue: unpaid.length };
}

/**
 * PAYMENT_LINK billing (spec 13.3): 3 days before the period ends, create the
 * next period's link and email it. Once per period.
 */
export async function sendRenewalLinks(now: Date = new Date()): Promise<{ sent: number }> {
  const due = await prisma.subscription.findMany({
    where: {
      billingMode: 'PAYMENT_LINK',
      status: 'ACTIVE',
      cancelAtPeriodEnd: false,
      periodEnd: { gte: now, lte: new Date(now.getTime() + 3 * DAY) },
    },
    include: { plan: true },
  });

  let sent = 0;
  for (const subscription of due) {
    if (!subscription.periodEnd) continue;
    if (subscription.renewalLinkFor?.getTime() === subscription.periodEnd.getTime()) continue;

    const owner = await prisma.membership.findFirst({
      where: { workspaceId: subscription.workspaceId, role: 'OWNER' },
      include: { user: { select: { email: true } } },
    });
    if (!owner) continue;

    // A scheduled downgrade takes effect with the next paid period.
    const planId = subscription.scheduledPlanId ?? subscription.planId;
    const price = await prisma.planPrice.findFirst({
      where: { planId, currency: subscription.currency, interval: subscription.interval, active: true },
    });
    const amount = Number(price?.amount ?? subscription.amount);

    const link = await adapterFor(subscription.provider as ProviderKey).createPaymentLink({
      amount,
      currency: subscription.currency,
      description: `${subscription.plan.name} — next ${subscription.interval === 'YEAR' ? 'year' : 'month'}`,
      email: owner.user.email,
      notes: { kind: 'link_renewal', subscriptionId: subscription.id, planKey: subscription.plan.key },
      expireBy: new Date(subscription.periodEnd.getTime() + 7 * DAY),
    });

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { renewalLinkFor: subscription.periodEnd, renewalLinkUrl: link.url },
    });
    await sendTemplate({
      to: owner.user.email,
      template: 'payment-link',
      workspaceId: subscription.workspaceId,
      payload: {
        planName: subscription.plan.name,
        amount: formatMoney(amount, subscription.currency),
        dueDate: subscription.periodEnd.toISOString().slice(0, 10),
        payUrl: link.url,
      },
    });
    sent += 1;
  }
  return { sent };
}

/** Hourly: a checkout that was started and not finished gets a reminder at 1 hour and at 24 hours. */
export async function remindAbandonedCheckouts(now: Date = new Date()): Promise<{ sent: number }> {
  const candidates = await prisma.checkoutSession.findMany({
    where: {
      status: { in: ['STARTED', 'FAILED'] },
      reminderCount: { lt: 2 },
      createdAt: { lte: new Date(now.getTime() - 60 * 60 * 1000), gte: new Date(now.getTime() - 3 * DAY) },
    },
    take: 200,
  });

  let sent = 0;
  for (const session of candidates) {
    const dueAt = session.createdAt.getTime() + (session.reminderCount === 0 ? 60 * 60 * 1000 : DAY);
    if (now.getTime() < dueAt) continue;

    // Someone who has since bought (any plan) is not reminded.
    const bought = await prisma.checkoutSession.count({
      where: { email: session.email, status: 'COMPLETED', createdAt: { gte: session.createdAt } },
    });
    if (bought > 0) continue;

    const plan = await prisma.plan.findUnique({ where: { id: session.planId }, select: { key: true, name: true } });
    if (!plan) continue;
    const resumeUrl = `${appUrl()}/checkout/${plan.key}?currency=${session.currency}&interval=${session.interval}`;
    const result = await sendTemplate({
      to: session.email,
      template: 'checkout-reminder',
      payload: { planName: plan.name, resumeUrl },
    });
    await prisma.checkoutSession.update({
      where: { id: session.id },
      data: { reminderCount: { increment: 1 }, lastReminderAt: now },
    });
    if (result.ok) sent += 1;
  }
  return { sent };
}
