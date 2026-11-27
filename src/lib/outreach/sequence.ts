import { z } from 'zod';
import { generateText, parseJsonObject } from '@/lib/ai/text';
import { prisma } from '@/lib/db';
import { safeFetchText } from '@/lib/fetch/safeFetch';
import { parseHtml } from '@/lib/html';
import { logAutopilotEvent } from '@/lib/autopilot/events';
import { ensureBrandFacts, factsBlock } from '@/lib/autopilot/facts';
import { OUTREACH_HARD_CAP, readAutopilotSettings } from '@/lib/autopilot/settings';
import { connectedMailbox, sendFromMailbox, threadHasReply } from './mailbox';
import { linksTo } from './prospects';

/**
 * One-to-one outreach sequences (spec 20, A7): an opening email and at most
 * two follow-ups, written for each page, sent from the client's own mailbox
 * within a daily cap, stopped by any reply or opt-out, and closed as WON when
 * the link appears. Every message carries a plain opt-out line and the
 * sender's business address, as CAN-SPAM and the UK PECR expect.
 */
export const FOLLOW_UP_DAYS = [4, 9];

const emailSchema = z.object({
  subject: z.string().min(4).max(120),
  body: z.string().min(80).max(2500),
  followUps: z.array(z.string().min(40).max(1500)).max(2).default([]),
});

export function optOutFooter(input: { senderName: string; business: string; address?: string }): string {
  return [
    '',
    `${input.senderName || input.business}`,
    input.business,
    ...(input.address ? [input.address] : []),
    '',
    "If you'd rather not hear from me again, just reply \"no thanks\" and I won't follow up.",
  ].join('\n');
}

/** Opt-out words in a subject or snippet. Pure. */
export function isOptOut(text: string): boolean {
  return /\b(unsubscribe|no thanks|not interested|remove me|stop emailing|do not contact)\b/i.test(text);
}

