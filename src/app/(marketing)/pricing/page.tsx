import { ChevronDown } from 'lucide-react';
import { FaqList } from '@/components/marketing/pieces';
import { CheckBand } from '@/components/marketing/check-band';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { PricingSection } from '@/components/pricing/pricing-section';
import { FAQS } from '@/content/marketing';
import { getComparison } from '@/lib/pricing';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';
import { faqOf } from '@/lib/content/pages';
import { trackEvent } from '@/lib/analytics/events';
import { recordLeadEvent } from '@/lib/leads/events';

/** Collapsed by default: the cards carry the decision, this is the detail. */
function ComparisonTable({ comparison }: { comparison: Awaited<ReturnType<typeof getComparison>> }) {
  return (
    <details className="group rounded-xl border [&_summary::-webkit-details-marker]:hidden">
      <summary className="hover:bg-accent/50 flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 font-medium select-none">
        Compare all features
        <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="animate-menu-in overflow-x-auto border-t">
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
    </details>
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
  // The CMS row's questions win, so Super Admin can change them without a deploy.
  const cmsFaqs = faqOf(page?.faq);
  const pricingFaqs = cmsFaqs.length ? cmsFaqs : FAQS.filter((faq) => /cancel|guarantee|long|free check/i.test(faq.q));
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
          <h1 className="balance text-4xl font-semibold tracking-tight">AI SEO pricing plans</h1>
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
        <FaqList items={pricingFaqs} />
      </Section>

      <Section>
        <CheckBand eyebrow="Not sure yet" title="Start with the free check" body="See where you stand before you pick a plan. Three real buyer questions, three AI engines, one honest score." />
      </Section>
    </>
  );
}
