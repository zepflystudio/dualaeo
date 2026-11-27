import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendEmail } from '@/lib/email';

/**
 * Monday email: what autopilot did for the workspace last week, in plain
 * words, with a link to the activity feed. Nothing to approve — it is a report.
 */
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export type DigestCounts = { published: number; heldBack: number; posts: number; fixes: number; outreach: number; links: number };

/** Counts for the subject line and the summary row. Pure. */
export function digestCounts(events: { kind: string; detail: unknown }[]): DigestCounts {
  const published = events.filter((event) => event.kind === 'asset.published');
  const type = (event: { detail: unknown }) => ((event.detail ?? {}) as { type?: string }).type ?? '';
  return {
    published: published.length,
    heldBack: events.filter((event) => event.kind === 'asset.gate_failed').length,
    posts: published.filter((event) => type(event) === 'BLOG_POST').length,
    fixes: published.filter((event) => ['PAGE_META', 'ALT_TEXT', 'REDIRECT', 'INTERNAL_LINKS', 'ROBOTS', 'SCHEMA', 'FAQ', 'LLMS_TXT', 'META'].includes(type(event))).length,
    outreach: events.filter((event) => event.kind === 'outreach.queued').length,
    links: events.filter((event) => event.kind === 'outreach.won').length,
  };
}

export async function sendAutopilotDigests(): Promise<{ sent: number }> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const workspaces = await prisma.workspace.findMany({
    where: { autopilotMode: 'AUTOPILOT', status: { in: ['ACTIVE', 'TRIAL'] }, autopilotEvents: { some: { createdAt: { gte: since } } } },
    include: {
      memberships: { where: { role: 'OWNER' }, include: { user: { select: { email: true, unsubscribedAt: true } } } },
      autopilotEvents: { where: { createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, take: 60 },
    },
  });

  let sent = 0;
  for (const workspace of workspaces) {
    const counts = digestCounts(workspace.autopilotEvents);
    const lines = workspace.autopilotEvents.slice(0, 25).map((event) => `<li style="margin:0 0 6px">${escapeHtml(event.title)}</li>`).join('');
    const link = `${appUrl()}/app/${workspace.id}/autopilot`;
    const html = [
      `<p>Here is what autopilot did for <strong>${escapeHtml(workspace.name)}</strong> in the last seven days.</p>`,
      `<p>${counts.published} changes published (${counts.posts} articles, ${counts.fixes} site fixes), ${counts.heldBack} held back by the quality check, ${counts.links} new links.</p>`,
      `<ul style="padding-left:18px">${lines}</ul>`,
      `<p><a href="${link}">See the full activity feed</a></p>`,
    ].join('\n');

    for (const membership of workspace.memberships) {
      if (membership.user.unsubscribedAt) continue;
      await sendEmail({
        to: membership.user.email,
        subject: `Autopilot this week: ${counts.published} changes published for ${workspace.name}`,
        html,
        text: workspace.autopilotEvents.map((event) => `- ${event.title}`).join('\n'),
        template: 'autopilot-digest',
        workspaceId: workspace.id,
      }).catch(() => undefined);
      sent++;
    }
  }
  return { sent };
}
