import { handleWebhookRequest } from '@/lib/payments/providers';

export const dynamic = 'force-dynamic';

/** Stripe webhooks (optional gateway): signature-verified and idempotent via WebhookEvent. */
export async function POST(request: Request) {
  return handleWebhookRequest('STRIPE', request);
}
