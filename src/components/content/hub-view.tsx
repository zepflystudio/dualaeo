import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CtaBanner } from '@/components/marketing/pieces';
import { PageArt } from '@/components/marketing/page-art';
import { Section } from '@/components/marketing/site-chrome';
import type { PageSummary } from '@/lib/content/pages';
import type { ContentType } from '@/generated/prisma/enums';

/** What each section of the site is for, in one line, plus the art that suits it. */
const HUB_COPY: Record<string, { lead: string; art: ContentType | string; proof: string[] }> = {
  '/services': {
    lead: 'Three ways to work with us: a one-time audit, weekly tracking you act on yourself, or our team doing the work and you approving it.',
    art: 'SERVICE',
    proof: ['You approve before anything ships', 'Weekly, not one-off', 'Cancel any time'],
  },
  '/tools': {
    lead: 'Five free tools that read your own site and tell you what AI assistants can and cannot see. No account, no card.',
    art: 'TOOL',
    proof: ['Free, no sign-up', 'Your real site, not a demo', 'Copy-ready fixes'],
  },
  '/guides': {
    lead: 'How AI search actually decides who to name, written from what we see in scans rather than from theory.',
    art: 'GUIDE',
    proof: ['Written by people', 'Updated as engines change', 'Worked examples'],
  },
  '/ai-seo-for': {
    lead: 'What buyers ask AI assistants in your trade, who gets named today, and what moves the answer.',
    art: 'INDUSTRY',
    proof: ['Questions from real buyers', 'Competitors named', 'A fix list you can act on'],
  },
  '/ai-seo': {
    lead: 'AI search behaves differently by market. Here is what we see country by country.',
    art: 'COUNTRY',
    proof: ['US, UK, Canada, Australia', 'Local questions', 'Local competitors'],
  },
  '/alternatives': {
    lead: 'Honest comparisons with the other tools in this space, including what they do better.',
    art: 'GUIDE',
    proof: ['No invented numbers', 'Checked by a person', 'Updated when they change'],
  },
  '/reports': {
    lead: 'What we learn across every scan we run, published as data rather than opinion.',
    art: 'SCORE',
    proof: ['From our own scans', 'Method stated', 'Free to cite'],
  },
  '/blog': {
    lead: 'Notes on what changes in AI search, and what it means for a business that wants to be named.',
    art: 'GUIDE',
    proof: ['Short and practical', 'No filler', 'Written by people'],
  },
};

/**
 * A section landing page: the hub explains itself, shows what is in it as cards
 * and ends on the free check. Used when a hub has no CMS page of its own.
 */
export function HubView({ path, name, items }: { path: string; name: string; items: PageSummary[] }) {
  const copy = HUB_COPY[path];

  return (
    <>
      <Section className="!pb-8">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <nav aria-label="Breadcrumb" className="text-muted-foreground mb-5 text-sm">
              <ol className="flex flex-wrap gap-1">
                <li>
                  <Link href="/" className="hover:underline">
                    Home
                  </Link>
                </li>
                <li className="flex items-center gap-1">
                  <span aria-hidden>›</span>
                  <span aria-current="page">{name}</span>
                </li>
              </ol>
            </nav>
            <h1 className="balance text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">{name}</h1>
            {copy ? (
              <p className="text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed">{copy.lead}</p>
            ) : null}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button render={<Link href="/ai-visibility-checker" />} size="lg" className="active:translate-y-px">
                Run the free check
              </Button>
              <Button render={<Link href="/pricing" />} size="lg" variant="outline">
                See plans
              </Button>
            </div>
            {copy ? (
              <ul className="text-muted-foreground mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {copy.proof.map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="text-primary size-4 shrink-0" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div data-reveal className="text-primary mx-auto w-full max-w-md lg:max-w-none">
            <PageArt type={copy?.art ?? 'SCORE'} />
          </div>
        </div>
      </Section>

      <Section className="!pt-4">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <li key={item.path}>
              <Link
                href={item.path}
                data-reveal
                data-reveal-delay={index * 50}
                className="hover:border-primary group bg-card flex h-full flex-col rounded-xl border p-5 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5"
              >
                <span className="flex items-start justify-between gap-3 font-medium">
                  {item.title}
                  <ArrowRight
                    className="text-muted-foreground group-hover:text-primary mt-0.5 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
                {item.summary ? (
                  <span className="text-muted-foreground mt-2 line-clamp-3 text-sm leading-relaxed">{item.summary}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-14">
          <CtaBanner
            title="See what AI assistants say about you"
            body="Three real buyer questions, three AI engines, one honest score. Free, no sales call."
          />
        </div>
      </Section>
    </>
  );
}
