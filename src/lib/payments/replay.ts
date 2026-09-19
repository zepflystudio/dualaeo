import { prisma } from '@/lib/db';
import {
  detailsFromMetadata,
  handleFailedPayment,
  handleRefund,
  handleSuccessfulPayment,
  markWebhookProcessed,
  updateSubscriptionStatus,
  type WebhookOutcome,
} from './webhooks';
import type { RazorpayWebhook } from './razorpay';
import type { SubscriptionStatus } from '@/generated/prisma/enums';

type StripeSessionish = {
  id?: string;
  payment_intent?: string | { id?: string };
  customer?: string | { id?: string };
  subscription?: string | { id?: string };
  amount_total?: number;
  currency?: string;
  metadata?: Record<string, string>;
  status?: string;
};

const STRIPE_STATUS: Record<string, SubscriptionStatus> = {
  active: 'ACTIVE',
  trialing: 'TRIALING',
  past_due: 'PAST_DUE',
  canceled: 'CANCELLED',
  incomplete: 'INCOMPLETE',
};

function idOf(value: string | { id?: string } | undefined): string | null {
  if (typeof value === 'string') return value;
  return value?.id ?? null;
}

/**
 * Re-runs a stored webhook payload. Used by the admin "replay" button after a
 * transient failure; every handler it calls is idempotent.
 */
export async function replayWebhookEvent(id: string): Promise<WebhookOutcome> {
  const event = await prisma.webhookEvent.findUnique({ where: { id } });
  if (!event) return { handled: false, note: 'Event not found.' };

  let outcome: WebhookOutcome;
  try {
    outcome =
      event.provider === 'stripe'
        ? await replayStripe(event.type, event.payload as StripeSessionish)
        : await replayRazorpay(event.type, event.payload as RazorpayWebhook);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markWebhookProcessed(event.id, message);
    return { handled: false, note: message };
  }

  await markWebhookProcessed(event.id, outcome.handled ? undefined : outcome.note);
  return outcome;
}

async function replayStripe(type: string, payload: StripeSessionish): Promise<WebhookOutcome> {
  if (type === 'checkout.session.completed') {
    return handleSuccessfulPayment({
      provider: 'STRIPE',
      providerPaymentId: idOf(payload.payment_intent) ?? payload.id ?? 'unknown',
      providerCustomerId: idOf(payload.customer),
      providerSubscriptionId: idOf(payload.subscription),
      amount: (payload.amount_total ?? 0) / 100,
      currency: payload.currency ?? 'usd',
      details: detailsFromMetadata(payload.metadata ?? {}),
    });
  }

  if (type.startsWith('customer.subscription.')) {
    const subscriptionId = payload.id;
    if (!subscriptionId) return { handled: false, note: 'No subscription id in the payload.' };
    return updateSubscriptionStatus({
      provider: 'STRIPE',
      providerSubId: subscriptionId,
      status:
        type === 'customer.subscription.deleted'
          ? 'CANCELLED'
          : (STRIPE_STATUS[payload.status ?? ''] ?? 'INCOMPLETE'),
    });
  }

  if (type === 'invoice.payment_failed') {
    return handleFailedPayment({
      provider: 'STRIPE',
      providerSubId: idOf(payload.subscription),
      providerPaymentId: payload.id ?? 'unknown',
      amount: (payload.amount_total ?? 0) / 100,
      currency: payload.currency ?? 'usd',
    });
  }

  if (type === 'charge.refunded') {
    return handleRefund({
      provider: 'STRIPE',
      providerPaymentId: idOf(payload.payment_intent) ?? payload.id ?? 'unknown',
    });
  }

  return { handled: false, note: `Replay is not implemented for ${type}.` };
}

async function replayRazorpay(type: string, payload: RazorpayWebhook): Promise<WebhookOutcome> {
  const payment = payload.payload?.payment?.entity;
  const subscription = payload.payload?.subscription?.entity;

  if ((type === 'payment.captured' || type === 'payment_link.paid') && payment?.id) {
    const notes = payment.notes ?? {};
    return handleSuccessfulPayment({
      provider: 'RAZORPAY',
      providerPaymentId: payment.id,
      providerSubscriptionId: subscription?.id ?? null,
      amount: (payment.amount ?? 0) / 100,
      currency: (payment.currency ?? 'INR').toLowerCase(),
      details: detailsFromMetadata({ ...notes, email: notes.email ?? payment.email }),
    });
  }

  if (type === 'payment.failed' && payment?.id) {
    return handleFailedPayment({
      provider: 'RAZORPAY',
      providerSubId: subscription?.id ?? null,
      providerPaymentId: payment.id,
      amount: (payment.amount ?? 0) / 100,
      currency: (payment.currency ?? 'INR').toLowerCase(),
    });
  }

  const refund = payload.payload?.refund?.entity;
  if (type.startsWith('refund.') && refund?.payment_id) {
    return handleRefund({ provider: 'RAZORPAY', providerPaymentId: refund.payment_id });
  }

  return { handled: false, note: `Replay is not implemented for ${type}.` };
}
