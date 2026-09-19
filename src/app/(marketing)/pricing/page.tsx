import { CtaBanner, FaqList, PricingCards } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { FAQS } from '@/content/marketing';

export const metadata = {
  title: 'Pricing',
  description:
    'Free AI visibility check, $297 full audit, $997/mo Growth and $1,997/mo Dominate. Every plan limit is visible in your dashboard.',
};

const COMPARISON: string[][] = [
  ['Buyer questions', '5', '50', '50 weekly', '100 weekly'],
  ['AI engines', '3', '5', '5', '5'],
  ['On-site audit', 'Yes', 'Yes', 'Weekly', 'Weekly'],
  ['Fix plan', 'Preview', 'Full 90-day', 'Ongoing', 'Ongoing'],
  ['Done-for-you fixes', '—', '—', 'Yes', 'Yes'],
  ['Content pieces / month', '—', '—', '4', '8'],
  ['Google Business Profile posts', '—', '—', 'Yes', 'Yes'],
  ['Off-site tasks', '—', '—', '—', 'Yes'],
  ['Locations', '1', '1', '1', '3'],
];

export default function PricingPage() {
  return (
    <>
      <Section>
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h1 className="balance text-4xl font-semibold tracking-tight">Straightforward pricing</h1>
          <p className="text-muted-foreground mt-4 text-lg">
            Start with the free check. Nothing about your plan is hidden — prompts, engines, content
            pieces and locations are all shown in your dashboard.
          </p>
        </div>
        <PricingCards ids />
      </Section>

      <Section>
        <SectionHeading title="What is included where" />
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-4 text-left font-medium">Included</th>
                <th className="p-4 text-left font-medium">Free</th>
                <th className="p-4 text-left font-medium">Audit</th>
                <th className="p-4 text-left font-medium">Growth</th>
                <th className="p-4 text-left font-medium">Dominate</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {COMPARISON.map((row) => (
                <tr key={row[0]}>
                  <td className="p-4 font-medium">{row[0]}</td>
                  {row.slice(1).map((cell, index) => (
                    <td key={index} className="text-muted-foreground p-4">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
