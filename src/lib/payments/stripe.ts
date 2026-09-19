import Stripe from 'stripe';
import { appUrl } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import type { PlanModel } from '@/generated/prisma/models';
import type { PurchaseDetails } from './provision';

export async function stripeClient(): Promise<Stripe> {
  const config = await getProviderConfig('stripe');
  if (!config.secretKey) throw new Error('Stripe is not configured.');
  return new Stripe(config.secretKey, { apiVersion: '2026-08-26.dahlia' });
}

/** Metadata is how the webhook knows which plan and buyer a session belongs to. */
function metadataFor(plan: PlanModel, details: PurchaseDetails): Record<string, string> {
  return {
    planKey: plan.key,
    email: details.email,
    businessName: details.businessName ?? '',
    domain: details.domain ?? '',
    city: details.city ?? '',
    state: details.state ?? '',
    category: details.category ?? '',
    leadId: details.leadId ?? '',
    workspaceId: details.workspaceId ?? '',
  };
}

export async function createStripeCheckout(input: {
  plan: PlanModel;
  amount: number;
  currency: string;
  isSubscription: boolean;
  details: PurchaseDetails;
}): Promise<string> {
  const stripe = await stripeClient();
  const metadata = metadataFor(input.plan, input.details);

  // A configured Price id wins; otherwise we price inline from the Plan row.
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = input.plan.stripePriceId
    ? { price: input.plan.stripePriceId, quantity: 1 }
    : {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: Math.round(input.amount * 100),
          product_data: {
            name: input.plan.name,
            description: input.plan.description || undefined,
          },
          ...(input.isSubscription
            ? {
                recurring: {
                  interval: input.plan.interval === 'YEARLY' ? ('year' as const) : ('month' as const),
                },
              }
            : {}),
        },
      };

  const session = await stripe.checkout.sessions.create({
    mode: input.isSubscription ? 'subscription' : 'payment',
    line_items: [lineItem],
    customer_email: input.details.email,
    client_reference_id: input.details.leadId ?? undefined,
    metadata,
    ...(input.isSubscription ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
    success_url: `${appUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/pricing?cancelled=1`,
    allow_promotion_codes: true,
  });

  if (!session.url) throw new Error('Stripe did not return a checkout URL.');
  return session.url;
}

export async function createStripePortalSession(customerId: string): Promise<string> {
  const stripe = await stripeClient();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appUrl()}/app`,
  });
  return session.url;
}

export async function verifyStripeSignature(
  rawBody: string,
  signature: string | null,
): Promise<Stripe.Event> {
  const config = await getProviderConfig('stripe');
  if (!config.webhookSecret) throw new Error('Stripe webhook secret is not configured.');
  if (!signature) throw new Error('Missing stripe-signature header.');

  const stripe = await stripeClient();
  return stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret);
}
