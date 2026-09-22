import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardByIp } from '@/lib/guard';
import { confirmCheckout } from '@/lib/payments/checkout';

const bodySchema = z.object({
  sessionId: z.string().min(1).max(60),
  paymentId: z.string().min(1).max(80),
  signature: z.string().min(1).max(256),
});

/**
 * Razorpay Checkout handler posts here. Verifying the signature only moves the
 * session to VERIFIED ("Activating…"); the webhook provisions the account.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const throttle = await guardByIp({ bucket: 'api:checkout-verify', limit: 30, windowSeconds: 3600 });
  if (!throttle.ok) return NextResponse.json({ ok: false, error: throttle.message }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });

  const result = await confirmCheckout(parsed.data);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
