import { CtaBanner, FaqList } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { PricingSection } from '@/components/pricing/pricing-section';
import { FAQS } from '@/content/marketing';
import { getComparison } from '@/lib/pricing';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';
import { trackEvent } from '@/lib/analytics/events';
import { recordLeadEvent } from '@/lib/leads/events';

function ComparisonTable({ comparison }: { comparison: Awaited<ReturnType<typeof getComparison>> }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <caption className="sr-only">What each plan includes</caption>
        <thead className="bg-muted/50">
          <tr>
            <th className="p-4 text-left font-medium">Included</th>
            {comparison.plans.map((plan) => (
              <th key={plan.key} className="p-4 text-left font-medium">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {comparison.rows.map((row) => (
            <tr key={row.feature}>
              <td className="p-4 font-medium">{row.feature}</td>
              {row.cells.map((cell, index) => (
                <td key={index} className="text-muted-foreground p-4">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function generateMetadata() {
  return cmsMetadata('/pricing', {
    title: 'Pricing',
    description:
      'Plans for tracking and fixing how AI assistants recommend your business, from do-it-yourself to done for you. Prices shown in your currency.',
  });
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string; interval?: string; lead?: string }>;
}) {
  const { currency, interval, lead } = await searchParams;
  const comparison = await getComparison();
  await trackEvent('pricing_view', { currency: currency ?? 'auto', interval: interval ?? 'MONTH' });
  await recordLeadEvent(lead, 'pricing_view', 'Opened pricing');
  const page = await getVisiblePage('/pricing');
  if (page) {
    return (
      // The body already places the plan cards with [[pricing-table]], so the
      // route only adds the one comparison table, after the body.
      <PageView
        page={page}
        hideChecker
        pricing={{ currency, interval, leadId: lead }}
        afterBody={<ComparisonTable comparison={comparison} />}
      />
    );
  }

  return (
    <>
      <Section>
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h1 className="balance text-4xl font-semibold tracking-tight">Straightforward pricing</h1>
          <p className="text-muted-foreground mt-4 text-lg">
            Start with the free check. Every limit below is the same one your dashboard enforces.
          </p>
        </div>
        <PricingSection path="/pricing" currency={currency} interval={interval} leadId={lead} />
      </Section>

      <Section>
        <SectionHeading title="What is included where" />
        <ComparisonTable comparison={comparison} />
      </Section>

      <Section>
        <SectionHeading title="Pricing questions" />
        <FaqList items={FAQS.filter((faq) => /cancel|guarantee|long|free check/i.test(faq.q))} />
      </Section>

      <Section>
        <CtaBanner title="Not sure yet? Start with the free check." />
      </Section>
    </>
  );
}
