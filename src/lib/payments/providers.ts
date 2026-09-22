import { NextResponse } from 'next/server';
import { mockAdapter } from './mock';
import type { PaymentProviderAdapter, ProviderKey } from './provider';
import { razorpayAdapter } from './razorpay';
import { stripeAdapter } from './stripe';
import { claimWebhookEvent, FAILED_PREFIX, markWebhookProcessed } from './webhooks';

export function adapterFor(key: ProviderKey): PaymentProviderAdapter {
  if (key === 'RAZORPAY') return razorpayAdapter;
  if (key === 'STRIPE') return stripeAdapter;
  return mockAdapter;
}

/**
 * Shared webhook entry point: verify the signature (401 when wrong), record the
 * event once in `WebhookEvent` (duplicates are acknowledged and ignored), then
 * hand the NormalizedEvent to `applyEvent`. Unknown events are stored and ignored.
 */
export async function handleWebhookRequest(key: ProviderKey, request: Request): Promise<NextResponse> {
  const adapter = adapterFor(key);
  const rawBody = await request.text();

  let valid = false;
  try {
    valid = await adapter.verifyWebhook(rawBody, request.headers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Verification failed.';
    return NextResponse.json({ error: message }, { status: 503 });
  }
  if (!valid) return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });

  const event = adapter.parseWebhook(rawBody, request.headers);
  const claim = await claimWebhookEvent({
    provider: key.toLowerCase(),
    eventId: event.eventId,
    type: event.rawType,
    payload: JSON.parse(rawBody) as unknown,
  });
  if (!claim.fresh) return NextResponse.json({ received: true, duplicate: true });

  try {
    const { applyEvent } = await import('./events');
    const outcome = await applyEvent(key, event);
    await markWebhookProcessed(claim.id, outcome.handled ? undefined : outcome.note);
    return NextResponse.json({ received: true, ...outcome });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markWebhookProcessed(claim.id, `${FAILED_PREFIX}${message}`);
    // 500 asks the gateway to retry; the event id keeps the retry idempotent.
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
