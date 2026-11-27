import { prisma } from '@/lib/db';
import { faqHtml, faqJsonLd, subjectForWorkspace } from '@/lib/assets/generate';
import { transitionAsset } from '@/lib/assets/transition';
import { getSiteSettings } from '@/lib/site-settings';
import type { Prisma } from '@/generated/prisma/client';
import { logAutopilotEvent } from './events';
import { ensureBrandFacts } from './facts';
import { runQualityGate, type GateResult } from './quality';
import { reviseDraft } from './writer';

/** The actor recorded on every automatic approval, so the audit log says who did it. */
export const AUTOPILOT_ACTOR = { id: null, role: 'autopilot' as const };

const MAX_REWRITES = 1;

export type AutopilotOutcome =
  | { status: 'skipped'; reason: string }
  | { status: 'approved'; gate: GateResult; rewrites: number }
  | { status: 'held'; gate: GateResult; rewrites: number };

/** Platform kill switch (SiteSetting.flags.autopilot) and the workspace's own mode. */
export async function autopilotEnabledFor(workspace: { autopilotMode: string }): Promise<boolean> {
  if (workspace.autopilotMode !== 'AUTOPILOT') return false;
  const settings = await getSiteSettings().catch(() => null);
  return settings?.flags.autopilot !== false;
}

/** Rebuilds an FAQ block's JSON-LD from its (possibly rewritten) HTML, so the two never disagree. */
export function rebuildFaqBlock(content: string): string {
  const html = content.split('<!-- JSON-LD -->')[0];
  const faqs: { question: string; answer: string }[] = [];
  const pattern = /<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/gi;
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    const decode = (value: string) =>
      value.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    faqs.push({ question: decode(match[1]), answer: decode(match[2]) });
  }
  return faqs.length ? `${faqHtml(faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(faqs)}` : content;
}

/**
 * Gate → (one rewrite) → approve → publish, for one DRAFT asset. Idempotent:
 * a re-run on an asset that already moved on does nothing.
 */
export async function runAutopilotForAsset(assetId: string, jobId?: string): Promise<AutopilotOutcome> {
  const asset = await prisma.asset.findUniqueOrThrow({
    where: { id: assetId },
    include: { workspace: { include: { industry: true } } },
  });
  const workspace = asset.workspace;

  if (asset.status !== 'DRAFT') return { status: 'skipped', reason: `asset is ${asset.status}` };
  if (!(await autopilotEnabledFor(workspace))) return { status: 'skipped', reason: 'autopilot is off' };

  const subject = subjectForWorkspace(workspace);
  const facts = await ensureBrandFacts(workspace.id, jobId);
  // A refresh is meant to resemble the article it replaces, so that one is left out of the duplicate check.
  const refreshOf = ((asset.meta ?? {}) as { refreshOf?: string }).refreshOf;
  const published = await prisma.asset.findMany({
    where: { workspaceId: workspace.id, status: 'PUBLISHED', type: asset.type, id: { notIn: [asset.id, ...(refreshOf ? [refreshOf] : [])] } },
    select: { content: true },
    orderBy: { publishedAt: 'desc' },
    take: 50,
  });
  const context = {
    brandName: workspace.name,
    domain: workspace.domain,
    facts,
    published: published.map((row) => row.content),
  };
  const attribution = { workspaceId: workspace.id, jobId };

  let content = asset.content;
  let rewrites = asset.autopilotAttempts;
  let gate = await runQualityGate({ type: asset.type, content, context, attribution });

  while (!gate.pass && rewrites < MAX_REWRITES) {
    const revised = await reviseDraft({ type: asset.type, content, issues: gate.issues, subject, facts, attribution });
    rewrites++;
    if (!revised) break;
    content = asset.type === 'FAQ' ? rebuildFaqBlock(revised.content) : revised.content;
    await logAutopilotEvent({
      workspaceId: workspace.id,
      kind: 'asset.rewritten',
      title: `Rewrote "${asset.title}" to fix ${gate.issues.filter((issue) => issue.severity === 'error').length} issue(s)`,
      assetId: asset.id,
    });
    gate = await runQualityGate({ type: asset.type, content, context, attribution });
  }

  await prisma.asset.update({
    where: { id: asset.id },
    data: { content, autopilotAttempts: rewrites, qualityReport: gate as unknown as Prisma.InputJsonValue },
  });

  // The review task autopilot replaces is closed either way: approved, or handed to an ISSUE task below.
  await prisma.task.updateMany({
    where: { assetId: asset.id, type: 'REVIEW', status: { not: 'DONE' } },
    data: { status: 'DONE' },
  });

  if (!gate.pass) {
    await transitionAsset({
      assetId: asset.id,
      to: 'CHANGES_REQUESTED',
      actor: AUTOPILOT_ACTOR,
      note: `Quality gate: ${gate.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' ')}`.slice(0, 900),
    });
    await prisma.task.create({
      data: {
        workspaceId: workspace.id,
        assetId: asset.id,
        type: 'ISSUE',
        title: `Autopilot held back: ${asset.title}`,
        priority: 'NORMAL',
        checklist: gate.issues.filter((issue) => issue.severity === 'error').map((issue) => ({ label: issue.message, done: false })),
        assigneeId: workspace.assignedTeamUserId,
      },
    });
    await logAutopilotEvent({
      workspaceId: workspace.id,
      kind: 'asset.gate_failed',
      title: `Held back "${asset.title}": it did not pass the quality check`,
      detail: { issues: gate.issues.map((issue) => issue.message) },
      assetId: asset.id,
    });
    return { status: 'held', gate, rewrites };
  }

  await transitionAsset({ assetId: asset.id, to: 'TEAM_APPROVED', actor: AUTOPILOT_ACTOR, note: 'Passed the automated quality gate.' });
  await transitionAsset({ assetId: asset.id, to: 'CLIENT_APPROVED', actor: AUTOPILOT_ACTOR, note: 'Autopilot mode.' });
  await logAutopilotEvent({
    workspaceId: workspace.id,
    kind: 'asset.approved',
    title: `"${asset.title}" passed the quality check`,
    detail: { judged: gate.judged, warnings: gate.issues.length },
    assetId: asset.id,
  });

  const { enqueue } = await import('@/jobs/boss');
  const { QUEUES } = await import('@/jobs/queues');
  // Calendar items wait for their slot; everything else publishes now.
  const startAfter = asset.scheduledFor && asset.scheduledFor > new Date() ? asset.scheduledFor : undefined;
  await enqueue(QUEUES.publishAsset, { assetId: asset.id }, { singletonKey: `publish:${asset.id}`, ...(startAfter ? { startAfter } : {}) });

  return { status: 'approved', gate, rewrites };
}
