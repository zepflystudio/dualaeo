import { createHmac } from 'node:crypto';
import { safeEqual } from '@/lib/crypto';
import { appUrl } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import {
  fromMinorUnits,
  toMinorUnits,
  type NormalizedEvent,
  type PaymentProviderAdapter,
} from './provider';

/**
 * Razorpay International (spec 13.3): the default gateway for every launch
 * currency. Plain REST + HMAC; no SDK so the worker bundle stays small.
 */

const API = 'https://api.razorpay.com/v1';

async function config(): Promise<Record<string, string>> {
  const values = await getProviderConfig('razorpay');
  if (!values.keyId || !values.keySecret) throw new Error('Razorpay is not configured.');
  return values;
}

async function call<T>(path: string, init: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}): Promise<T> {
  const { keyId, keySecret } = await config();
  const response = await fetch(`${API}${path}`, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Razorpay ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as T;
}

/** Razorpay caps notes at 15 keys × 256 chars. */
export function trimNotes(notes: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(notes)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .slice(0, 15)
      .map(([key, value]) => [key, String(value).slice(0, 250)]),
  );
}

export function hmacHex(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

export type RazorpayWebhook = {
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayPayment };
    subscription?: { entity?: RazorpaySubscription };
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
    order?: { entity?: { id?: string; notes?: Record<string, string> } };
    payment_link?: { entity?: { id?: string; notes?: Record<string, string> } };
  };
};

export type RazorpayPayment = {
  id?: string;
  amount?: number;
  currency?: string;
  email?: string;
  notes?: Record<string, string> | unknown[];
  order_id?: string | null;
};

export type RazorpaySubscription = {
  id?: string;
  status?: string;
  plan_id?: string;
  notes?: Record<string, string> | unknown[];
  customer_id?: string;
  current_start?: number;
  current_end?: number;
  ended_at?: number | null;
  paid_count?: number;
};

/** Razorpay sends `[]` for empty notes. */
function notesOf(value: Record<string, string> | unknown[] | undefined): Record<string, string> {
  return value && !Array.isArray(value) ? value : {};
}

function toDate(seconds: number | undefined | null): Date | null {
  return typeof seconds === 'number' && seconds > 0 ? new Date(seconds * 1000) : null;
}

