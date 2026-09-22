import type { BillingInterval } from '@/generated/prisma/enums';

/**
 * The only shape business logic sees from a gateway (spec 13.2). Adapters turn
 * their own webhook payloads into these; `lib/payments/events.ts` applies them.
 */
export type NormalizedEvent = { eventId: string; rawType: string } & (
  | {
      type: 'SUB_ACTIVATED' | 'SUB_RENEWED';
      providerSubId: string;
      providerPlanId?: string | null;
      customerId?: string | null;
      paymentId?: string | null;
      amount?: number | null;
      currency?: string | null;
      periodStart?: Date | null;
      periodEnd?: Date | null;
      notes: Record<string, string>;
    }
  | {
      type: 'SUB_PAYMENT_FAILED';
      providerSubId: string | null;
      paymentId: string;
      amount: number;
      currency: string;
    }
  | { type: 'SUB_HALTED'; providerSubId: string }
  | {
      type: 'SUB_CANCELLED';
      providerSubId: string;
      /** When access ends; null = now. */
      endsAt: Date | null;
    }
  | { type: 'SUB_PLAN_CHANGED'; providerSubId: string; providerPlanId: string }
  | {
      type: 'ORDER_PAID';
      paymentId: string;
      orderId?: string | null;
      paymentLinkId?: string | null;
      amount: number;
      currency: string;
      notes: Record<string, string>;
    }
  | { type: 'REFUNDED'; paymentId: string; refundId: string; amount: number | null }
  | { type: 'IGNORED'; reason: string }
);

/** What the browser needs to finish paying. */
export type CheckoutPayload =
  | {
      kind: 'razorpay';
      keyId: string;
      subscriptionId?: string;
      orderId?: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      image?: string | null;
      email: string;
    }
  | { kind: 'redirect'; url: string };

export type ProviderKey = 'RAZORPAY' | 'STRIPE' | 'MOCK';

export interface PaymentProviderAdapter {
  key: ProviderKey;
  createCustomer(input: { email: string; name: string }): Promise<{ customerId: string }>;
  /** Creates the gateway plan for a recurring price. Gateway plans are immutable, so a new price = a new id. */
  syncPlanPrice(input: {
    planName: string;
    amount: number;
    currency: string;
    interval: BillingInterval;
  }): Promise<{ providerPlanId: string }>;
  createSubscription(input: {
    providerPlanId: string;
    interval: BillingInterval;
    email: string;
    notes: Record<string, string>;
    display: { name: string; description: string; image?: string | null };
    amount: number;
    currency: string;
  }): Promise<{ subscriptionId: string; checkout: CheckoutPayload }>;
  changePlan(input: { subscriptionId: string; providerPlanId: string; when: 'now' | 'cycle_end' }): Promise<void>;
  cancel(input: { subscriptionId: string; atCycleEnd: boolean }): Promise<void>;
  createOrder(input: {
    amount: number;
    currency: string;
    receipt: string;
    email: string;
    notes: Record<string, string>;
    display: { name: string; description: string; image?: string | null };
  }): Promise<{ orderId: string; checkout: CheckoutPayload }>;
  createPaymentLink(input: {
    amount: number;
    currency: string;
    description: string;
    email: string;
    notes: Record<string, string>;
    expireBy?: Date;
  }): Promise<{ linkId: string; url: string }>;
  refund(input: { paymentId: string; amount?: number; notes?: Record<string, string> }): Promise<{ refundId: string }>;
  /** Checkout handler signature (client → server), not the webhook. */
  verifyCheckout(input: {
    paymentId: string;
    signature: string;
    orderId?: string;
    subscriptionId?: string;
  }): Promise<boolean>;
  verifyWebhook(rawBody: string, headers: Pick<Headers, 'get'>): Promise<boolean>;
  parseWebhook(rawBody: string, headers: Pick<Headers, 'get'>): NormalizedEvent;
}

/** Smallest currency unit. Every launch currency (USD GBP CAD AUD EUR AED) has two decimals. */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export function fromMinorUnits(amount: number | null | undefined): number {
  return typeof amount === 'number' ? amount / 100 : 0;
}
