import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  FileSearch,
  Gauge,
  ListChecks,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FaqList } from '@/components/marketing/pieces';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { EngineMarks } from '@/components/marketing/engine-marks';
import { Partners, Reviews } from '@/components/marketing/social-proof';
import { UrlCheckForm } from '@/components/marketing/url-check-form';
import { PricingSection } from '@/components/pricing/pricing-section';
import { FAQS } from '@/content/marketing';
import { getSiteSettings } from '@/lib/site-settings';
import { faqOf, listPublished } from '@/lib/content/pages';
import { prisma } from '@/lib/db';
import { serializeJsonLd, softwareApplication } from '@/lib/seo/jsonld';
import { siteInfo } from '@/lib/seo/site';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return cmsMetadata('/', {
    title: 'AI Visibility Checker: See If ChatGPT Recommends You',
    description:
      'See what AI assistants tell your customers about your business today, who they recommend instead, and exactly what to change. Free check, no card.',
  });
}

const STEPS = [
  {
    icon: Search,
    title: 'We ask what your buyers ask',
    body: 'Real questions for your trade and city, put to five assistants.',
  },
  {
    icon: Gauge,
    title: 'You get a score and the gaps',
    body: 'Where you are named, where a competitor is named instead.',
  },
  {
    icon: ListChecks,
    title: 'We fix what moves it',
    body: 'Schema, answers and pages. You approve before anything ships.',
  },
];

const BENEFITS = [
  {
    icon: Bot,
    title: 'Five assistants, weekly',
    body: 'ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews.',
  },
  {
    icon: Users,
    title: 'Competitors, named',
    body: 'See who gets recommended in your place, question by question.',
  },
  {
    icon: FileSearch,
    title: 'On-site AI readiness',
    body: 'Crawler access, schema, llms.txt and headings, checked and fixed.',
  },
  {
    icon: ShieldCheck,
    title: 'A person checks every word',
    body: 'Nothing publishes without your approval. No forum spam, ever.',
  },
];

const REPORT_POINTS = [
  'Your score and the trend since last week',
  'The questions you win and the ones you lose',
  'Who gets recommended instead of you',
  'The ranked fix list, with the exact schema to add',
];

/**
 * A product shot. The path is editable in Super Admin → Branding, so it can
 * point off-site; next/image only handles the ones we ship ourselves.
 */
function Shot({
  src,
  alt,
  priority = false,
  className,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className: string;
}) {
  if (!src.startsWith('/')) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} width={1440} height={900} className={className} />;
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={1440}
      height={900}
      priority={priority}
      loading={priority ? undefined : 'lazy'}
      sizes="(max-width: 1024px) 100vw, 640px"
      className={className}
    />
  );
}