/** Turns a Razorpay webhook body into the one event shape our billing logic understands. */
export function parseRazorpayWebhook(body: RazorpayWebhook, eventId: string): NormalizedEvent {
  const rawType = body.event ?? 'unknown';
  const base = { eventId, rawType };
  const payment = body.payload?.payment?.entity;
  const subscription = body.payload?.subscription?.entity;

  switch (rawType) {
    case 'subscription.authenticated':
      // Mandate set up, nothing charged yet: activation or charge follows.
      return { ...base, type: 'IGNORED', reason: 'Authenticated; waiting for activation.' };

    case 'subscription.activated':
    case 'subscription.resumed':
    case 'subscription.charged': {
      if (!subscription?.id) return { ...base, type: 'IGNORED', reason: 'No subscription entity.' };
      return {
        ...base,
        type: rawType === 'subscription.charged' ? 'SUB_RENEWED' : 'SUB_ACTIVATED',
        providerSubId: subscription.id,
        providerPlanId: subscription.plan_id ?? null,
        customerId: subscription.customer_id ?? null,
        paymentId: payment?.id ?? null,
        amount: payment ? fromMinorUnits(payment.amount) : null,
        currency: payment?.currency ?? null,
        periodStart: toDate(subscription.current_start),
        periodEnd: toDate(subscription.current_end),
        notes: { ...notesOf(payment?.notes), ...notesOf(subscription.notes) },
      };
    }

    case 'subscription.pending': {
      if (!subscription?.id) return { ...base, type: 'IGNORED', reason: 'No subscription entity.' };
      return {
        ...base,
        type: 'SUB_PAYMENT_FAILED',
        providerSubId: subscription.id,
        paymentId: payment?.id ?? `pending_${subscription.id}_${subscription.current_end ?? 0}`,
        amount: fromMinorUnits(payment?.amount),
        currency: payment?.currency ?? 'USD',
      };
    }

    case 'subscription.halted':
    case 'subscription.paused':
      if (!subscription?.id) return { ...base, type: 'IGNORED', reason: 'No subscription entity.' };
      return { ...base, type: 'SUB_HALTED', providerSubId: subscription.id };

    case 'subscription.cancelled':
    case 'subscription.completed': {
      if (!subscription?.id) return { ...base, type: 'IGNORED', reason: 'No subscription entity.' };
      // Cancelled at cycle end: access runs to current_end. Immediate: ended_at is now.
      const endsAt = toDate(subscription.current_end);
      return {
        ...base,
        type: 'SUB_CANCELLED',
        providerSubId: subscription.id,
        endsAt: endsAt && endsAt.getTime() > Date.now() ? endsAt : null,
      };
    }

    case 'subscription.updated':
      if (!subscription?.id || !subscription.plan_id) {
        return { ...base, type: 'IGNORED', reason: 'No plan on the updated subscription.' };
      }
      return {
        ...base,
        type: 'SUB_PLAN_CHANGED',
        providerSubId: subscription.id,
        providerPlanId: subscription.plan_id,
      };

    case 'payment.captured':
    case 'order.paid':
    case 'payment_link.paid': {
      if (!payment?.id) return { ...base, type: 'IGNORED', reason: 'No payment entity.' };
      const notes = {
        ...notesOf(body.payload?.order?.entity?.notes),
        ...notesOf(body.payload?.payment_link?.entity?.notes),
        ...notesOf(payment.notes),
      };
      // Subscription charges also emit payment.captured; subscription.charged handles those.
      if (!notes.kind) return { ...base, type: 'IGNORED', reason: 'Payment without an order kind.' };
      return {
        ...base,
        type: 'ORDER_PAID',
        paymentId: payment.id,
        orderId: payment.order_id ?? body.payload?.order?.entity?.id ?? null,
        paymentLinkId: body.payload?.payment_link?.entity?.id ?? null,
        amount: fromMinorUnits(payment.amount),
        currency: payment.currency ?? 'USD',
        notes,
      };
    }

    case 'payment.failed': {
      if (!payment?.id) return { ...base, type: 'IGNORED', reason: 'No payment entity.' };
      return {
        ...base,
        type: 'SUB_PAYMENT_FAILED',
        providerSubId: subscription?.id ?? notesOf(payment.notes).subscriptionId ?? null,
        paymentId: payment.id,
        amount: fromMinorUnits(payment.amount),
        currency: payment.currency ?? 'USD',
      };
    }

    case 'refund.processed':
    case 'refund.created': {
      const refund = body.payload?.refund?.entity;
      if (!refund?.payment_id || !refund.id) return { ...base, type: 'IGNORED', reason: 'No refund entity.' };
      return {
        ...base,
        type: 'REFUNDED',
        paymentId: refund.payment_id,
        refundId: refund.id,
        amount: typeof refund.amount === 'number' ? fromMinorUnits(refund.amount) : null,
      };
    }

    default:
      return { ...base, type: 'IGNORED', reason: `Unhandled ${rawType}.` };
  }
}

