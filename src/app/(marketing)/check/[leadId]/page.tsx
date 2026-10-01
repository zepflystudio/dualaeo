import { recordLeadEvent } from '@/lib/leads/events';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Section } from '@/components/marketing/site-chrome';
import { ReportUpsell } from '@/components/pricing/report-upsell';
import { prisma } from '@/lib/db';
import { buildFreeCheckReport, buildLockedPlan, getFreeCheckStatus } from '@/lib/free-check/report';
import { getSessionUser } from '@/lib/session';
import { getProviderConfig } from '@/lib/settings';
import { PricingSection } from '@/components/pricing/pricing-section';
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
          <h1 className="text-3xl font-semibold tracking-tight">Your report will arrive by email</h1>
          <p className="text-muted-foreground mt-4 leading-relaxed">
            Checks are busy today, so yours runs first thing tomorrow. We send the report to{' '}
            <strong>{lead.email}</strong> as soon as it is ready. You don&rsquo;t need to do anything else.
          </p>
        </div>
      </Section>
    );
  }

  await recordLeadEvent(leadId, 'report_view', 'Opened the report');
  const status = await getFreeCheckStatus(leadId);
  if (!status) notFound();

  const finished = status.status === 'COMPLETED' || status.status === 'PARTIAL';
  if (!finished) {
    return (
      <Section>
        {/* Without JavaScript the progress screen refreshes itself. */}
        <noscript>
          <meta httpEquiv="refresh" content="5" />
        </noscript>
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

  // An account is what unlocks the detail. Someone signed in has already given
  // us their name, number and email, so the lead is theirs from here on.
  const user = await getSessionUser();
  const google = await getProviderConfig('google').catch(() => ({}) as Record<string, string>);
  const googleEnabled = Boolean(google.clientId && google.clientSecret);
  if (user && !report.unlocked) {
    await prisma.lead.update({
      where: { id: leadId },
      data: { email: user.email, emailVerifiedAt: new Date() },
    });
  }
  const unlocked = report.unlocked || Boolean(user);
  const plan = unlocked ? await buildLockedPlan(leadId) : [];

  return (
    <Section>
      <CheckReport report={{ ...report, unlocked }} plan={plan} leadId={leadId} googleEnabled={googleEnabled} />

      {unlocked ? (
        <div className="mt-12">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight">Upgrade to keep tracking</h2>
            <p className="text-muted-foreground mt-2">
              This report is today. A plan re-checks every week and fixes what it finds.
            </p>
          </div>
          <PricingSection path={`/check/${leadId}`} leadId={leadId} showControls={false} />
        </div>
      ) : (
        <ReportUpsell leadId={leadId} />
      )}
    </Section>
  );
}
