import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardByIp } from '@/lib/guard';
import { confirmCheckout } from '@/lib/payments/checkout';
import { prepareCheckoutEntry, sendBackupSignInEmail } from '@/lib/payments/entry';
import { prisma } from '@/lib/db';

const bodySchema = z.object({
  sessionId: z.string().min(1).max(60),
  paymentId: z.string().min(1).max(80),
  signature: z.string().min(1).max(256),
});

/**
 * Razorpay Checkout handler posts here. The signature check moves the session to
 * VERIFIED and signs the buyer in, so they land on onboarding instead of the
 * sign-in page. Entitlements still wait for the webhook.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const throttle = await guardByIp({ bucket: 'api:checkout-verify', limit: 30, windowSeconds: 3600 });
  if (!throttle.ok) return NextResponse.json({ ok: false, error: throttle.message }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });

  const result = await confirmCheckout(parsed.data);
  if (!result.ok) return NextResponse.json(result, { status: 400 });

  const entry = await prepareCheckoutEntry(parsed.data.sessionId).catch(() => null);
  if (entry) {
    const session = await prisma.checkoutSession.findUnique({
      where: { id: parsed.data.sessionId },
      select: { email: true },
    });
    if (session) await sendBackupSignInEmail(session.email);
  }

  return NextResponse.json({ ...result, next: entry?.url ?? null });
}
