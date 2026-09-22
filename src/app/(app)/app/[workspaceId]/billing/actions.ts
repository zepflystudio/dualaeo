'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { cancelAtPeriodEnd, changePlan, liveSubscription } from '@/lib/payments/manage';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export type BillingActionResult = { ok: boolean; message: string };

const cancelSchema = z.object({ subscriptionId: z.string().min(1) });

/** Owners (and staff) manage billing; members only see it. */
async function requireBillingAccess(workspaceId: string) {
  const user = await requireUser();
  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  if (!ctx.isStaff && ctx.access !== 'OWNER') throw new Error('Only the workspace owner can change billing.');
  return user;
}

/** Cancels at period end: the client keeps what they paid for. The gateway is told first. */
export async function cancelSubscriptionAction(input: unknown): Promise<BillingActionResult> {
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const { prisma } = await import('@/lib/db');
  const subscription = await prisma.subscription.findUnique({ where: { id: parsed.data.subscriptionId } });
  if (!subscription) return { ok: false, message: 'Subscription not found.' };

  try {
    const user = await requireBillingAccess(subscription.workspaceId);
    const { endsAt } = await cancelAtPeriodEnd({ workspaceId: subscription.workspaceId, actorId: user.id });
    revalidatePath(`/app/${subscription.workspaceId}/billing`);
    return {
      ok: true,
      message: endsAt
        ? `Cancelled. You keep access until ${endsAt.toISOString().slice(0, 10)}.`
        : 'Cancelled at the end of the period.',
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'The gateway refused the cancellation.' };
  }
}

const changeSchema = z.object({
  workspaceId: z.string().min(1),
  planKey: z.string().trim().min(1).max(40),
  interval: z.enum(['MONTH', 'YEAR']).optional(),
});

/** Form action (works without JavaScript): switch plan, then back to billing with the outcome. */
export async function changePlanAction(formData: FormData): Promise<void> {
  const parsed = changeSchema.safeParse({
    workspaceId: formData.get('workspaceId'),
    planKey: formData.get('planKey'),
    interval: formData.get('interval') || undefined,
  });
  if (!parsed.success) redirect('/app');

  const { workspaceId, planKey, interval } = parsed.data;
  let message = '';
  let firstPurchase = false;
  try {
    const user = await requireBillingAccess(workspaceId);
    // No subscription yet: this is a first purchase, not a change.
    firstPurchase = !(await liveSubscription(workspaceId));
    if (!firstPurchase) ({ message } = await changePlan({ workspaceId, planKey, interval, actorId: user.id }));
  } catch (error) {
    message = error instanceof Error ? error.message : 'Could not change the plan.';
  }
  if (firstPurchase) redirect(`/checkout/${planKey}${interval ? `?interval=${interval}` : ''}`);
  revalidatePath(`/app/${workspaceId}/billing`);
  redirect(`/app/${workspaceId}/billing?notice=${encodeURIComponent(message)}`);
}
