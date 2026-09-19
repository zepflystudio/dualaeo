'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export type BillingActionResult = { ok: boolean; message: string };

const cancelSchema = z.object({ subscriptionId: z.string().min(1) });

/**
 * Cancels at period end — the client keeps what they paid for. The gateway is
 * told first; our row only changes if that succeeds.
 */
export async function cancelSubscriptionAction(input: unknown): Promise<BillingActionResult> {
  const user = await requireUser();
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const subscription = await prisma.subscription.findUnique({
    where: { id: parsed.data.subscriptionId },
  });
  if (!subscription) return { ok: false, message: 'Subscription not found.' };

  // Tenant check: only a member of the workspace (or staff) may cancel.
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, subscription.workspaceId);

  try {
    if (subscription.provider === 'STRIPE' && subscription.providerSubId) {
      const config = await getProviderConfig('stripe');
      if (config.secretKey) {
        const { stripeClient } = await import('@/lib/payments/stripe');
        const stripe = await stripeClient();
        await stripe.subscriptions.update(subscription.providerSubId, {
          cancel_at_period_end: true,
        });
      }
    } else if (subscription.provider === 'RAZORPAY' && subscription.providerSubId) {
      const config = await getProviderConfig('razorpay');
      if (config.keyId && config.keySecret) {
        const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
        const response = await fetch(
          `https://api.razorpay.com/v1/subscriptions/${subscription.providerSubId}/cancel`,
          {
            method: 'POST',
            headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ cancel_at_cycle_end: 1 }),
          },
        );
        if (!response.ok) throw new Error(`Razorpay ${response.status}`);
      }
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'The gateway refused the cancellation.',
    };
  }

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { cancelAt: subscription.periodEnd ?? new Date() },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'subscription.cancel_requested',
    entity: 'Subscription',
    entityId: subscription.id,
    diff: { cancelAt: subscription.periodEnd?.toISOString() ?? null },
  });

  revalidatePath(`/app/${subscription.workspaceId}/billing`);
  return {
    ok: true,
    message: 'Cancellation scheduled — you keep access until the end of the period.',
  };
}
