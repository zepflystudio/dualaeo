'use server';

import { z } from 'zod';
import { prisma } from '@/lib/db';

const contactSchema = z.object({
  email: z.email(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/),
});

/**
 * Better Auth owns the account and the password; it has no room for a phone or
 * a country, so the client saves those here straight after signing up.
 */
export async function saveSignupDetailsAction(input: unknown): Promise<{ ok: boolean }> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  await prisma.user.update({
    where: { email: parsed.data.email.toLowerCase().trim() },
    data: {
      name: parsed.data.fullName,
      phone: parsed.data.phone,
      country: parsed.data.country.toUpperCase(),
    },
  });
  return { ok: true };
}