/** A flat inline illustration, so the section is not a wall of text. */
function AnswerIllustration() {
  return (
    <svg viewBox="0 0 320 180" role="img" aria-label="An assistant naming three businesses" className="h-auto w-full">
      <rect x="0" y="0" width="320" height="180" rx="16" className="fill-muted" />
      <rect x="20" y="24" width="180" height="10" rx="5" className="fill-foreground/15" />
      <rect x="20" y="44" width="120" height="10" rx="5" className="fill-foreground/10" />
      <rect x="20" y="76" width="280" height="28" rx="8" className="fill-background" />
      <circle cx="36" cy="90" r="6" className="fill-primary" />
      <rect x="50" y="85" width="90" height="10" rx="5" className="fill-foreground/25" />
      <rect x="20" y="112" width="280" height="28" rx="8" className="fill-background" />
      <circle cx="36" cy="126" r="6" className="fill-foreground/20" />
      <rect x="50" y="121" width="120" height="10" rx="5" className="fill-foreground/15" />
      <rect x="20" y="148" width="280" height="12" rx="6" className="fill-foreground/5" />
    </svg>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ interval?: string; currency?: string }>;
}) {
  // The plan switcher below links back here with these, so the section has to
  // read them — otherwise "Yearly" changes the URL and nothing else.
  const { interval, currency } = await searchParams;
  const [site, industries, plans, seo, cmsHome] = await Promise.all([
    getSiteSettings(),
    // The same list the footer renders, so the two never disagree.
    listPublished(['INDUSTRY'], { indexableOnly: true }).catch(() => []),
    prisma.plan.findMany({
      where: { active: true, isPublic: true, kind: { not: 'FREE' } },
      orderBy: { sortOrder: 'asc' },
      include: { prices: { where: { currency: 'USD', active: true, interval: 'MONTH' } } },
    }),
    siteInfo(),
    // Whatever Super Admin writes on the home page row wins over the copy in
    // this file, so the questions can change without a deploy.
    getVisiblePage('/').catch(() => null),
  ]);
  const faqs = faqOf(cmsHome?.faq).slice(0, 6);

  // Organization and WebSite are already on every marketing page (see the
  // layout); this adds the product and its plans, priced from the database.
  const appSchema = softwareApplication(seo, {
    name: site.brandName,
    description:
      'Check whether ChatGPT, Gemini, Perplexity and Google AI Overviews recommend your business, and fix what stops them.',
    path: '/',
    offers: [
      { name: 'Free AI visibility check', price: 0, currency: 'USD', url: '/ai-visibility-checker' },
      ...plans.flatMap((plan) =>
        plan.prices[0] ? [{ name: plan.name, price: Number(plan.prices[0].amount), currency: 'USD', url: `/checkout/${plan.key}` }] : [],
      ),
    ],
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([appSchema]) }} />

      {/* ---------------------------------------------------------------- hero */}
      <Section className="!pt-10 !pb-12 sm:!pt-14">
        <div className="bg-muted/40 rounded-3xl border px-6 py-10 shadow-sm shadow-black/5 sm:px-10 sm:py-12">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <h1 className="balance text-4xl font-semibold tracking-tight sm:text-5xl">
              Free AI visibility checker: does ChatGPT recommend your business?
            </h1>
            <p className="mt-4 text-xl font-medium">
              When AI recommends a business like yours, does it say your name?
            </p>
            <p className="text-muted-foreground mt-3 text-lg">
              Check your visibility across five AI assistants in about a minute. Free, no card.
            </p>
            <div className="mt-7 max-w-lg">
              <UrlCheckForm />
            </div>
            <EngineMarks className="mt-9" />
          </div>

          <div data-reveal className="relative">
            <div className="bg-primary/10 absolute -inset-4 -z-10 rounded-3xl blur-2xl" aria-hidden />
            <Shot
              src={site.branding.hero}
              alt="The dashboard: an AI visibility score, a breakdown by assistant and the score over time"
              priority
              className="h-auto w-full rounded-2xl border shadow-xl shadow-black/10"
            />
            {/* Sits over the violet glow, so it needs more than muted grey to
                clear 4.5:1. */}
            <p className="text-foreground/75 mt-3 text-center text-xs">
              The real dashboard, filled with a sample workspace.
            </p>
            </div>
          </div>
        </div>
      </Section>

      <Partners />

      {/* ------------------------------------------------------- how it works */}
      <Section className="!py-12">
        <SectionHeading title="How the AI visibility check works" />
        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <Card
              key={step.title}
              data-reveal
              data-reveal-delay={index * 80}
              className="shadow-sm shadow-black/5 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <CardHeader>
                <span className="bg-primary/10 text-primary mb-3 flex size-11 items-center justify-center rounded-xl">
                  <step.icon className="size-5" aria-hidden />
                </span>
                <CardTitle className="text-lg">
                  {index + 1}. {step.title}
                </CardTitle>
                <CardDescription>{step.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------ what the report shows */}
      <Section className="!py-12">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div data-reveal>
            <Shot
              src={site.branding.report}
              alt="A report: the questions won and lost, competitors named instead, and the fix list"
              className="h-auto w-full rounded-2xl border shadow-lg shadow-black/10"
            />
          </div>
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">What your report shows</h2>
            <ul className="mt-6 space-y-3">
              {REPORT_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <Sparkles className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 max-w-sm">
              <AnswerIllustration />
            </div>
          </div>
        </div>
      </Section>

      {/* ----------------------------------------------------------- benefits */}
      <Section className="!py-12">
        <SectionHeading title="What you get" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((benefit, index) => (
            <Card
              key={benefit.title}
              data-reveal
              data-reveal-delay={index * 60}
              className="h-full shadow-sm shadow-black/5 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <CardHeader>
                <span className="bg-primary/10 text-primary mb-3 flex size-11 items-center justify-center rounded-xl">
                  <benefit.icon className="size-5" aria-hidden />
                </span>
                <CardTitle className="text-base">{benefit.title}</CardTitle>
                <CardDescription>{benefit.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </Section>

      <Reviews />

      {/* -------------------------------------------------------------- plans */}
      <Section className="!py-12">
        <SectionHeading title="AI SEO plans and pricing" />
        <PricingSection path="/" interval={interval} currency={currency} />
      </Section>

      {/* --------------------------------------------------------- industries */}
      <Section className="!py-12">
        <SectionHeading title="Built for your trade" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {industries.map((industry, index) => (
            <Link
              key={industry.path}
              href={industry.path}
              data-reveal
              data-reveal-delay={index * 50}
              className="hover:border-primary group flex h-full flex-col rounded-xl border p-5 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5"
            >
              <span className="flex items-center justify-between gap-3 font-medium">
                {industry.title}
                <ArrowRight
                  className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
              {industry.summary ? (
                <span className="text-muted-foreground mt-2 line-clamp-2 text-sm">{industry.summary}</span>
              ) : null}
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------------------------------------------------------------- FAQ */}
      <Section className="!py-12">
        <SectionHeading title="Questions people ask" />
        <FaqList items={faqs.length ? faqs : FAQS.slice(0, 4)} />
      </Section>

      {/* ----------------------------------------------------------- CTA band */}
      <Section className="!pt-4 !pb-16">
        <div className="bg-muted/50 rounded-2xl border px-6 py-12 text-center">
          <h2 className="balance text-2xl font-semibold tracking-tight sm:text-3xl">
            See what AI says about you
          </h2>
          <div className="mx-auto mt-6 max-w-lg">
            <UrlCheckForm returnTo="/" anchor={false} buttonLabel="Check my site" />
          </div>
          <Button render={<Link href="/pricing" />} variant="ghost" size="sm" className="mt-4">
            Or see the plans
          </Button>
        </div>
      </Section>
    </>
  );
}
