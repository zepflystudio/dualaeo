import { prisma } from '@/lib/db';
import { appUrl, isAiMock } from '@/lib/env';
import { intervalFor, resolvePlanPrice } from '@/lib/plans';
import { getProviderConfig } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import type { PlanModel, PlanPriceModel } from '@/generated/prisma/models';
import { resolveGateway, type GatewayKey } from './gateways';
import { mockPaymentId } from './mock';
import type { CheckoutPayload, ProviderKey } from './provider';
import { adapterFor } from './providers';
import type { PurchaseDetails } from './provision';

export type StartCheckoutInput = PurchaseDetails & {
  gateway?: GatewayKey | null;
  /** The currency the buyer saw on the pricing page. */
  currency?: string;
};

export type BeginCheckoutResult = {
  sessionId: string;
  gateway: ProviderKey;
  payload: CheckoutPayload;
  simulated: boolean;
};

/**
 * The gateway plan id for a recurring price, creating it on first use.
 * Gateway plans are immutable: a new amount always means a new id.
 */
export async function ensureProviderPlan(
  price: PlanPriceModel,
  plan: Pick<PlanModel, 'name'>,
  gateway: ProviderKey,
): Promise<string> {
  if (gateway === 'RAZORPAY' && price.razorpayPlanId) return price.razorpayPlanId;
  if (gateway === 'STRIPE' && price.stripePriceId) return price.stripePriceId;
  const { providerPlanId } = await adapterFor(gateway).syncPlanPrice({
    planName: `${plan.name} (${price.currency} ${price.interval === 'YEAR' ? 'yearly' : 'monthly'})`,
    amount: Number(price.amount),
    currency: price.currency,
    interval: price.interval,
  });
  if (gateway === 'MOCK') return providerPlanId;
  await prisma.planPrice.update({
    where: { id: price.id },
    data: gateway === 'RAZORPAY' ? { razorpayPlanId: providerPlanId } : { stripePriceId: providerPlanId },
  });
  return providerPlanId;
}

/**
 * Starts a purchase: a CheckoutSession (drives provisioning and the
 * abandoned-checkout emails), then a gateway subscription or order. The
 * webhook is the source of truth; with the mock gateway the purchase is
 * completed straight away through the same event path.
 */
export async function beginCheckout(input: StartCheckoutInput): Promise<BeginCheckoutResult> {
  const plan = await prisma.plan.findUnique({ where: { key: input.planKey } });
  if (!plan || !plan.active || plan.kind === 'FREE') throw new Error('That plan is not available.');

  const interval = intervalFor(plan, input.interval);
  const price = await resolvePlanPrice(plan.id, input.currency ?? 'USD', interval);
  if (!price) throw new Error('That plan has no price yet. Please contact us.');

  const { gateway } = await resolveGateway({ currency: price.currency, requested: input.gateway ?? null });
  if (gateway === 'MOCK' && !isAiMock()) throw new Error('No payment gateway is configured.');
  const adapter = adapterFor(gateway);
  const amount = Number(price.amount);
  const email = input.email.toLowerCase().trim();

  const session = await prisma.checkoutSession.create({
    data: {
      email,
      planId: plan.id,
      planPriceId: price.id,
      currency: price.currency,
      interval,
      amount: price.amount,
      billingMode: plan.kind === 'RECURRING' ? price.billingMode : 'SUBSCRIPTION',
      provider: gateway,
      details: {
        businessName: input.businessName ?? null,
        domain: input.domain ?? null,
        industrySlug: input.industrySlug ?? null,
        country: input.country ?? null,
        city: input.city ?? null,
        leadId: input.leadId ?? null,
        workspaceId: input.workspaceId ?? null,
        fullName: input.fullName ?? null,
        phone: input.phone ?? null,
        address: input.address ?? null,
      },
      utm: (input.utm ?? {}) as object,
    },
  });

  const notes: Record<string, string> = {
    checkoutSessionId: session.id,
    planKey: plan.key,
    email,
    interval,
    ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
    ...(input.leadId ? { leadId: input.leadId } : {}),
    ...Object.fromEntries(Object.entries(input.utm ?? {}).slice(0, 5)),
  };
  const settings = await getSiteSettings().catch(() => null);
  const display = {
    name: settings?.brandName ?? 'BrandStudio360',
    description: `${plan.name}${plan.kind === 'RECURRING' ? (interval === 'YEAR' ? ' · yearly' : ' · monthly') : ''}`,
    image: settings?.logoUrl ?? null,
  };

  const subscriptionMode = plan.kind === 'RECURRING' && price.billingMode === 'SUBSCRIPTION';
  let providerRef: string;
  let payload: CheckoutPayload;

  if (subscriptionMode) {
    const providerPlanId = await ensureProviderPlan(price, plan, gateway);
    const created = await adapter.createSubscription({
      providerPlanId,
      interval,
      email,
      notes,
      display,
      amount,
      currency: price.currency,
    });
    providerRef = created.subscriptionId;
    payload = created.checkout;
  } else {
    // One-time plans, and the first period of PAYMENT_LINK billing, are plain orders.
    const created = await adapter.createOrder({
      amount,
      currency: price.currency,
      receipt: session.id,
      email,
      notes: { ...notes, kind: plan.kind === 'ONE_TIME' ? 'one_time' : 'link_first' },
      display,
    });
    providerRef = created.orderId;
    payload = created.checkout;
  }

  await prisma.checkoutSession.update({ where: { id: session.id }, data: { providerRef } });

  if (gateway === 'MOCK') {
    await completeMockCheckout(session.id);
    // Same landing as a real payment: signed in, on onboarding.
    const { prepareCheckoutEntry, sendBackupSignInEmail } = await import('./entry');
    const entry = await prepareCheckoutEntry(session.id).catch(() => null);
    if (entry) await sendBackupSignInEmail(session.email);
    payload = {
      kind: 'redirect',
      url: `${appUrl()}${entry?.url ?? `/checkout/success?session=${session.id}&simulated=1`}`,
    };
  }

  return { sessionId: session.id, gateway, payload, simulated: gateway === 'MOCK' };
}