/** Writes the sequence for every NEW prospect that has a contact, highest score first. */
export async function queueSequences(workspaceId: string, jobId?: string, limit = 25): Promise<{ queued: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const settings = readAutopilotSettings(workspace.autopilotSettings);
  if (!settings.outreach || !(await connectedMailbox(workspaceId))) return { queued: 0 };
  const facts = await ensureBrandFacts(workspaceId, jobId);
  const prospects = await prisma.linkProspect.findMany({
    where: { workspaceId, status: 'NEW', contactEmail: { not: null } },
    orderBy: { score: 'desc' },
    take: limit,
  });
  const suppressed = new Set((await prisma.outreachSuppression.findMany({ where: { workspaceId }, select: { email: true } })).map((row) => row.email));

  let queued = 0;
  for (const prospect of prospects) {
    const to = (prospect.contactEmail ?? '').toLowerCase();
    if (!to || suppressed.has(to)) {
      await prisma.linkProspect.update({ where: { id: prospect.id }, data: { status: 'SKIPPED' } });
      continue;
    }
    const ask =
      prospect.kind === 'UNLINKED_MENTION'
        ? `They already mention ${workspace.name}; ask, kindly and briefly, whether they would link the mention to ${prospect.targetUrl}.`
        : prospect.kind === 'RESOURCE_PAGE'
          ? `Their page lists useful resources; suggest ${workspace.name} (${prospect.targetUrl}) only if it genuinely fits their readers, and say why in one sentence.`
          : `They link to similar businesses; introduce ${workspace.name} and offer something useful for their readers (a guide, a quote, local expertise from the facts).`;
    const mock = JSON.stringify({
      subject: `A note about ${prospect.pageTitle?.slice(0, 60) || prospect.domain}`,
      body: `Hi,\n\nI came across ${prospect.url} while looking at ${prospect.pageTitle || 'your site'}. ${prospect.kind === 'UNLINKED_MENTION' ? `Thank you for mentioning ${workspace.name}. Would you be open to linking the mention to ${prospect.targetUrl}, so readers can find us?` : `We are ${workspace.name}. ${facts.summary} If it fits what your readers look for, we would be glad to be listed: ${prospect.targetUrl}`}\n\nThanks for reading,`,
      followUps: [`Hi again, just checking this reached you. No problem at all if it is not a fit.`, `Last note from me on this. Thanks for your time either way.`],
    });
    const result = await generateText({
      task: 'short',
      json: true,
      kind: 'CONTENT',
      attribution: { workspaceId, jobId },
      maxTokens: 900,
      system:
        'You write short, honest, one-to-one outreach emails for a small business. Under 120 words. Specific to the page, no flattery, no pressure, no offers of payment or link exchanges, no claims beyond the facts.',
      prompt: `FACTS:\n${factsBlock(facts)}\n\nPage: ${prospect.url} — "${prospect.pageTitle ?? ''}"\nWhy we are writing: ${prospect.reason}\nGoal: ${ask}\n\nReply as JSON {"subject":"...","body":"...","followUps":["...","..."]}. No signature; it is added after.`,
      mock,
    }).catch(() => ({ text: mock }));
    const parsed = emailSchema.safeParse(parseJsonObject(result.text));
    if (!parsed.success) continue;

    const footer = optOutFooter({ senderName: settings.senderName, business: workspace.name, address: facts.contact.address });
    const now = Date.now();
    const steps = [parsed.data.body, ...parsed.data.followUps.slice(0, FOLLOW_UP_DAYS.length)];
    for (const [step, body] of steps.entries()) {
      await prisma.outreachMessage.create({
        data: {
          workspaceId,
          prospectId: prospect.id,
          step,
          toEmail: to,
          subject: step === 0 ? parsed.data.subject : `Re: ${parsed.data.subject}`,
          body: `${body.trim()}\n${footer}`,
          scheduledFor: new Date(now + (step === 0 ? 0 : FOLLOW_UP_DAYS[step - 1] * 24 * 60 * 60 * 1000)),
        },
      });
    }
    await prisma.linkProspect.update({ where: { id: prospect.id }, data: { status: 'QUEUED' } });
    queued++;
  }
  if (queued) await logAutopilotEvent({ workspaceId, kind: 'outreach.queued', title: `Wrote outreach for ${queued} sites` });
  return { queued };
}

/** Hourly: sends what is due, inside the workspace's daily cap, skipping anyone who replied or opted out. */
export async function sendDueOutreach(): Promise<{ sent: number }> {
  const due = await prisma.outreachMessage.findMany({
    where: { status: 'SCHEDULED', scheduledFor: { lte: new Date() }, workspace: { autopilotMode: 'AUTOPILOT', status: { in: ['ACTIVE', 'TRIAL'] } } },
    orderBy: [{ step: 'asc' }, { scheduledFor: 'asc' }],
    include: { prospect: true, workspace: { select: { autopilotSettings: true } } },
    take: 500,
  });

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const sentToday = new Map<string, number>();
  let sent = 0;

  for (const message of due) {
    const settings = readAutopilotSettings(message.workspace.autopilotSettings);
    const cap = Math.min(settings.outreachPerDay, OUTREACH_HARD_CAP);
    if (!sentToday.has(message.workspaceId)) {
      sentToday.set(message.workspaceId, await prisma.outreachMessage.count({ where: { workspaceId: message.workspaceId, sentAt: { gte: dayStart } } }));
    }
    if ((sentToday.get(message.workspaceId) ?? 0) >= cap) continue;

    const prospectStatus = message.prospect.status;
    const suppressed = await prisma.outreachSuppression.findUnique({ where: { workspaceId_email: { workspaceId: message.workspaceId, email: message.toEmail } } });
    if (suppressed || ['REPLIED', 'WON', 'LOST', 'UNSUBSCRIBED', 'SKIPPED'].includes(prospectStatus)) {
      await prisma.outreachMessage.update({ where: { id: message.id }, data: { status: 'CANCELLED' } });
      continue;
    }

    const previous = message.step > 0
      ? await prisma.outreachMessage.findFirst({ where: { prospectId: message.prospectId, step: message.step - 1, status: 'SENT' } })
      : null;
    if (message.step > 0 && !previous) continue;

    try {
      const result = await sendFromMailbox(message.workspaceId, {
        to: message.toEmail,
        subject: message.subject,
        text: message.body,
        threadId: previous?.threadId,
        inReplyTo: previous?.providerMessageId,
      });
      await prisma.outreachMessage.update({ where: { id: message.id }, data: { status: 'SENT', sentAt: new Date(), providerMessageId: result.messageId, threadId: result.threadId } });
      await prisma.linkProspect.update({ where: { id: message.prospectId }, data: { status: 'CONTACTED' } });
      sentToday.set(message.workspaceId, (sentToday.get(message.workspaceId) ?? 0) + 1);
      sent++;
    } catch (error) {
      await prisma.outreachMessage.update({ where: { id: message.id }, data: { status: 'FAILED', error: (error instanceof Error ? error.message : String(error)).slice(0, 300) } });
    }
  }
  return { sent };
}

