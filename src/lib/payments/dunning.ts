import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import type { EmailTemplateName } from '@/lib/email';


/**
 * Day 0 / 3 / 7 emails after a failed payment; on day 7 the workspace is paused.
 * Idempotent — re-running a step re-sends nothing that already went out.
 */
export async function runDunningStep(input: {
  subscriptionId: string;
  step: 0 | 3 | 7;
}): Promise<{ sent: number; paused: boolean }> {
  const subscription = await prisma.subscription.findUnique({
    where: { id: input.subscriptionId },
    include: {
      workspace: { include: { memberships: { include: { user: { select: { email: true } } } } } },
    },
  });
  if (!subscription) return { sent: 0, paused: false };
  if (subscription.status === 'ACTIVE') return { sent: 0, paused: false };

  const template: EmailTemplateName = `payment-failed-${input.step}`;
  const already = await prisma.emailLog.count({
    where: {
      template,
      workspaceId: subscription.workspaceId,
      createdAt: { gte: subscription.updatedAt },
    },
  });
  if (already > 0) return { sent: 0, paused: false };

  let sent = 0;
  for (const membership of subscription.workspace.memberships) {
    const result = await sendTemplate({
      to: membership.user.email,
      template,
      workspaceId: subscription.workspaceId,
      payload: { billingUrl: `${appUrl()}/app/${subscription.workspaceId}/billing` },
    });
    if (result.ok) sent += 1;
  }

  let paused = false;
  if (input.step === 7) {
    await prisma.workspace.update({
      where: { id: subscription.workspaceId },
      data: { status: 'PAUSED' },
    });
    paused = true;
  }

  return { sent, paused };
}
