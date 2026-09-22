import { prisma } from '@/lib/db';
import { parseRazorpayWebhook, type RazorpayWebhook } from './razorpay';
import { parseStripeEvent } from './stripe';
import { FAILED_PREFIX, markWebhookProcessed, type WebhookOutcome } from './webhooks';

/**
 * Re-runs a stored webhook payload. Used by the admin "replay" button after a
 * transient failure; `applyEvent` is idempotent, so replaying twice is safe.
 */
export async function replayWebhookEvent(id: string): Promise<WebhookOutcome> {
  const stored = await prisma.webhookEvent.findUnique({ where: { id } });
  if (!stored) return { handled: false, note: 'Event not found.' };

  const payload = stored.payload as Record<string, unknown>;
  const provider = stored.provider === 'stripe' ? 'STRIPE' : 'RAZORPAY';
  const event =
    provider === 'STRIPE'
      ? parseStripeEvent(payload)
      : parseRazorpayWebhook(payload as RazorpayWebhook, stored.eventId);

  try {
    const { applyEvent } = await import('./events');
    const outcome = await applyEvent(provider, event);
    await markWebhookProcessed(stored.id, outcome.handled ? undefined : outcome.note);
    return outcome;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markWebhookProcessed(stored.id, `${FAILED_PREFIX}${message}`);
    return { handled: false, note: message };
  }
}