/** What a webhook would deliver, applied directly — mock gateway only. */
export async function completeMockCheckout(sessionId: string): Promise<void> {
  if (!isAiMock()) throw new Error('Mock checkout is disabled when AI_MOCK=0.');
  const session = await prisma.checkoutSession.findUniqueOrThrow({ where: { id: sessionId } });
  const { applyEvent } = await import('./events');
  const now = new Date();
  const base = { eventId: `mock_${session.id}`, rawType: 'mock.checkout' };
  const notes = { checkoutSessionId: session.id };
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: session.planId } });

  if (plan.kind === 'RECURRING' && session.billingMode === 'SUBSCRIPTION') {
    await applyEvent('MOCK', {
      ...base,
      type: 'SUB_ACTIVATED',
      providerSubId: session.providerRef ?? `mock_sub_${session.id}`,
      paymentId: mockPaymentId(),
      amount: Number(session.amount),
      currency: session.currency,
      periodStart: now,
      periodEnd: null,
      notes,
    });
    return;
  }
  await applyEvent('MOCK', {
    ...base,
    type: 'ORDER_PAID',
    paymentId: mockPaymentId(),
    orderId: session.providerRef,
    amount: Number(session.amount),
    currency: session.currency,
    notes: { ...notes, kind: plan.kind === 'ONE_TIME' ? 'one_time' : 'link_first' },
  });
}

/**
 * Checkout handler (browser → server): checks the gateway's signature and
 * marks the session VERIFIED so the success page can say "Activating…". The
 * account itself is only provisioned by the webhook.
 */
export async function confirmCheckout(input: {
  sessionId: string;
  paymentId: string;
  signature: string;
}): Promise<{ ok: boolean }> {
  const session = await prisma.checkoutSession.findUnique({ where: { id: input.sessionId } });
  if (!session?.providerRef) return { ok: false };
  const adapter = adapterFor(session.provider as ProviderKey);
  const plan = await prisma.plan.findUnique({ where: { id: session.planId }, select: { kind: true } });
  const isSubscription = plan?.kind === 'RECURRING' && session.billingMode === 'SUBSCRIPTION';

  const ok = await adapter.verifyCheckout({
    paymentId: input.paymentId,
    signature: input.signature,
    ...(isSubscription ? { subscriptionId: session.providerRef } : { orderId: session.providerRef }),
  });
  if (ok && session.status === 'STARTED') {
    await prisma.checkoutSession.update({ where: { id: session.id }, data: { status: 'VERIFIED' } });
  }
  return { ok };
}

/** Backwards-compatible wrapper: where to send the buyer (null when the page opens Razorpay Checkout). */
export async function startCheckout(input: StartCheckoutInput): Promise<{
  redirectUrl: string | null;
  gateway: ProviderKey;
  simulated: boolean;
  sessionId: string;
  payload: CheckoutPayload;
}> {
  const result = await beginCheckout(input);
  return {
    redirectUrl: result.payload.kind === 'redirect' ? result.payload.url : null,
    gateway: result.gateway,
    simulated: result.simulated,
    sessionId: result.sessionId,
    payload: result.payload,
  };
}

/** Link to the gateway's own billing portal, when it has one (Stripe only). */
export async function billingPortalUrl(workspaceId: string): Promise<string | null> {
  const subscription = await prisma.subscription.findFirst({
    where: { workspaceId, status: { in: ['ACTIVE', 'PAST_DUE', 'TRIALING'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (!subscription?.providerCustomerId || subscription.provider !== 'STRIPE') return null;
  const config = await getProviderConfig('stripe');
  if (!config.secretKey) return null;
  const { createStripePortalSession } = await import('./stripe');
  return createStripePortalSession(subscription.providerCustomerId);
}
