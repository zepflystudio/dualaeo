import { isAiMock } from '@/lib/env';
import { getProviderConfig, getSetting, SETTING_KEYS } from '@/lib/settings';
import type { PaymentProvider } from '@/generated/prisma/enums';

export type GatewayKey = 'STRIPE' | 'RAZORPAY';

export type GatewayStatus = {
  key: GatewayKey;
  label: string;
  available: boolean;
  currencies: string[];
};

export const GATEWAY_LABEL: Record<GatewayKey, string> = {
  STRIPE: 'Card (Stripe)',
  RAZORPAY: 'Card / UPI / NetBanking (Razorpay)',
};

const DEFAULT_ROUTING: Record<string, GatewayKey> = { usd: 'STRIPE', inr: 'RAZORPAY' };

export async function gatewayStatuses(): Promise<GatewayStatus[]> {
  const [stripe, razorpay] = await Promise.all([
    getProviderConfig('stripe').catch(() => ({}) as Record<string, string>),
    getProviderConfig('razorpay').catch(() => ({}) as Record<string, string>),
  ]);

  return [
    {
      key: 'STRIPE',
      label: GATEWAY_LABEL.STRIPE,
      available: Boolean(stripe.secretKey),
      currencies: ['usd'],
    },
    {
      key: 'RAZORPAY',
      label: GATEWAY_LABEL.RAZORPAY,
      available: Boolean(razorpay.keyId && razorpay.keySecret),
      currencies: ['inr', 'usd'],
    },
  ];
}

/**
 * Routing is an admin setting per currency, defaulting to USD → Stripe and
 * INR → Razorpay. The checkout page still lets the buyer switch when both
 * gateways are connected.
 */
export async function defaultGatewayFor(currency: string): Promise<GatewayKey> {
  const routing = await getSetting<Record<string, string>>(
    SETTING_KEYS.defaultGatewayByCurrency,
    DEFAULT_ROUTING,
  );
  const configured = routing[currency.toLowerCase()];
  if (configured === 'STRIPE' || configured === 'RAZORPAY') return configured;
  return DEFAULT_ROUTING[currency.toLowerCase()] ?? 'STRIPE';
}

export async function resolveGateway(input: {
  currency: string;
  requested?: GatewayKey | null;
}): Promise<{ gateway: GatewayKey | 'MOCK'; available: GatewayStatus[] }> {
  const statuses = await gatewayStatuses();
  const usable = statuses.filter((status) => status.available);

  if (usable.length === 0) {
    // Nothing is connected. With AI_MOCK=1 we fall back to a simulated gateway
    // so the whole purchase flow stays testable. With AI_MOCK=0 — which the
    // launch checklist requires in production — we fail loudly instead of
    // taking a payment that never happened.
    if (!isAiMock()) {
      throw new Error('No payment gateway is configured. Add keys in /admin/integrations.');
    }
    return { gateway: 'MOCK', available: statuses };
  }

  if (input.requested && usable.some((status) => status.key === input.requested)) {
    return { gateway: input.requested, available: statuses };
  }

  const preferred = await defaultGatewayFor(input.currency);
  const chosen = usable.find((status) => status.key === preferred) ?? usable[0];
  return { gateway: chosen.key, available: statuses };
}

export function toPaymentProvider(gateway: GatewayKey | 'MOCK'): PaymentProvider {
  // Simulated purchases are recorded against Stripe so the admin revenue
  // numbers have a single shape; `Payment.meta.simulated` marks them.
  return gateway === 'RAZORPAY' ? 'RAZORPAY' : 'STRIPE';
}

export function currencyForGateway(gateway: GatewayKey | 'MOCK'): 'usd' | 'inr' {
  return gateway === 'RAZORPAY' ? 'inr' : 'usd';
}
