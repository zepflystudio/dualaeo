'use server';

import { z } from 'zod';
import { CATEGORIES, US_STATES } from '@/content/marketing';
import { normalizeDomain } from '@/lib/free-check/limits';
import { guardByIp } from '@/lib/guard';
import { startCheckout } from '@/lib/payments/checkout';

export type CheckoutActionResult =
  | { ok: true; redirectUrl: string; simulated: boolean }
  | { ok: false; message: string };

const checkoutSchema = z.object({
  planKey: z.string().trim().min(1).max(40),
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
  city: z.string().trim().min(2, 'Enter your city.').max(80),
  state: z.enum(US_STATES as [string, ...string[]], { message: 'Pick your state.' }),
  category: z.enum(CATEGORIES as [string, ...string[]], { message: 'Pick your trade.' }),
  leadId: z.string().trim().max(60).nullish(),
});

export async function startCheckoutAction(input: unknown): Promise<CheckoutActionResult> {
  const throttle = await guardByIp({ bucket: 'action:checkout', limit: 15, windowSeconds: 3600 });
  if (!throttle.ok) return { ok: false, message: throttle.message };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  }

  try {
    const result = await startCheckout({
      planKey: parsed.data.planKey,
      gateway: parsed.data.gateway ?? null,
      email: parsed.data.email,
      businessName: parsed.data.businessName,
      domain: normalizeDomain(parsed.data.website),
      city: parsed.data.city,
      state: parsed.data.state,
      category: parsed.data.category,
      leadId: parsed.data.leadId ?? null,
    });
    return { ok: true, redirectUrl: result.redirectUrl, simulated: result.simulated };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not start checkout.',
    };
  }
}
