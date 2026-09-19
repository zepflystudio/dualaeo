import { CtaBanner, Steps } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { HOW_IT_WORKS } from '@/content/marketing';

export const metadata = {
  title: 'How it works',
  description:
    'How we measure AI visibility for home-service businesses, what we fix, and how approval and publishing work.',
};

const DETAIL = [
  {
    title: 'Measuring',
    body: 'We generate the buyer questions for your trade and city, then put each one to every engine on your plan. Every answer is stored: whether you were named, where, who else was, and which sources were cited. Answers are cached across businesses in the same city and trade for a week, which is part of why the price is what it is.',
  },
  {
    title: 'Auditing',
    body: 'We fetch your homepage, robots.txt, llms.txt and sitemap. The most common blocker we find is GPTBot or PerplexityBot disallowed in robots.txt — the assistant literally cannot read the site. After that: missing LocalBusiness and FAQPage schema, no llms.txt, and a name, address and phone number that only exist inside an image.',
  },
  {
    title: 'Fixing',
    body: 'Each finding becomes a ranked plan item and, where it makes sense, a draft: JSON-LD schema that we validate before you see it, FAQ blocks built from the questions you are losing, an llms.txt, answer-first page drafts and Google Business Profile posts.',
  },
  {
    title: 'Reviewing',
    body: 'Every draft goes to a person on our team first, then to you. Nothing publishes without your approval. If something fails to publish it comes back as an issue rather than silently disappearing.',
  },
  {
    title: 'Tracking',
    body: 'Weekly re-checks, a Monday email with what moved and what we shipped, and a monthly report. If a number goes the wrong way, we say so.',
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <Section>
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="balance text-4xl font-semibold tracking-tight">How it works</h1>
          <p className="text-muted-foreground mt-4 text-lg">
            Roughly 80% of this is software. The other 20% is a person checking that what we are
            about to put on your website is true.
          </p>
        </div>
        <div className="mt-12">
          <Steps steps={HOW_IT_WORKS} />
        </div>
      </Section>

      <Section>
        <SectionHeading title="In more detail" />
        <div className="space-y-8">
          {DETAIL.map((item) => (
            <div key={item.title} className="border-l-2 pl-6">
              <h3 className="font-medium">{item.title}</h3>
              <p className="text-muted-foreground mt-2 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <CtaBanner />
      </Section>
    </>
  );
}
