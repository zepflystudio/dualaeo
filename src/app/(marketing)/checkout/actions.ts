'use server';

import { z } from 'zod';
import { normalizeDomain } from '@/lib/free-check/limits';
import { guardByIp } from '@/lib/guard';
import { beginCheckout } from '@/lib/payments/checkout';
import type { CheckoutPayload } from '@/lib/payments/provider';
import { requestAttribution } from '@/lib/analytics/attribution';
import { trackEvent } from '@/lib/analytics/events';

export type CheckoutActionResult =
  | { ok: true; sessionId: string; payload: CheckoutPayload; simulated: boolean }
  | { ok: false; message: string };

const checkoutSchema = z.object({
  planKey: z.string().trim().min(1).max(40),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).optional(),
  interval: z.enum(['MONTH', 'YEAR', 'ONCE']).optional(),
  gateway: z.enum(['STRIPE', 'RAZORPAY']).nullish(),
  email: z.email('Enter a valid email address.'),
  businessName: z.string().trim().min(2, 'Enter your business name.').max(120),
  website: z
    .string()
    .trim()
    .min(4, 'Enter your website address.')
    .max(200)
    .refine((value) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalizeDomain(value)), {
      message: 'That does not look like a website address.',
    }),
  industry: z.string().trim().min(2, 'Pick your industry.').max(80),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, 'Pick your country.'),
  city: z.string().trim().min(2, 'Enter your city.').max(80).optional(),
  // Billing details, kept on the checkout session for the invoice.
  fullName: z.string().trim().min(2, 'Enter your name.').max(120),
  phone: z.string().trim().min(6, 'Enter your mobile number.').max(30),
  address: z.string().trim().min(4, 'Enter your billing address.').max(300),
  leadId: z.string().trim().max(60).nullish(),
  utm: z.record(z.string(), z.string().max(200)).optional(),
});

/** Creates the checkout session and the gateway subscription/order. The account is provisioned by the webhook. */
export async function startCheckoutAction(input: unknown): Promise<CheckoutActionResult> {
  const throttle = await guardByIp({ bucket: 'action:checkout', limit: 15, windowSeconds: 3600 });
  if (!throttle.ok) return { ok: false, message: throttle.message };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  }

  try {
    const result = await beginCheckout({
      planKey: parsed.data.planKey,
      currency: parsed.data.currency?.toUpperCase(),
      interval: parsed.data.interval,
      gateway: parsed.data.gateway ?? null,
      email: parsed.data.email,
      businessName: parsed.data.businessName,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      address: parsed.data.address,
      domain: normalizeDomain(parsed.data.website),
      industrySlug: parsed.data.industry,
      country: parsed.data.country.toUpperCase(),
      city: parsed.data.city,
      leadId: parsed.data.leadId ?? null,
      utm: { ...(parsed.data.utm ?? {}), ...(await requestAttribution()) },
    });
    await trackEvent('checkout_start', { plan: parsed.data.planKey, currency: parsed.data.currency?.toUpperCase() ?? 'USD' });
    return { ok: true, sessionId: result.sessionId, payload: result.payload, simulated: result.simulated };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not start checkout.',
    };
  }
}
