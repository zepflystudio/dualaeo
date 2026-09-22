import { z } from 'zod';
import { BRAND } from '@/content/marketing';
import { appUrl } from '@/lib/env';
import { buildFreeCheckReport, buildLockedPlan } from '@/lib/free-check/report';
import { renderReportPdf, type PdfBlock } from '@/lib/pdf/report';

export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ leadId: z.string().min(1).max(60) });

/** The PDF is part of what the email gate unlocks, so it checks the same flag. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ leadId: string }> },
): Promise<Response> {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return new Response('Invalid request.', { status: 400 });

  const report = await buildFreeCheckReport(parsed.data.leadId);
  if (!report) return new Response('Not found.', { status: 404 });
  if (!report.unlocked) {
    return new Response('Confirm your email to download the report.', { status: 403 });
  }

  const plan = await buildLockedPlan(parsed.data.leadId);
  const won = report.prompts.filter((prompt) => prompt.won);
  const lost = report.prompts.filter((prompt) => !prompt.won);

  const blocks: PdfBlock[] = [
    { kind: 'title', text: `${report.businessName} — AI visibility report` },
    {
      kind: 'subtitle',
      text: `${[report.domain, report.location, report.industry].filter(Boolean).join(' · ')} · ${new Date().toISOString().slice(0, 10)}`,
    },
    { kind: 'score', score: report.score, label: report.band.label },

    { kind: 'heading', text: 'How each assistant answered' },
    ...report.engines.map(
      (engine): PdfBlock => ({
        kind: 'kv',
        label: engine.displayName,
        value: `${engine.score}/100 · named in ${Math.round(engine.mentionRate * 100)}% of answers`,
      }),
    ),

    { kind: 'heading', text: `Questions you win (${won.length})` },
    ...(won.length > 0
      ? won.map((prompt): PdfBlock => ({ kind: 'bullet', text: prompt.prompt }))
      : [{ kind: 'paragraph', text: 'None yet.' } as PdfBlock]),

    { kind: 'heading', text: `Questions you lose (${lost.length})` },
    ...(lost.length > 0
      ? lost.map((prompt): PdfBlock => ({ kind: 'bullet', text: prompt.prompt }))
      : [{ kind: 'paragraph', text: 'None.' } as PdfBlock]),

    ...(report.competitors.length > 0
      ? ([
          { kind: 'heading', text: 'Recommended instead of you' },
          ...report.competitors.map(
            (competitor): PdfBlock => ({
              kind: 'bullet',
              text: `${competitor.name} — named ${competitor.mentions} times`,
            }),
          ),
        ] as PdfBlock[])
      : []),

    ...(report.quote
      ? ([
          { kind: 'heading', text: `What ${report.quote.engine} said` },
          { kind: 'paragraph', text: `"${report.quote.prompt}"` },
          { kind: 'paragraph', text: report.quote.text },
        ] as PdfBlock[])
      : []),

    ...(report.audit
      ? ([
          { kind: 'heading', text: `On-site AI readiness — ${report.audit.score}/100` },
          {
            kind: 'kv',
            label: 'AI crawlers',
            value:
              report.audit.robotsBlocks.length === 0
                ? 'Allowed'
                : `Blocked: ${report.audit.robotsBlocks.join(', ')}`,
          },
          {
            kind: 'kv',
            label: 'Schema found',
            value: report.audit.schemaFound.join(', ') || 'None',
          },
          { kind: 'kv', label: 'llms.txt', value: report.audit.llmsTxt ? 'Present' : 'Missing' },
          { kind: 'spacer' },
          ...report.audit.findings.flatMap(
            (finding): PdfBlock[] => [
              { kind: 'bullet', text: `[${finding.severity}] ${finding.title}` },
              { kind: 'paragraph', text: finding.detail },
            ],
          ),
        ] as PdfBlock[])
      : []),

    { kind: 'heading', text: 'Your fix plan' },
    ...plan.flatMap((item): PdfBlock[] => [
      { kind: 'bullet', text: `${item.rank}. ${item.title} (${item.impact} impact)` },
      { kind: 'paragraph', text: item.why },
    ]),

    { kind: 'heading', text: 'Important' },
    { kind: 'paragraph', text: BRAND.disclaimer },
  ];

  const pdf = await renderReportPdf({
    blocks,
    footer: `${BRAND.name} · ${appUrl()} · report for ${report.domain}`,
  });

  return new Response(pdf as BodyInit, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="ai-visibility-${report.domain}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}
