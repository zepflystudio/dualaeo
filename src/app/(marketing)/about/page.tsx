import { CtaBanner } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { BRAND } from '@/content/marketing';

export const metadata = {
  title: 'About',
  description:
    'Who we are, what we believe about AI visibility, and the things we refuse to do for a client.',
};

export default function AboutPage() {
  return (
    <>
      <Section>
        <div className="max-w-3xl">
          <h1 className="balance text-4xl font-semibold tracking-tight">About {BRAND.name}</h1>
          <p className="text-muted-foreground mt-6 text-lg leading-relaxed">
            We build one thing: a way for US local home-service businesses to find out what AI
            assistants say about them, and to fix it. Roofing, HVAC and plumbing first, because
            those are the trades where an assistant&rsquo;s answer most often decides who gets the
            call.
          </p>
        </div>
      </Section>

      <Section className="!pt-0">
        <SectionHeading title="What we believe" />
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="font-medium">Measurement before opinion</h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">
              Nobody needs another agency with a theory. We put the questions to the assistants,
              record the answers, and show you the numbers — including the weeks they go down.
            </p>
          </div>
          <div>
            <h3 className="font-medium">A person reads everything</h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">
              AI drafts, humans check. Nothing goes onto a client&rsquo;s website without someone on
              our team reading it and the client approving it.
            </p>
          </div>
          <div>
            <h3 className="font-medium">No promises we cannot keep</h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">
              Assistants are probabilistic and change constantly. We will tell you what we can move
              and roughly how fast. We will not sell you a guaranteed position.
            </p>
          </div>
          <div>
            <h3 className="font-medium">Some work we will not take</h3>
            <p className="text-muted-foreground mt-2 leading-relaxed">
              We do not post to Reddit, Quora or community forums on your behalf, and we do not ask
              for or store your CMS admin password. Both are shortcuts that end badly.
            </p>
          </div>
        </div>
      </Section>

      <Section className="!pt-0">
        <SectionHeading title="Independence" />
        <p className="text-muted-foreground max-w-3xl leading-relaxed">{BRAND.disclaimer}</p>
      </Section>

      <Section>
        <CtaBanner />
      </Section>
    </>
  );
}
