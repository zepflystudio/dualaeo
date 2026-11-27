import { prisma } from '@/lib/db';
import { logAutopilotEvent } from './events';

/**
 * Everything autopilot starts once a site is connected (spec 20, A8): read the
 * brand facts, crawl the site, plan content, look for link prospects, and run
 * the first AI-visibility scan if there is none yet. Each job is a singleton per
 * workspace, so connecting twice does not double the work.
 */
export async function kickoffAutopilot(workspaceId: string): Promise<void> {
  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  const day = new Date().toISOString().slice(0, 10);
  const once = (name: string) => ({ singletonKey: `${name}:${workspaceId}:${day}` });

  await enqueue(QUEUES.brandFacts, { workspaceId }, once('facts'));
  await enqueue(QUEUES.siteCrawl, { workspaceId }, { ...once('crawl'), startAfter: 60 });
  await enqueue(QUEUES.contentPlan, { workspaceId }, { ...once('plan'), startAfter: 120 });
  await enqueue(QUEUES.prospectDiscover, { workspaceId }, { ...once('prospects'), startAfter: 300 });

  const scans = await prisma.scanRun.count({ where: { workspaceId } });
  if (scans === 0) await enqueue(QUEUES.weeklyScan, { workspaceId }, once('scan'));

  await logAutopilotEvent({ workspaceId, kind: 'autopilot.started', title: 'Autopilot started: reading your site, planning content and looking for link opportunities' });
}
