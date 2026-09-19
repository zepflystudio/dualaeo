import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { verifyStripeSignature } from '@/lib/payments/stripe';
import {
  claimWebhookEvent,
  detailsFromMetadata,
  handleFailedPayment,
  handleRefund,
  handleSuccessfulPayment,
  markWebhookProcessed,
  recordInvoice,
  updateSubscriptionStatus,
  type WebhookOutcome,
} from '@/lib/payments/webhooks';
import type { SubscriptionStatus } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

const STATUS_MAP: Record<string, SubscriptionStatus> = {
  active: 'ACTIVE',
  trialing: 'TRIALING',
  past_due: 'PAST_DUE',
  unpaid: 'PAST_DUE',
  canceled: 'CANCELLED',
  incomplete: 'INCOMPLETE',
  incomplete_expired: 'CANCELLED',
};

function toDate(seconds: number | null | undefined): Date | null {
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null;
}

/** Stripe webhooks: signature-verified and idempotent via `WebhookEvent`. */
export async function POST(request: Request): Promise<NextResponse> {
  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = await verifyStripeSignature(rawBody, request.headers.get('stripe-signature'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid signature.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const claim = await claimWebhookEvent({
    provider: 'stripe',
    eventId: event.id,
    type: event.type,
    payload: event.data.object,
  });
  if (!claim.fresh) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const outcome = await route(event);
    await markWebhookProcessed(claim.id, outcome.handled ? undefined : outcome.note);
    return NextResponse.json({ received: true, ...outcome });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markWebhookProcessed(claim.id, message);
    // 500 asks Stripe to retry — the event id keeps the retry idempotent.
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function route(event: Stripe.Event): Promise<WebhookOutcome> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.payment_status !== 'paid' && session.mode === 'payment') {
        return { handled: false, note: `Session ${session.id} is not paid.` };
      }
      return handleSuccessfulPayment({
        provider: 'STRIPE',
        providerPaymentId:
          typeof session.payment_intent === 'string'
            ? session.payment_intent
            : (session.payment_intent?.id ?? session.id),
        providerCustomerId:
          typeof session.customer === 'string' ? session.customer : (session.customer?.id ?? null),
        providerSubscriptionId:
          typeof session.subscription === 'string'
            ? session.subscription
            : (session.subscription?.id ?? null),
        amount: (session.amount_total ?? 0) / 100,
        currency: session.currency ?? 'usd',
        details: detailsFromMetadata(session.metadata ?? {}),
      });
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      const status =
        event.type === 'customer.subscription.deleted'
          ? 'CANCELLED'
          : (STATUS_MAP[subscription.status] ?? 'INCOMPLETE');

      const item = subscription.items.data[0];
      return updateSubscriptionStatus({
        provider: 'STRIPE',
        providerSubId: subscription.id,
        status,
        periodStart: toDate(item?.current_period_start),
        periodEnd: toDate(item?.current_period_end),
        cancelAt: toDate(subscription.cancel_at),
      });
    }

    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      const subscriptionId = subscriptionIdFrom(invoice);

      await recordInvoice({
        provider: 'STRIPE',
        providerId: invoice.id ?? `inv_${event.id}`,
        providerSubId: subscriptionId,
        number: invoice.number ?? null,
        amount: (invoice.amount_due ?? 0) / 100,
        currency: invoice.currency ?? 'usd',
        status: event.type === 'invoice.paid' ? 'PAID' : 'OPEN',
        hostedUrl: invoice.hosted_invoice_url ?? null,
        pdfUrl: invoice.invoice_pdf ?? null,
        periodStart: toDate(invoice.period_start),
        periodEnd: toDate(invoice.period_end),
      });

      if (event.type === 'invoice.payment_failed') {
        return handleFailedPayment({
          provider: 'STRIPE',
          providerSubId: subscriptionId,
          providerPaymentId: invoice.id ?? `inv_${event.id}`,
          amount: (invoice.amount_due ?? 0) / 100,
          currency: invoice.currency ?? 'usd',
        });
      }

      if (subscriptionId) {
        return updateSubscriptionStatus({
          provider: 'STRIPE',
          providerSubId: subscriptionId,
          status: 'ACTIVE',
          periodStart: toDate(invoice.period_start),
          periodEnd: toDate(invoice.period_end),
        });
      }
      return { handled: true, note: 'Invoice recorded.' };
    }

    case 'charge.refunded': {
      const charge = event.data.object;
      const paymentIntent =
        typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : (charge.payment_intent?.id ?? charge.id);
      return handleRefund({ provider: 'STRIPE', providerPaymentId: paymentIntent });
    }

    default:
      return { handled: false, note: `Ignored ${event.type}.` };
  }
}

/** The subscription link moved onto invoice line items in recent API versions. */
function subscriptionIdFrom(invoice: Stripe.Invoice): string | null {
  const parent = invoice.parent as { subscription_details?: { subscription?: string | { id: string } } } | null;
  const fromParent = parent?.subscription_details?.subscription;
  if (typeof fromParent === 'string') return fromParent;
  if (fromParent?.id) return fromParent.id;

  for (const line of invoice.lines?.data ?? []) {
    const lineParent = line.parent as
      | { subscription_item_details?: { subscription?: string } }
      | null;
    const candidate = lineParent?.subscription_item_details?.subscription;
    if (typeof candidate === 'string') return candidate;
  }
  return null;
}
