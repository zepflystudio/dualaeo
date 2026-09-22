import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { locationLine, subjectFromLead } from '@/lib/business';
import { scoreLead } from '@/lib/leads/events';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Lead' };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { id } = await params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      events: { orderBy: { createdAt: 'desc' }, take: 100 },
      industry: { select: { name: true, isLocal: true } },
      scanRuns: { orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, kind: true, status: true, score: true, createdAt: true } },
    },
  });
  if (!lead) notFound();

  const [emails, nurture] = await Promise.all([
    prisma.emailLog.findMany({ where: { to: lead.email }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.leadNurture.findUnique({ where: { leadId: lead.id } }),
  ]);

  const scored = scoreLead({
    visibilityScore: lead.score,
    events: lead.events,
    convertedWorkspaceId: lead.convertedWorkspaceId,
    emailVerifiedAt: lead.emailVerifiedAt,
    createdAt: lead.createdAt,
  });

  const timeline = [
    ...lead.events.map((event) => ({ at: event.createdAt, label: event.type, detail: event.detail })),
    ...lead.scanRuns.map((run) => ({ at: run.createdAt, label: `scan ${run.kind.toLowerCase()}`, detail: `${run.status}${run.score !== null ? ` · score ${run.score}` : ''}` })),
    ...emails.map((email) => ({ at: email.createdAt, label: `email ${email.template}`, detail: email.status })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <>
      <PageHeader
        title={lead.businessName}
        description={`${lead.email} · ${locationLine(subjectFromLead(lead))}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={scored.hot ? 'default' : 'secondary'}>Score {scored.score}</Badge>
            <Link href={`/check/${lead.id}`} className="text-sm underline underline-offset-4">
              Report
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {timeline.map((entry, index) => (
                <li key={`${entry.label}-${index}`} className="flex items-start justify-between gap-3 border-b pb-2 last:border-0">
                  <span>
                    <span className="font-medium">{entry.label}</span>
                    {entry.detail ? <span className="text-muted-foreground block text-xs">{entry.detail}</span> : null}
                  </span>
                  <span className="text-muted-foreground text-xs">{entry.at.toISOString().slice(0, 16).replace('T', ' ')}</span>
                </li>
              ))}
              {timeline.length === 0 ? <li className="text-muted-foreground">Nothing recorded yet.</li> : null}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Why this score</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-sm">
                {scored.reasons.map((reason) => (
                  <li key={reason}>· {reason}</li>
                ))}
                {scored.reasons.length === 0 ? <li className="text-muted-foreground">No signals yet.</li> : null}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>
                <span className="text-muted-foreground">Domain:</span> {lead.domain}
              </p>
              <p>
                <span className="text-muted-foreground">Industry:</span> {lead.industry?.name ?? '—'}
              </p>
              <p>
                <span className="text-muted-foreground">Visibility score:</span> {lead.score ?? '—'}
              </p>
              <p>
                <span className="text-muted-foreground">Source:</span> {lead.source}
              </p>
              <p>
                <span className="text-muted-foreground">Nurture:</span>{' '}
                {nurture ? `step ${nurture.step}${nurture.stoppedAt ? ' (stopped)' : ''}` : 'not started'}
              </p>
              <p>
                <span className="text-muted-foreground">Converted:</span> {lead.convertedWorkspaceId ? 'yes' : 'no'}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
