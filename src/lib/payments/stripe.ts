import Stripe from 'stripe';
import { appUrl } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import { toMinorUnits, type NormalizedEvent, type PaymentProviderAdapter } from './provider';

/**
 * Optional second gateway (spec 13.2): off unless the admin enables it. Uses
 * hosted Checkout (redirect), so there is no client-side signature to verify —
 * the webhook is the source of truth, as with Razorpay.
 */

export async function stripeClient(): Promise<Stripe> {
  const config = await getProviderConfig('stripe');
  if (!config.secretKey) throw new Error('Stripe is not configured.');
  return new Stripe(config.secretKey, { apiVersion: '2026-08-26.dahlia' });
}

export async function createStripePortalSession(customerId: string): Promise<string> {
  const stripe = await stripeClient();
  const session = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: `${appUrl()}/app` });
  return session.url;
}

type Loose = Record<string, unknown>;
const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const num = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const obj = (value: unknown): Loose => (value && typeof value === 'object' ? (value as Loose) : {});
const idOf = (value: unknown): string | null => str(value) ?? str(obj(value).id);
const date = (seconds: unknown): Date | null => (typeof seconds === 'number' ? new Date(seconds * 1000) : null);

function metadataOf(value: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(obj(value)).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

/** Stripe moved `invoice.subscription` under `parent` in newer API versions; accept both. */
function invoiceSubscription(invoice: Loose): string | null {
  return idOf(invoice.subscription) ?? idOf(obj(obj(invoice.parent).subscription_details).subscription);
}

export function parseStripeEvent(event: Loose): NormalizedEvent {
  const eventId = str(event.id) ?? `evt_${Date.now()}`;
  const rawType = str(event.type) ?? 'unknown';
  const base = { eventId, rawType };
  const object = obj(obj(event.data).object);

  switch (rawType) {
    case 'checkout.session.completed': {
      const notes = metadataOf(object.metadata);
      if (object.mode === 'subscription') {
        const subscription = idOf(object.subscription);
        if (!subscription) return { ...base, type: 'IGNORED', reason: 'Session without a subscription.' };
        return {
          ...base,
          type: 'SUB_ACTIVATED',
          providerSubId: subscription,
          customerId: idOf(object.customer),
          notes,
        };
      }
      if (object.payment_status !== 'paid') return { ...base, type: 'IGNORED', reason: 'Session not paid.' };
      return {
        ...base,
        type: 'ORDER_PAID',
        paymentId: idOf(object.payment_intent) ?? str(object.id) ?? eventId,
        orderId: str(object.id),
        amount: (num(object.amount_total) ?? 0) / 100,
        currency: (str(object.currency) ?? 'usd').toUpperCase(),
        notes,
      };
    }

    case 'invoice.paid': {
      const subscription = invoiceSubscription(object);
      if (!subscription) return { ...base, type: 'IGNORED', reason: 'Invoice without a subscription.' };
      const line = obj((obj(object.lines).data as unknown[] | undefined)?.[0]);
      const period = obj(line.period);
      return {
        ...base,
        type: 'SUB_RENEWED',
        providerSubId: subscription,
        paymentId: idOf(object.payment_intent) ?? str(object.id),
        amount: (num(object.amount_paid) ?? 0) / 100,
        currency: (str(object.currency) ?? 'usd').toUpperCase(),
        periodStart: date(period.start),
        periodEnd: date(period.end),
        customerId: idOf(object.customer),
        notes: {},
      };
    }

    case 'invoice.payment_failed':
      return {
        ...base,
        type: 'SUB_PAYMENT_FAILED',
        providerSubId: invoiceSubscription(object),
        paymentId: idOf(object.payment_intent) ?? str(object.id) ?? eventId,
        amount: (num(object.amount_due) ?? 0) / 100,
        currency: (str(object.currency) ?? 'usd').toUpperCase(),
      };

    case 'customer.subscription.deleted':
      return { ...base, type: 'SUB_CANCELLED', providerSubId: str(object.id) ?? '', endsAt: null };

    case 'customer.subscription.updated': {
      const item = obj((obj(object.items).data as unknown[] | undefined)?.[0]);
      if (object.cancel_at_period_end === true) {
        return {
          ...base,
          type: 'SUB_CANCELLED',
          providerSubId: str(object.id) ?? '',
          endsAt: date(item.current_period_end) ?? date(object.current_period_end),
        };
      }
      const price = idOf(item.price);
      if (!price) return { ...base, type: 'IGNORED', reason: 'No price on the subscription.' };
      return { ...base, type: 'SUB_PLAN_CHANGED', providerSubId: str(object.id) ?? '', providerPlanId: price };
    }

    case 'charge.refunded':
      return {
        ...base,
        type: 'REFUNDED',
        paymentId: idOf(object.payment_intent) ?? str(object.id) ?? '',
        refundId: `${str(object.id)}:${num(object.amount_refunded) ?? 0}`,
        amount: (num(object.amount_refunded) ?? 0) / 100,
      };

    default:
      return { ...base, type: 'IGNORED', reason: `Unhandled ${rawType}.` };
  }
}

async function hostedCheckout(params: Stripe.Checkout.SessionCreateParams): Promise<string> {
  const stripe = await stripeClient();
  const session = await stripe.checkout.sessions.create({
    success_url: `${appUrl()}/checkout/success?session=${encodeURIComponent(params.metadata?.checkoutSessionId ?? '')}`,
    cancel_url: `${appUrl()}/pricing?cancelled=1`,
    ...params,
  });
  if (!session.url) throw new Error('Stripe did not return a checkout URL.');
  return session.url;
}

export const stripeAdapter: PaymentProviderAdapter = {
  key: 'STRIPE',

  async createCustomer({ email, name }) {
    const stripe = await stripeClient();
    const customer = await stripe.customers.create({ email, name });
    return { customerId: customer.id };
  },

  async syncPlanPrice({ planName, amount, currency, interval }) {
    const stripe = await stripeClient();
    const price = await stripe.prices.create({
      currency: currency.toLowerCase(),
      unit_amount: toMinorUnits(amount),
      ...(interval === 'ONCE' ? {} : { recurring: { interval: interval === 'YEAR' ? 'year' : 'month' } }),
      product_data: { name: planName },
    });
    return { providerPlanId: price.id };
  },

  async createSubscription({ providerPlanId, email, notes }) {
    const url = await hostedCheckout({
      mode: 'subscription',
      line_items: [{ price: providerPlanId, quantity: 1 }],
      customer_email: email,
      metadata: notes,
      subscription_data: { metadata: notes },
    });
    // Stripe only creates the subscription after checkout; our session id is the reference until then.
    return { subscriptionId: `pending_${notes.checkoutSessionId ?? ''}`, checkout: { kind: 'redirect', url } };
  },

  async changePlan({ subscriptionId, providerPlanId, when }) {
    const stripe = await stripeClient();
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    await stripe.subscriptions.update(subscriptionId, {
      items: [{ id: subscription.items.data[0].id, price: providerPlanId }],
      proration_behavior: when === 'now' ? 'create_prorations' : 'none',
    });
  },

  async cancel({ subscriptionId, atCycleEnd }) {
    const stripe = await stripeClient();
    if (atCycleEnd) await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
    else await stripe.subscriptions.cancel(subscriptionId);
  },

  async createOrder({ amount, currency, email, notes, display }) {
    const url = await hostedCheckout({
      mode: 'payment',
      customer_email: email,
      metadata: notes,
      payment_intent_data: { metadata: notes },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            unit_amount: toMinorUnits(amount),
            product_data: { name: display.name, description: display.description || undefined },
          },
        },
      ],
    });
    return { orderId: `pending_${notes.checkoutSessionId ?? ''}`, checkout: { kind: 'redirect', url } };
  },

  async createPaymentLink({ amount, currency, description, email, notes }) {
    const url = await hostedCheckout({
      mode: 'payment',
      customer_email: email,
      metadata: notes,
      payment_intent_data: { metadata: notes },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            unit_amount: toMinorUnits(amount),
            product_data: { name: description },
          },
        },
      ],
    });
    return { linkId: `cs_link_${Date.now()}`, url };
  },

  async refund({ paymentId, amount }) {
    const stripe = await stripeClient();
    const refund = await stripe.refunds.create({
      payment_intent: paymentId,
      ...(typeof amount === 'number' ? { amount: toMinorUnits(amount) } : {}),
    });
    return { refundId: refund.id };
  },

  async verifyCheckout() {
    return true;
  },

  async verifyWebhook(rawBody, headers) {
    const config = await getProviderConfig('stripe');
    if (!config.webhookSecret) throw new Error('Stripe webhook secret is not configured.');
    const signature = headers.get('stripe-signature');
    if (!signature) return false;
    try {
      (await stripeClient()).webhooks.constructEvent(rawBody, signature, config.webhookSecret);
      return true;
    } catch {
      return false;
    }
  },

  parseWebhook(rawBody) {
    return parseStripeEvent(JSON.parse(rawBody) as Loose);
  },
};
