import { prisma } from '@/lib/db';
import { transitionAsset } from './transition';
import {
  defaultServices,
  faqHtml,
  faqJsonLd,
  llmsTxt,
  localBusinessSchema,
  subjectForWorkspace,
} from './generate';

export type RegenerateResult = { ok: boolean; message: string };

/**
 * Rebuilds a draft from the workspace's current data. Deterministic asset
 * types (schema, llms.txt) are rewritten directly; written content is sent back
 * to DRAFT so the next generate-assets run produces a fresh version.
 */
export async function regenerateAsset(assetId: string): Promise<RegenerateResult> {
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: { workspace: { include: { industry: true } } },
  });
  if (!asset) return { ok: false, message: 'Asset not found.' };
  if (asset.status === 'PUBLISHED') {
    return { ok: false, message: 'That asset is live — request changes before redrafting.' };
  }

  const workspace = asset.workspace;
  const subject = subjectForWorkspace(workspace);

  let content: string | null = null;

  if (asset.type === 'SCHEMA') {
    content = localBusinessSchema(subject);
  } else if (asset.type === 'LLMS_TXT') {
    content = llmsTxt(subject, defaultServices(subject));
  } else if (asset.type === 'FAQ') {
    const lost = await lostPrompts(workspace.id);
    if (lost.length === 0) {
      return { ok: false, message: 'No lost questions to build an FAQ from yet.' };
    }
    const { ensureBrandFacts } = await import('@/lib/autopilot/facts');
    const { writeFaqs } = await import('@/lib/autopilot/writer');
    const facts = await ensureBrandFacts(workspace.id);
    const { faqs } = await writeFaqs({ subject, facts, lostPrompts: lost });
    content = `${faqHtml(faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(faqs)}`;
  }

  if (content === null) {
    // Page and GBP copy is written per scan, so hand it back to the generator.
    if (asset.status !== 'DRAFT') {
      await transitionAsset({
        assetId: asset.id,
        to: 'DRAFT',
        actor: { id: null, role: 'system' },
        note: 'Queued for a fresh draft.',
      });
    }
    return {
      ok: true,
      message: 'Sent back to draft — the next scan writes a new version.',
    };
  }

  await prisma.asset.update({ where: { id: asset.id }, data: { content } });

  if (asset.status !== 'DRAFT') {
    await transitionAsset({
      assetId: asset.id,
      to: 'DRAFT',
      actor: { id: null, role: 'system' },
      note: 'Redrafted from current data.',
    });
  }

  return { ok: true, message: 'Redrafted.' };
}

async function lostPrompts(workspaceId: string): Promise<string[]> {
  const latest = await prisma.scanRun.findFirst({
    where: { workspaceId, status: { in: ['COMPLETED', 'PARTIAL'] } },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!latest) return [];

  const results = await prisma.scanResult.findMany({
    where: { scanRunId: latest.id, mentioned: false },
    select: { promptText: true },
  });
  return [...new Set(results.map((result) => result.promptText))].slice(0, 12);
}
