import { Card, CardContent } from '@/components/ui/card';
import { FreeCheckForm } from '@/components/marketing/free-check-form';
import { CtaBanner, FaqList, Steps } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { FAQS, HOW_IT_WORKS, type Vertical } from '@/content/marketing';
import { turnstileSiteKey } from '@/lib/turnstile';
import { PricingSection } from '@/components/pricing/pricing-section';

/** One template behind /aeo-for-roofers, /aeo-for-hvac and /aeo-for-plumbers. */
export async function VerticalPage({ vertical }: { vertical: Vertical }) {
  const siteKey = await turnstileSiteKey();
  const exampleCity = 'your city';

  return (
    <>
      <Section className="!pt-12">
        <div className="grid items-start gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-primary mb-4 text-sm font-medium tracking-wide uppercase">
              AEO for {vertical.tradePlural}
            </p>
            <h1 className="balance text-4xl font-semibold tracking-tight sm:text-5xl">
              {vertical.headline}
            </h1>
            <p className="text-muted-foreground mt-6 text-lg leading-relaxed">{vertical.intro}</p>

            <h2 className="mt-8 font-medium">What we see again and again</h2>
            <ul className="text-muted-foreground mt-3 space-y-2 text-sm">
              {vertical.painPoints.map((point) => (
                <li key={point}>• {point}</li>
              ))}
            </ul>
          </div>

          <Card className="lg:sticky lg:top-24">
            <CardContent className="pt-6">
              <h2 className="mb-1 text-lg font-medium">Check your {vertical.trade} business</h2>
              <p className="text-muted-foreground mb-6 text-sm">Free, about a minute.</p>
              <FreeCheckForm turnstileSiteKey={siteKey} compact />
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section>
        <SectionHeading
          title={`The questions we put to the assistants`}
          description={`These are the shapes of question homeowners actually type. Your check uses your city and your trade.`}
        />
        <ul className="grid gap-3 sm:grid-cols-2">
          {vertical.sampleQuestions.map((question) => (
            <li key={question} className="bg-muted/40 rounded-lg border px-4 py-3 text-sm">
              “{question.replaceAll('{city}', exampleCity)}”
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <SectionHeading title="How we work with you" />
        <Steps steps={HOW_IT_WORKS} />
      </Section>

      <Section>
        <SectionHeading title="Plans" />
        <PricingSection showControls={false} />
      </Section>

      <Section>
        <SectionHeading title="Questions" />
        <FaqList items={FAQS.slice(0, 8)} />
      </Section>

      <Section>
        <CtaBanner title={`See what AI says about your ${vertical.trade} business`} />
      </Section>
    </>
  );
}
