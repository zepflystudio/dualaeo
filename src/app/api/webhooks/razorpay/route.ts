import { NextResponse } from 'next/server';
import { verifyRazorpaySignature, type RazorpayWebhook } from '@/lib/payments/razorpay';
import {
  claimWebhookEvent,
  detailsFromMetadata,
  handleFailedPayment,
  handleRefund,
  handleSuccessfulPayment,
  markWebhookProcessed,
  updateSubscriptionStatus,
  type WebhookOutcome,
} from '@/lib/payments/webhooks';
import type { SubscriptionStatus } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

const STATUS_MAP: Record<string, SubscriptionStatus> = {
  created: 'INCOMPLETE',
  authenticated: 'INCOMPLETE',
  active: 'ACTIVE',
  pending: 'PAST_DUE',
  halted: 'PAST_DUE',
  cancelled: 'CANCELLED',
  completed: 'CANCELLED',
  expired: 'CANCELLED',
};

function toDate(seconds: number | undefined): Date | null {
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null;
}

/** Razorpay webhooks: HMAC-verified and idempotent via `WebhookEvent`. */
export async function POST(request: Request): Promise<NextResponse> {
  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature');

  let valid = false;
  try {
    valid = await verifyRazorpaySignature(rawBody, signature);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Verification failed.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!valid) return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });

  const body = JSON.parse(rawBody) as RazorpayWebhook;
  const eventType = body.event ?? 'unknown';
  // Razorpay has no event id in the body, so the delivery signature is the key.
  const eventId = request.headers.get('x-razorpay-event-id') ?? (signature as string);

  const claim = await claimWebhookEvent({
    provider: 'razorpay',
    eventId,
    type: eventType,
    payload: body,
  });
  if (!claim.fresh) return NextResponse.json({ received: true, duplicate: true });

  try {
    const outcome = await route(body, eventType);
    await markWebhookProcessed(claim.id, outcome.handled ? undefined : outcome.note);
    return NextResponse.json({ received: true, ...outcome });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markWebhookProcessed(claim.id, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function route(body: RazorpayWebhook, eventType: string): Promise<WebhookOutcome> {
  const payment = body.payload?.payment?.entity;
  const subscription = body.payload?.subscription?.entity;

  switch (eventType) {
    case 'payment_link.paid':
    case 'payment.captured': {
      if (!payment?.id) return { handled: false, note: 'No payment entity.' };
      const notes = payment.notes ?? {};
      return handleSuccessfulPayment({
        provider: 'RAZORPAY',
        providerPaymentId: payment.id,
        amount: (payment.amount ?? 0) / 100,
        currency: (payment.currency ?? 'INR').toLowerCase(),
        details: detailsFromMetadata({ ...notes, email: notes.email ?? payment.email }),
      });
    }

    case 'subscription.activated':
    case 'subscription.charged': {
      if (!subscription?.id) return { handled: false, note: 'No subscription entity.' };
      const notes = subscription.notes ?? {};

      if (payment?.id) {
        // The first charge is what provisions the account.
        return handleSuccessfulPayment({
          provider: 'RAZORPAY',
          providerPaymentId: payment.id,
          providerCustomerId: subscription.customer_id ?? null,
          providerSubscriptionId: subscription.id,
          amount: (payment.amount ?? 0) / 100,
          currency: (payment.currency ?? 'INR').toLowerCase(),
          details: detailsFromMetadata({ ...notes, email: notes.email ?? payment.email }),
        });
      }

      return updateSubscriptionStatus({
        provider: 'RAZORPAY',
        providerSubId: subscription.id,
        status: 'ACTIVE',
        periodStart: toDate(subscription.current_start),
        periodEnd: toDate(subscription.current_end),
      });
    }

    case 'subscription.pending':
    case 'subscription.halted':
    case 'subscription.cancelled':
    case 'subscription.completed': {
      if (!subscription?.id) return { handled: false, note: 'No subscription entity.' };
      return updateSubscriptionStatus({
        provider: 'RAZORPAY',
        providerSubId: subscription.id,
        status: STATUS_MAP[subscription.status ?? ''] ?? 'CANCELLED',
        periodStart: toDate(subscription.current_start),
        periodEnd: toDate(subscription.current_end),
      });
    }

    case 'payment.failed': {
      if (!payment?.id) return { handled: false, note: 'No payment entity.' };
      return handleFailedPayment({
        provider: 'RAZORPAY',
        providerSubId: subscription?.id ?? null,
        providerPaymentId: payment.id,
        amount: (payment.amount ?? 0) / 100,
        currency: (payment.currency ?? 'INR').toLowerCase(),
      });
    }

    case 'refund.processed':
    case 'refund.created': {
      const refund = body.payload?.refund?.entity;
      if (!refund?.payment_id) return { handled: false, note: 'No refund entity.' };
      return handleRefund({ provider: 'RAZORPAY', providerPaymentId: refund.payment_id });
    }

    default:
      return { handled: false, note: `Ignored ${eventType}.` };
  }
}
