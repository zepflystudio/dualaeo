import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/env';

const COPY: Record<number, { subject: string; body: string }> = {
  0: {
    subject: 'Your payment did not go through',
    body: 'Your card was declined. Nothing has changed on your account yet — updating the card takes a minute.',
  },
  3: {
    subject: 'Reminder: your payment is still failing',
    body: 'We have retried your card without success. Your account stays active for a few more days.',
  },
  7: {
    subject: 'Your workspace has been paused',
    body: 'After a week we have paused scans and publishing. Update your card and everything resumes where it left off.',
  },
};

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

  const template = `payment-failed-${input.step}`;
  const already = await prisma.emailLog.count({
    where: {
      template,
      workspaceId: subscription.workspaceId,
      createdAt: { gte: subscription.updatedAt },
    },
  });
  if (already > 0) return { sent: 0, paused: false };

  const copy = COPY[input.step];
  let sent = 0;
  for (const membership of subscription.workspace.memberships) {
    const result = await sendEmail({
      to: membership.user.email,
      subject: copy.subject,
      template,
      workspaceId: subscription.workspaceId,
      html: `<p>${copy.body}</p><p><a href="${appUrl()}/app/${subscription.workspaceId}/billing">Update your card</a></p>`,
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
