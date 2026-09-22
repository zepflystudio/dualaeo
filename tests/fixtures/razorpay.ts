/**
 * Webhook bodies in Razorpay's real shape (event + payload.<entity>.entity,
 * amounts in the smallest currency unit, unix-second timestamps, `[]` for
 * empty notes). Only the fields our parser reads are filled in.
 */

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

type SubscriptionInput = {
  id: string;
  planId: string;
  status: string;
  start: Date;
  end: Date;
  notes?: Record<string, string>;
};

function subscriptionEntity(input: SubscriptionInput) {
  return {
    id: input.id,
    entity: 'subscription',
    plan_id: input.planId,
    customer_id: 'cust_test',
    status: input.status,
    current_start: seconds(input.start),
    current_end: seconds(input.end),
    ended_at: null,
    quantity: 1,
    notes: input.notes ?? [],
    charge_at: seconds(input.end),
    total_count: 120,
    paid_count: 1,
  };
}

function paymentEntity(input: { id: string; amount: number; currency: string; notes?: Record<string, string>; orderId?: string }) {
  return {
    id: input.id,
    entity: 'payment',
    amount: Math.round(input.amount * 100),
    currency: input.currency,
    status: 'captured',
    order_id: input.orderId ?? null,
    method: 'card',
    email: 'buyer@example.com',
    notes: input.notes ?? [],
    created_at: seconds(new Date()),
  };
}

export function subscriptionEvent(
  event:
    | 'subscription.activated'
    | 'subscription.charged'
    | 'subscription.pending'
    | 'subscription.halted'
    | 'subscription.cancelled'
    | 'subscription.updated',
  subscription: SubscriptionInput,
  payment?: { id: string; amount: number; currency: string },
) {
  return {
    entity: 'event',
    account_id: 'acc_test',
    event,
    contains: payment ? ['subscription', 'payment'] : ['subscription'],
    payload: {
      subscription: { entity: subscriptionEntity(subscription) },
      ...(payment ? { payment: { entity: paymentEntity(payment) } } : {}),
    },
    created_at: seconds(new Date()),
  };
}

export function paymentCapturedEvent(payment: {
  id: string;
  amount: number;
  currency: string;
  orderId: string;
  notes: Record<string, string>;
}) {
  return {
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.captured',
    contains: ['payment'],
    payload: { payment: { entity: paymentEntity(payment) } },
    created_at: seconds(new Date()),
  };
}

export function refundEvent(refund: { id: string; paymentId: string; amount: number; currency: string }) {
  return {
    entity: 'event',
    account_id: 'acc_test',
    event: 'refund.processed',
    contains: ['refund', 'payment'],
    payload: {
      refund: {
        entity: {
          id: refund.id,
          entity: 'refund',
          amount: Math.round(refund.amount * 100),
          currency: refund.currency,
          payment_id: refund.paymentId,
          status: 'processed',
        },
      },
    },
    created_at: seconds(new Date()),
  };
}
