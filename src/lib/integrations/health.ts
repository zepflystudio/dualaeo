import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/env';

/**
 * Daily sweep: any integration in ERROR, or connected but silent for more than
 * three days, becomes an ISSUE task (once) and an email to the workspace.
 */
export async function runIntegrationHealthCheck(): Promise<{ checked: number; issues: number }> {
  const staleBefore = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

  const integrations = await prisma.integration.findMany({
    where: {
      OR: [
        { status: 'ERROR' },
        { status: 'CONNECTED', lastCheckedAt: null },
        { status: 'CONNECTED', lastCheckedAt: { lt: staleBefore } },
      ],
    },
    include: {
      workspace: {
        include: { memberships: { include: { user: { select: { email: true } } } } },
      },
    },
  });

  let issues = 0;

  for (const integration of integrations) {
    const title = `${integration.kind} needs reconnecting`;

    const existing = await prisma.task.findFirst({
      where: {
        workspaceId: integration.workspaceId,
        type: 'CONNECT',
        title,
        status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] },
      },
    });
    if (existing) continue;

    await prisma.task.create({
      data: {
        workspaceId: integration.workspaceId,
        type: 'CONNECT',
        title,
        priority: 'HIGH',
        checklist: [
          { label: 'Ask the client to re-authorise', done: false },
          { label: 'Confirm a test publish succeeds', done: false },
        ],
        assigneeId: integration.workspace.assignedTeamUserId,
      },
    });
    issues += 1;

    for (const membership of integration.workspace.memberships) {
      await sendEmail({
        to: membership.user.email,
        subject: `Action needed: reconnect ${integration.kind}`,
        template: 'integration-disconnected',
        workspaceId: integration.workspaceId,
        html: `<p>We cannot reach your ${integration.kind} connection, so approved work cannot be published.</p><p><a href="${appUrl()}/app/${integration.workspaceId}/integrations">Reconnect it here</a>.</p>`,
      });
    }
  }

  await prisma.integration.updateMany({
    where: { id: { in: integrations.map((integration) => integration.id) } },
    data: { lastCheckedAt: new Date() },
  });

  return { checked: integrations.length, issues };
}
