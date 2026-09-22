import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { CtaBanner } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { ALTERNATIVES, BRAND } from '@/content/marketing';
import { PricingSection } from '@/components/pricing/pricing-section';

export function generateStaticParams() {
  return ALTERNATIVES.map((alternative) => ({ slug: alternative.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const alternative = ALTERNATIVES.find((item) => item.slug === slug);
  if (!alternative) return { title: 'Alternatives' };
  return {
    title: `${BRAND.name} vs ${alternative.name}`,
    description: `An honest comparison of ${alternative.name} and ${BRAND.name} for US local home-service businesses.`,
  };
}

export default async function AlternativePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const alternative = ALTERNATIVES.find((item) => item.slug === slug);
  if (!alternative) notFound();

  return (
    <>
      <Section>
        <div className="max-w-3xl">
          <Badge variant="secondary" className="mb-4">
            Comparison
          </Badge>
          <h1 className="balance text-4xl font-semibold tracking-tight">
            {BRAND.name} vs {alternative.name}
          </h1>
          <p className="text-muted-foreground mt-4 text-lg leading-relaxed">
            {alternative.positioning} Best for: {alternative.bestFor} {alternative.pricingNote}
          </p>
        </div>
      </Section>

      <Section className="!pt-0">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-4 text-left font-medium">Feature</th>
                <th className="p-4 text-left font-medium">{alternative.name}</th>
                <th className="p-4 text-left font-medium">{BRAND.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {alternative.rows.map((row) => (
                <tr key={row.feature}>
                  <td className="p-4 font-medium">{row.feature}</td>
                  <td className="text-muted-foreground p-4">{row.them}</td>
                  <td className="p-4">{row.us}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section className="!pt-0">
        <SectionHeading title={`When ${alternative.name} is the better choice`} />
        <p className="text-muted-foreground max-w-3xl leading-relaxed">{alternative.honest}</p>
        <p className="text-muted-foreground mt-6 max-w-3xl text-sm">
          This page is our own summary of publicly available information and is not endorsed by{' '}
          {alternative.name}. Features and prices change — check their site before deciding.
        </p>
      </Section>

      <Section className="!pt-0">
        <SectionHeading title="Our plans" />
        <PricingSection showControls={false} />
      </Section>

      <Section>
        <CtaBanner title="Compare us on your own numbers" />
      </Section>
    </>
  );
}
