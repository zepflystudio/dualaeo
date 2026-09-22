import { handleWebhookRequest } from '@/lib/payments/providers';

export const dynamic = 'force-dynamic';

/** Razorpay webhooks: HMAC of the raw body, idempotent on X-Razorpay-Event-Id (spec 13.3). */
export async function POST(request: Request) {
  return handleWebhookRequest('RAZORPAY', request);
}
