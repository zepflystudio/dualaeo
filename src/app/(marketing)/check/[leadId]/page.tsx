import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Section } from '@/components/marketing/site-chrome';
import { prisma } from '@/lib/db';
import { buildFreeCheckReport, buildLockedPlan, getFreeCheckStatus } from '@/lib/free-check/report';
import { CheckProgress } from './progress';
import { CheckReport } from './report-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your AI visibility check',
  robots: { index: false, follow: false },
};

export default async function CheckPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { id: true, businessName: true, domain: true, source: true, email: true },
  });
  if (!lead) notFound();

  if (lead.source === 'waitlist') {
    return (
      <Section>
        <div className="mx-auto max-w-xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight">You are on the list</h1>
          <p className="text-muted-foreground mt-4 leading-relaxed">
            We hit today&rsquo;s budget for free checks. Yours runs first thing tomorrow and we
            email <strong>{lead.email}</strong> the moment it is ready — nothing else to do.
          </p>
        </div>
      </Section>
    );
  }

  const status = await getFreeCheckStatus(leadId);
  if (!status) notFound();

  const finished = status.status === 'COMPLETED' || status.status === 'PARTIAL';
  if (!finished) {
    return (
      <Section>
        <CheckProgress
          leadId={leadId}
          businessName={lead.businessName}
          domain={lead.domain}
          initial={status}
        />
      </Section>
    );
  }

  const report = await buildFreeCheckReport(leadId);
  if (!report) notFound();

  const plan = report.unlocked ? await buildLockedPlan(leadId) : [];

  return (
    <Section>
      <CheckReport report={report} plan={plan} email={lead.email} />
    </Section>
  );
}
