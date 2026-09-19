import { createHmac } from 'node:crypto';
import { safeEqual } from '@/lib/crypto';
import { appUrl } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import type { PlanModel } from '@/generated/prisma/models';
import type { PurchaseDetails } from './provision';

const API = 'https://api.razorpay.com/v1';

async function auth(): Promise<string> {
  const config = await getProviderConfig('razorpay');
  if (!config.keyId || !config.keySecret) throw new Error('Razorpay is not configured.');
  return Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Basic ${await auth()}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Razorpay ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as T;
}

/** Razorpay caps note fields at 15 keys / 256 chars each. */
function notesFor(plan: PlanModel, details: PurchaseDetails): Record<string, string> {
  return {
    planKey: plan.key,
    email: details.email,
    businessName: (details.businessName ?? '').slice(0, 250),
    domain: (details.domain ?? '').slice(0, 250),
    city: (details.city ?? '').slice(0, 250),
    state: (details.state ?? '').slice(0, 50),
    category: (details.category ?? '').slice(0, 100),
    leadId: details.leadId ?? '',
    workspaceId: details.workspaceId ?? '',
  };
}

/**
 * Razorpay has no hosted checkout URL for one-off orders, but it does return a
 * hosted `short_url` for payment links and subscriptions — which is what we
 * need to redirect the buyer to.
 */
export async function createRazorpayCheckout(input: {
  plan: PlanModel;
  amount: number;
  currency: string;
  isSubscription: boolean;
  details: PurchaseDetails;
}): Promise<string> {
  const notes = notesFor(input.plan, input.details);
  const currency = input.currency.toUpperCase();

  if (input.isSubscription) {
    if (!input.plan.razorpayPlanId) {
      throw new Error(
        `Plan "${input.plan.key}" has no Razorpay plan id. Add one in /admin/plans first.`,
      );
    }
    const subscription = await call<{ id: string; short_url?: string }>('/subscriptions', {
      plan_id: input.plan.razorpayPlanId,
      total_count: input.plan.interval === 'YEARLY' ? 10 : 120,
      customer_notify: 1,
      notes,
    });
    if (!subscription.short_url) {
      throw new Error('Razorpay did not return a subscription checkout URL.');
    }
    return subscription.short_url;
  }

  const link = await call<{ id: string; short_url: string }>('/payment_links', {
    amount: Math.round(input.amount * 100),
    currency,
    description: input.plan.name,
    customer: { email: input.details.email },
    notify: { email: true, sms: false },
    reminder_enable: true,
    callback_url: `${appUrl()}/checkout/success`,
    callback_method: 'get',
    notes,
  });

  return link.short_url;
}

/** HMAC-SHA256 of the raw body, compared in constant time. */
export async function verifyRazorpaySignature(
  rawBody: string,
  signature: string | null,
): Promise<boolean> {
  const config = await getProviderConfig('razorpay');
  if (!config.webhookSecret) throw new Error('Razorpay webhook secret is not configured.');
  if (!signature) return false;

  const expected = createHmac('sha256', config.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

export type RazorpayWebhook = {
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayPayment };
    subscription?: { entity?: RazorpaySubscription };
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
  };
};

export type RazorpayPayment = {
  id?: string;
  amount?: number;
  currency?: string;
  email?: string;
  notes?: Record<string, string>;
  order_id?: string;
};

export type RazorpaySubscription = {
  id?: string;
  status?: string;
  notes?: Record<string, string>;
  customer_id?: string;
  current_start?: number;
  current_end?: number;
};
