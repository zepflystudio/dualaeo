import { prisma } from '@/lib/db';
import { getSiteSettings } from '@/lib/site-settings';

/**
 * The autopilot clock (spec 20). A daily and a weekly dispatcher fan work out
 * per workspace; each job is a per-workspace singleton for its day, so a rerun
 * never doubles anything.
 */
async function activeAutopilotWorkspaces() {
  const settings = await getSiteSettings().catch(() => null);
  if (settings?.flags.autopilot === false) return [];
  return prisma.workspace.findMany({
    where: { autopilotMode: 'AUTOPILOT', status: { in: ['ACTIVE', 'TRIAL'] } },
    select: { id: true, integrations: { where: { status: 'CONNECTED' }, select: { kind: true } } },
  });
}

export async function dispatchDaily(): Promise<{ workspaces: number }> {
  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  const day = new Date().toISOString().slice(0, 10);
  const workspaces = await activeAutopilotWorkspaces();
  for (const workspace of workspaces) {
    const kinds = new Set(workspace.integrations.map((row) => row.kind));
    if (kinds.has('GBP')) await enqueue(QUEUES.reviewReplies, { workspaceId: workspace.id }, { singletonKey: `reviews:${workspace.id}:${day}` });
    if (kinds.has('GMAIL') || kinds.has('OUTLOOK')) await enqueue(QUEUES.outreachQueue, { workspaceId: workspace.id }, { singletonKey: `outreach-queue:${workspace.id}:${day}` });
  }
  return { workspaces: workspaces.length };
}

export async function dispatchWeekly(): Promise<{ workspaces: number }> {
  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  const week = `${new Date().getUTCFullYear()}-${Math.ceil((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 1)) / (7 * 24 * 60 * 60 * 1000))}`;
  const workspaces = await activeAutopilotWorkspaces();
  for (const [index, workspace] of workspaces.entries()) {
    // Spread the heavy jobs over the morning instead of starting them all at once.
    const startAfter = (index % 60) * 60;
    const key = (name: string) => ({ singletonKey: `${name}:${workspace.id}:${week}`, startAfter });
    await enqueue(QUEUES.siteCrawl, { workspaceId: workspace.id }, key('crawl'));
    await enqueue(QUEUES.contentPlan, { workspaceId: workspace.id }, key('plan'));
    await enqueue(QUEUES.contentRefresh, { workspaceId: workspace.id }, key('refresh'));

    // Prospects every other week: the web does not change faster than that.
    const lastDiscovery = await prisma.autopilotEvent.findFirst({ where: { workspaceId: workspace.id, kind: 'outreach.discovered' }, orderBy: { createdAt: 'desc' } });
    if (!lastDiscovery || Date.now() - lastDiscovery.createdAt.getTime() > 13 * 24 * 60 * 60 * 1000) {
      await enqueue(QUEUES.prospectDiscover, { workspaceId: workspace.id }, key('prospects'));
    }
  }
  return { workspaces: workspaces.length };
}
