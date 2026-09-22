import { prisma } from '@/lib/db';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { recordLeadEvent } from './events';

/**
 * Lead nurture (spec 14.7). Day 0 is the report itself, sent by the free
 * check. This job sends days 2, 5, 9 and 16, stops on purchase, unsubscribe or
 * a reply the admin marks, and every email carries an unsubscribe link.
 */

export const NURTURE_STEPS = [
  { step: 1, day: 2, label: 'Biggest gap' },
  { step: 2, day: 5, label: 'How the fix works' },
  { step: 3, day: 9, label: 'Offer' },
  { step: 4, day: 16, label: 'Last check-in' },
] as const;

type LeadRow = {
  id: string;
  email: string;
  businessName: string;
  domain: string;
  score: number | null;
  createdAt: Date;
  convertedWorkspaceId: string | null;
};

function content(step: number, lead: LeadRow): { headline: string; lines: string[]; ctaLabel: string; ctaUrl: string } {
  const reportUrl = `${appUrl()}/check/${lead.id}`;
  switch (step) {
    case 1:
      return {
        headline: 'The biggest gap in your AI visibility',
        lines: [
          `We ran buyer questions for ${lead.businessName} and looked at where the answers came from.`,
          'The report lists the businesses AI named instead of you, and the sources it cited for them. That second list is usually where the work starts.',
          'If crawler access is flagged in your report, fix that first. Everything else depends on it.',
        ],
        ctaLabel: 'Open your report',
        ctaUrl: reportUrl,
      };
    case 2:
      return {
        headline: 'How the fix actually works',
        lines: [
          'AI tools name businesses they can read, confirm and quote. So the work is unglamorous: open the crawlers, write a page per question, make your listings agree, and earn mentions where the engines already look.',
          'Our guides walk through the order we use, and the free tools check the parts on your own site.',
        ],
        ctaLabel: 'Read the fixes in order',
        ctaUrl: `${appUrl()}/guides/how-to-rank-in-chatgpt`,
      };
    case 3:
      return {
        headline: 'Want us to look properly?',
        lines: [
          `The free check sampled a few questions for ${lead.businessName}. The Audit runs 50 buyer questions across five engines and ends with a 90-day plan.`,
          'If you move to a done-for-you plan within 30 days, the Audit fee is credited against it.',
        ],
        ctaLabel: 'See plans and pricing',
        ctaUrl: `${appUrl()}/pricing?lead=${lead.id}`,
      };
    default:
      return {
        headline: 'Last note from us',
        lines: [
          'We will stop emailing after this one.',
          `Your report stays available, and you can re-run the check for ${lead.domain} whenever you want to see what changed.`,
          'If you would rather talk it through, just reply to this email.',
        ],
        ctaLabel: 'Re-run the free check',
        ctaUrl: `${appUrl()}/ai-visibility-checker`,
      };
  }
}

export async function stopNurture(leadId: string, reason: string): Promise<void> {
  await prisma.leadNurture.upsert({
    where: { leadId },
    create: { leadId, stoppedAt: new Date(), stopReason: reason },
    update: { stoppedAt: new Date(), stopReason: reason },
  });
}

/** Runs due nurture steps. Safe to call often: each step is sent once. */
export async function runNurture(now: Date = new Date()): Promise<{ sent: number; stopped: number }> {
  const since = new Date(now.getTime() - 40 * 86_400_000);
  const leads = await prisma.lead.findMany({
    where: { createdAt: { gte: since }, convertedWorkspaceId: null },
    select: { id: true, email: true, businessName: true, domain: true, score: true, createdAt: true, convertedWorkspaceId: true },
    take: 500,
  });

  const states = await prisma.leadNurture.findMany({ where: { leadId: { in: leads.map((lead) => lead.id) } } });
  const byLead = new Map(states.map((state) => [state.leadId, state]));
  const suppressed = new Set(
    (await prisma.suppression.findMany({ where: { email: { in: leads.map((lead) => lead.email) } }, select: { email: true } })).map(
      (row) => row.email,
    ),
  );
  const unsubscribed = new Set(
    (
      await prisma.user.findMany({
        where: { email: { in: leads.map((lead) => lead.email) }, unsubscribedAt: { not: null } },
        select: { email: true },
      })
    ).map((row) => row.email),
  );

  let sent = 0;
  let stopped = 0;

  for (const lead of leads) {
    const state = byLead.get(lead.id);
    if (state?.stoppedAt) continue;
    if (suppressed.has(lead.email) || unsubscribed.has(lead.email)) {
      await stopNurture(lead.id, 'unsubscribed');
      stopped++;
      continue;
    }

    const ageDays = Math.floor((now.getTime() - lead.createdAt.getTime()) / 86_400_000);
    const due = NURTURE_STEPS.filter((entry) => entry.day <= ageDays).at(-1);
    if (!due) continue;
    if ((state?.step ?? 0) >= due.step) continue;

    const body = content(due.step, lead);
    await sendTemplate({
      to: lead.email,
      template: 'nurture',
      payload: { businessName: lead.businessName, ...body },
    });
    await recordLeadEvent(lead.id, 'email_sent', `Nurture ${due.step}: ${due.label}`);

    const nextStep = NURTURE_STEPS.find((entry) => entry.step === due.step + 1);
    await prisma.leadNurture.upsert({
      where: { leadId: lead.id },
      create: {
        leadId: lead.id,
        step: due.step,
        nextAt: nextStep ? new Date(lead.createdAt.getTime() + nextStep.day * 86_400_000) : null,
        stoppedAt: nextStep ? null : now,
        stopReason: nextStep ? '' : 'sequence complete',
      },
      update: {
        step: due.step,
        nextAt: nextStep ? new Date(lead.createdAt.getTime() + nextStep.day * 86_400_000) : null,
        stoppedAt: nextStep ? null : now,
        stopReason: nextStep ? '' : 'sequence complete',
      },
    });
    sent++;
  }

  return { sent, stopped };
}
