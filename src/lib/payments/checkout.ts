import { randomToken } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { appUrl, isAiMock } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import {
  currencyForGateway,
  resolveGateway,
  toPaymentProvider,
  type GatewayKey,
} from './gateways';
import { provisionPurchase, type PurchaseDetails } from './provision';

export type StartCheckoutInput = PurchaseDetails & {
  gateway?: GatewayKey | null;
};

export type StartCheckoutResult = {
  /** Where to send the buyer next. */
  redirectUrl: string;
  gateway: GatewayKey | 'MOCK';
  simulated: boolean;
};

/**
 * Creates a checkout session on the chosen gateway. Outside production, when
 * no gateway is connected, the purchase is simulated end to end so the rest of
 * the flow (provisioning, jobs, emails) stays exercisable.
 */
export async function startCheckout(input: StartCheckoutInput): Promise<StartCheckoutResult> {
  const plan = await prisma.plan.findUnique({ where: { key: input.planKey } });
  if (!plan || !plan.active) throw new Error('That plan is not available.');

  const preferredCurrency = input.gateway ? currencyForGateway(input.gateway) : 'usd';
  const { gateway } = await resolveGateway({
    currency: preferredCurrency,
    requested: input.gateway ?? null,
  });

  const currency = currencyForGateway(gateway);
  const amount = currency === 'inr' ? Number(plan.priceInr) : Number(plan.priceUsd);
  const isSubscription = plan.interval !== 'ONE_TIME';

  if (gateway === 'MOCK') {
    return simulatePurchase({ ...input, amount, currency, planKey: plan.key });
  }

  if (gateway === 'STRIPE') {
    const { createStripeCheckout } = await import('./stripe');
    const url = await createStripeCheckout({
      plan,
      amount,
      currency,
      isSubscription,
      details: input,
    });
    return { redirectUrl: url, gateway, simulated: false };
  }

  const { createRazorpayCheckout } = await import('./razorpay');
  const url = await createRazorpayCheckout({
    plan,
    amount,
    currency,
    isSubscription,
    details: input,
  });
  return { redirectUrl: url, gateway, simulated: false };
}

/**
 * Mock-mode only: runs the exact provisioning path a real webhook would, so
 * the purchase flow is testable without gateway credentials.
 */
async function simulatePurchase(
  input: PurchaseDetails & { amount: number; currency: string },
): Promise<StartCheckoutResult> {
  if (!isAiMock()) {
    throw new Error('No payment gateway is configured.');
  }

  const providerPaymentId = `sim_${randomToken(12)}`;
  const result = await provisionPurchase({
    ...input,
    provider: toPaymentProvider('MOCK'),
    providerPaymentId,
    amount: input.amount,
    currency: input.currency,
    simulated: true,
  });

  return {
    redirectUrl: `${appUrl()}/checkout/success?ref=${providerPaymentId}&workspace=${result.workspaceId}&simulated=1`,
    gateway: 'MOCK',
    simulated: true,
  };
}

/** Link to the gateway's own billing portal, when it has one. */
export async function billingPortalUrl(workspaceId: string): Promise<string | null> {
  const subscription = await prisma.subscription.findFirst({
    where: { workspaceId, status: { in: ['ACTIVE', 'PAST_DUE', 'TRIALING'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (!subscription?.providerCustomerId) return null;

  if (subscription.provider === 'STRIPE') {
    const config = await getProviderConfig('stripe');
    if (!config.secretKey) return null;
    const { createStripePortalSession } = await import('./stripe');
    return createStripePortalSession(subscription.providerCustomerId);
  }

  // Razorpay has no hosted customer portal — the dashboard handles it.
  return null;
}
