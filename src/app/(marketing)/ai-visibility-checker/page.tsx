import { Card, CardContent } from '@/components/ui/card';
import { FreeCheckForm } from '@/components/marketing/free-check-form';
import { FaqList, Steps } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { FAQS, HOW_IT_WORKS } from '@/content/marketing';
import { turnstileSiteKey } from '@/lib/turnstile';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';

export async function generateMetadata() {
  return cmsMetadata('/ai-visibility-checker', {
    title: 'Free AI visibility check',
    description:
      'Check whether ChatGPT, Perplexity and Google AI Overviews recommend your business. Free, about a minute, no credit card needed.',
  });
}

export default async function CheckerPage() {
  const siteKey = await turnstileSiteKey();
  const page = await getVisiblePage('/ai-visibility-checker');
  if (page) {
    return (
      <PageView
        page={page}
        hideChecker
        afterLead={
          <Card>
            <CardContent className="pt-6">
              <FreeCheckForm turnstileSiteKey={siteKey} />
            </CardContent>
          </Card>
        }
      />
    );
  }

  return (
    <>
      <Section className="!pb-8">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="balance text-4xl font-semibold tracking-tight">Free AI visibility check</h1>
          <p className="text-muted-foreground mt-4 text-lg">
            Five real buyer questions for your trade and city, put to three AI engines, plus a crawl
            of your site. You get the score, the competitors and the fix list.
          </p>
        </div>
        <Card className="mx-auto mt-10 max-w-2xl">
          <CardContent className="pt-6">
            <FreeCheckForm turnstileSiteKey={siteKey} />
          </CardContent>
        </Card>
      </Section>

      <Section>
        <SectionHeading title="What happens after you press the button" />
        <Steps steps={HOW_IT_WORKS} />
      </Section>

      <Section>
        <SectionHeading title="About the free check" />
        <FaqList items={FAQS.slice(0, 6)} />
      </Section>
    </>
  );
}