export const razorpayAdapter: PaymentProviderAdapter = {
  key: 'RAZORPAY',

  async createCustomer({ email, name }) {
    const customer = await call<{ id: string }>('/customers', {
      body: { email, name: name.slice(0, 50), fail_existing: 0 },
    });
    return { customerId: customer.id };
  },

  async syncPlanPrice({ planName, amount, currency, interval }) {
    if (interval === 'ONCE') throw new Error('One-time prices use orders, not Razorpay plans.');
    const plan = await call<{ id: string }>('/plans', {
      body: {
        period: interval === 'YEAR' ? 'yearly' : 'monthly',
        interval: 1,
        item: { name: planName, amount: toMinorUnits(amount), currency: currency.toUpperCase() },
      },
    });
    return { providerPlanId: plan.id };
  },

  async createSubscription({ providerPlanId, interval, email, notes, display, amount, currency }) {
    const subscription = await call<{ id: string }>('/subscriptions', {
      body: {
        plan_id: providerPlanId,
        // 10 years either way (spec 13.3).
        total_count: interval === 'YEAR' ? 10 : 120,
        customer_notify: 1,
        notes: trimNotes(notes),
      },
    });
    const { keyId } = await config();
    return {
      subscriptionId: subscription.id,
      checkout: {
        kind: 'razorpay',
        keyId,
        subscriptionId: subscription.id,
        amount,
        currency,
        name: display.name,
        description: display.description,
        image: display.image ?? null,
        email,
      },
    };
  },

  async changePlan({ subscriptionId, providerPlanId, when }) {
    await call(`/subscriptions/${subscriptionId}`, {
      method: 'PATCH',
      body: { plan_id: providerPlanId, schedule_change_at: when, customer_notify: 1 },
    });
  },

  async cancel({ subscriptionId, atCycleEnd }) {
    await call(`/subscriptions/${subscriptionId}/cancel`, {
      body: { cancel_at_cycle_end: atCycleEnd ? 1 : 0 },
    });
  },

  async createOrder({ amount, currency, receipt, email, notes, display }) {
    const order = await call<{ id: string }>('/orders', {
      body: {
        amount: toMinorUnits(amount),
        currency: currency.toUpperCase(),
        receipt: receipt.slice(0, 40),
        notes: trimNotes(notes),
      },
    });
    const { keyId } = await config();
    return {
      orderId: order.id,
      checkout: {
        kind: 'razorpay',
        keyId,
        orderId: order.id,
        amount,
        currency,
        name: display.name,
        description: display.description,
        image: display.image ?? null,
        email,
      },
    };
  },

  async createPaymentLink({ amount, currency, description, email, notes, expireBy }) {
    const link = await call<{ id: string; short_url: string }>('/payment_links', {
      body: {
        amount: toMinorUnits(amount),
        currency: currency.toUpperCase(),
        description: description.slice(0, 2048),
        customer: { email },
        notify: { email: true, sms: false },
        reminder_enable: true,
        callback_url: `${appUrl()}/checkout/success`,
        callback_method: 'get',
        ...(expireBy ? { expire_by: Math.floor(expireBy.getTime() / 1000) } : {}),
        notes: trimNotes(notes),
      },
    });
    return { linkId: link.id, url: link.short_url };
  },

  async refund({ paymentId, amount, notes }) {
    const refund = await call<{ id: string }>(`/payments/${paymentId}/refund`, {
      body: {
        ...(typeof amount === 'number' ? { amount: toMinorUnits(amount) } : {}),
        ...(notes ? { notes: trimNotes(notes) } : {}),
      },
    });
    return { refundId: refund.id };
  },

  async verifyCheckout({ paymentId, signature, orderId, subscriptionId }) {
    const { keySecret } = await config();
    // Orders sign `order_id|payment_id`; subscriptions sign `payment_id|subscription_id`.
    const message = subscriptionId ? `${paymentId}|${subscriptionId}` : `${orderId ?? ''}|${paymentId}`;
    return safeEqual(hmacHex(keySecret, message), signature);
  },

  async verifyWebhook(rawBody, headers) {
    const values = await getProviderConfig('razorpay');
    if (!values.webhookSecret) throw new Error('Razorpay webhook secret is not configured.');
    const signature = headers.get('x-razorpay-signature');
    if (!signature) return false;
    return safeEqual(hmacHex(values.webhookSecret, rawBody), signature);
  },

  parseWebhook(rawBody, headers) {
    const body = JSON.parse(rawBody) as RazorpayWebhook;
    const eventId =
      headers.get('x-razorpay-event-id') ?? headers.get('x-razorpay-signature') ?? `rzp_${Date.now()}`;
    return parseRazorpayWebhook(body, eventId);
  },
};