/** Every few hours: a reply anywhere in the thread stops the sequence. */
export async function checkOutreachReplies(): Promise<{ replied: number }> {
  const contacted = await prisma.linkProspect.findMany({
    where: { status: 'CONTACTED' },
    include: { messages: { where: { status: 'SENT' }, orderBy: { step: 'asc' }, take: 1 } },
    take: 500,
  });
  let replied = 0;
  for (const prospect of contacted) {
    const threadId = prospect.messages[0]?.threadId;
    if (!threadId) continue;
    if (!(await threadHasReply(prospect.workspaceId, threadId).catch(() => false))) continue;
    await prisma.linkProspect.update({ where: { id: prospect.id }, data: { status: 'REPLIED' } });
    await prisma.outreachMessage.updateMany({ where: { prospectId: prospect.id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
    await logAutopilotEvent({ workspaceId: prospect.workspaceId, kind: 'outreach.replied', title: `${prospect.domain} replied to your outreach — check your inbox` });
    replied++;
  }
  return { replied };
}

/** Weekly: a contacted or replied prospect whose page now links to the client is WON. */
export async function verifyProspectLinks(): Promise<{ won: number }> {
  const open = await prisma.linkProspect.findMany({
    where: { status: { in: ['CONTACTED', 'REPLIED'] } },
    include: { workspace: { select: { domain: true } } },
    take: 500,
  });
  let won = 0;
  for (const prospect of open) {
    const page = await safeFetchText(prospect.url, { cache: false, respectRobots: true }).catch(() => null);
    if (!page?.ok || !linksTo(parseHtml(page.body).links, prospect.workspace.domain, prospect.url)) continue;
    await prisma.linkProspect.update({ where: { id: prospect.id }, data: { status: 'WON', linkVerifiedAt: new Date() } });
    await prisma.outreachMessage.updateMany({ where: { prospectId: prospect.id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
    await logAutopilotEvent({ workspaceId: prospect.workspaceId, kind: 'outreach.won', title: `New link from ${prospect.domain}` });
    won++;
  }
  // Sequences that ran out three weeks ago without an answer are closed.
  const stale = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000);
  await prisma.linkProspect.updateMany({ where: { status: 'CONTACTED', updatedAt: { lt: stale } }, data: { status: 'LOST' } });
  return { won };
}

/** Records an opt-out so nothing is ever sent to that address again from this workspace. */
export async function suppressAddress(workspaceId: string, email: string, reason = 'unsubscribed'): Promise<void> {
  await prisma.outreachSuppression.upsert({
    where: { workspaceId_email: { workspaceId, email: email.toLowerCase() } },
    create: { workspaceId, email: email.toLowerCase(), reason },
    update: { reason },
  });
  await prisma.linkProspect.updateMany({ where: { workspaceId, contactEmail: email.toLowerCase() }, data: { status: 'UNSUBSCRIBED' } });
  await prisma.outreachMessage.updateMany({ where: { workspaceId, toEmail: email.toLowerCase(), status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
}
