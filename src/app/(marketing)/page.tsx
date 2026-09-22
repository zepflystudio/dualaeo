import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { FreeCheckForm } from '@/components/marketing/free-check-form';
import { CtaBanner, FaqList, SampleReport, Steps } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { BRAND, HOW_IT_WORKS } from '@/content/marketing';
import { turnstileSiteKey } from '@/lib/turnstile';
import { PricingSection } from '@/components/pricing/pricing-section';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';

export async function generateMetadata() {
  return cmsMetadata('/', {
    title: 'Get recommended by ChatGPT, Perplexity and Google',
    description:
      'See whether AI assistants recommend your business, who they name instead, and what to fix. Free check, no credit card, about a minute.',
  });
}

const PROOF = [
  {
    stat: '5 engines',
    label: 'ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews, checked weekly.',
  },
  {
    stat: '~80% automated',
    label: 'The scanning and drafting is software. A human reviews every word before it ships.',
  },
  {
    stat: '0 forum spam',
    label: 'We never post to Reddit, Quora or community forums on your behalf. Ever.',
  },
];

export default async function HomePage() {
  const page = await getVisiblePage('/');
  if (page) return <PageView page={page} />;
  const siteKey = await turnstileSiteKey();

  return (
    <>
      <Section className="!pt-12 sm:!pt-16">
        <div className="grid items-start gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-primary mb-4 text-sm font-medium tracking-wide uppercase">
              AI visibility for home-service businesses
            </p>
            <h1 className="balance text-4xl font-semibold tracking-tight sm:text-5xl">
              When a homeowner asks AI who to call, does it say your name?
            </h1>
            <p className="text-muted-foreground mt-6 text-lg leading-relaxed">
              Your customers ask ChatGPT and Gemini before they ask a neighbour. We show you what
              those assistants say about your business today, who they recommend instead, and
              exactly what to change.
            </p>
            <ul className="text-muted-foreground mt-6 space-y-2 text-sm">
              <li>• 5 real buyer questions × 3 AI engines, free</li>
              <li>• Your score, your competitors, one real AI quote</li>
              <li>• On-site audit: crawlers, schema, llms.txt, headings</li>
            </ul>
          </div>

          <Card className="lg:sticky lg:top-24">
            <CardContent className="pt-6">
              <h2 className="mb-1 text-lg font-medium">Run your free check</h2>
              <p className="text-muted-foreground mb-6 text-sm">
                About a minute. We email the full report.
              </p>
              <FreeCheckForm turnstileSiteKey={siteKey} compact returnTo="/" />
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section className="!py-8">
        <div className="grid gap-6 sm:grid-cols-3">
          {PROOF.map((item) => (
            <div key={item.stat} className="rounded-lg border p-5">
              <p className="text-2xl font-semibold tracking-tight">{item.stat}</p>
              <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{item.label}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading
          eyebrow="What you get"
          title="What AI says about you"
          description="This is the shape of the report. Your version uses your business, your city and your real competitors."
        />
        <SampleReport />
      </Section>

      <Section deferPaint>
        <SectionHeading
          eyebrow="How it works"
          title="Four steps, and you approve everything"
          description="We are a service, not a dashboard you have to learn. The software does the measuring; people do the judgement."
        />
        <Steps steps={HOW_IT_WORKS} />
      </Section>

      <Section deferPaint>
        <SectionHeading
          eyebrow="Pricing"
          title="Start free. Upgrade when it is worth it."
          description="Every limit below — prompts, engines, content pieces, locations — is set per plan and shown in your dashboard."
        />
        <PricingSection showControls={false} />
      </Section>

      <Section deferPaint>
        <SectionHeading
          eyebrow="Proof"
          title="What we will and will not claim"
          description="AI answers are probabilistic. Anyone promising you a fixed position is guessing."
        />
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardContent className="pt-6">
              <h3 className="mb-3 font-medium">What we measure</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                How often each assistant names you for the questions your buyers actually ask, where
                you sit in the list, which sources it cites, and how that moves week to week. That
                number is the product.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <h3 className="mb-3 font-medium">What we never promise</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                A guaranteed position, a fixed timeline, or influence over how a model ranks
                anything. {BRAND.disclaimer}
              </p>
            </CardContent>
          </Card>
        </div>
        <p className="text-muted-foreground mt-6 text-sm">
          Case studies are in progress — we would rather show you your own numbers than someone
          else&rsquo;s.{' '}
          <Link href="/ai-visibility-checker" className="underline">
            Run the free check
          </Link>
          .
        </p>
      </Section>

      <Section deferPaint>
        <SectionHeading eyebrow="FAQ" title="Questions people actually ask us" />
        <FaqList />
      </Section>

      <Section deferPaint>
        <CtaBanner />
      </Section>
    </>
  );
}
