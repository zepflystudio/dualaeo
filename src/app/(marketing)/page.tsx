import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  FileSearch,
  Gauge,
  ListChecks,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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
    title: 'AI Visibility Checker for Brands: AEO and GEO in One Place',
    description:
      'See what ChatGPT, Gemini, Perplexity, Claude and Google AI Overviews tell buyers about your brand, who they name instead, and what to change. Free check, no card.',
  });
}

/** Facts about the product itself, never about customers or results. */
const FACTS = [
  { value: '5', label: 'AI assistants read' },
  { value: '~1 min', label: 'for the free check' },
  { value: 'Weekly', label: 'fresh readings on paid plans' },
  { value: 'No card', label: 'to see your first report' },
];

const STEPS = [
  {
    icon: Search,
    title: 'We ask what your buyers ask',
    body: 'Real questions for your category and market, put to five assistants the way a customer would type them.',
  },
  {
    icon: Gauge,
    title: 'You see who gets named',
    body: 'Your score, the answers you show up in, and the brands that are recommended in your place.',
  },
  {
    icon: ListChecks,
    title: 'We fix what moves it',
    body: 'Articles, schema, FAQs, titles, alt text and crawler access, published to your site automatically.',
  },
];

const BENEFITS = [
  {
    icon: Bot,
    title: 'Five assistants, one score',
    body: 'ChatGPT, Claude, Gemini, Perplexity and Google AI Overviews, read on a schedule and kept side by side, so you see which one leaves you out.',
    wide: true,
  },
  {
    icon: Users,
    title: 'Competitors, by name',
    body: 'Question by question, the brands AI picks instead of you.',
  },
  {
    icon: FileSearch,
    title: 'Site readiness',
    body: 'Crawler access, schema, llms.txt and headings, checked and fixed.',
  },
  {
    icon: ShieldCheck,
    title: 'Checked before it ships',
    body: 'Every change is fact-checked against your own site automatically, logged in your feed, and never posted on forums for you.',
    wide: true,
  },
];

const REPORT_POINTS = [
  'Your AI visibility score and the trend since the last reading',
  'The questions you win and the ones you lose',
  'Who gets recommended instead of you',
  'A ranked fix list, with the exact schema to add',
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
      sizes="(max-width: 1024px) 100vw, 1100px"
      className={className}
    />
  );
}

/** A browser window around a product shot, so it reads as the real app. */
function BrowserFrame({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="bg-card overflow-hidden rounded-2xl border shadow-2xl shadow-black/10">
      <div className="bg-muted/60 flex items-center gap-2 border-b px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-foreground/15" aria-hidden />
        <span className="size-2.5 rounded-full bg-foreground/15" aria-hidden />
        <span className="size-2.5 rounded-full bg-foreground/15" aria-hidden />
        <span className="bg-background text-muted-foreground ml-3 truncate rounded-md border px-3 py-0.5 text-xs">
          {label}
        </span>
      </div>
      {children}
    </div>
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
  const domain = seo.origin.replace(/^https?:\/\//, '');

  // Organization and WebSite are already on every marketing page (see the
  // layout); this adds the product and its plans, priced from the database.
  const appSchema = softwareApplication(seo, {
    name: site.brandName,
    description:
      'See whether ChatGPT, Gemini, Perplexity, Claude and Google AI Overviews recommend your brand, and fix what stops them.',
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
      <div className="relative isolate overflow-hidden">
        <div className="bg-studio-glow absolute inset-0 -z-10" aria-hidden />
        <div className="bg-studio-grid absolute inset-0 -z-10" aria-hidden />

        <Section className="!pt-16 !pb-10 sm:!pt-24">
          <div className="mx-auto max-w-4xl text-center">
            <p className="bg-card/80 text-foreground/80 mx-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide shadow-sm shadow-black/5">
              <span className="bg-brand-accent size-2 rounded-full" aria-hidden />
              Free AI visibility checker · AEO · GEO
            </p>
            <h1 className="balance mt-7 text-[2.75rem] leading-[1.02] font-bold tracking-[-0.04em] sm:text-6xl md:text-7xl">
              Get your brand <span className="text-brand-gradient">named in AI answers</span>
            </h1>
            <p className="text-muted-foreground balance mx-auto mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
              See what ChatGPT, Gemini, Perplexity, Claude and Google AI Overviews tell buyers about your
              brand, who they recommend instead, and the fixes that change the answer.
            </p>
            <div className="mx-auto mt-9 max-w-xl text-left">
              <UrlCheckForm buttonLabel="Get my free report" />
            </div>
            <p className="text-muted-foreground mt-4 text-sm">Free, no card, about a minute.</p>
            <EngineMarks align="center" className="mt-12" />
          </div>
        </Section>

        <Section className="!pt-4 !pb-16">
          <div data-reveal className="relative mx-auto max-w-6xl">
            <div className="bg-primary/15 absolute -inset-x-10 -top-6 bottom-10 -z-10 rounded-[3rem] blur-3xl" aria-hidden />
            <BrowserFrame label={`app.${domain}`}>
              <Shot
                src={site.branding.hero}
                alt="The dashboard: an AI visibility score, a breakdown by assistant and the score over time"
                priority
                className="h-auto w-full"
              />
            </BrowserFrame>
            <p className="text-foreground/70 mt-4 text-center text-xs">
              The real dashboard, filled with a sample workspace.
            </p>
          </div>
        </Section>
      </div>

      {/* --------------------------------------------------------------- facts */}
      <Section className="!py-6">
        <dl className="bg-card grid grid-cols-2 divide-x divide-y rounded-2xl border shadow-sm shadow-black/5 md:grid-cols-4 md:divide-y-0">
          {FACTS.map((fact) => (
            <div key={fact.label} className="px-6 py-7 text-center">
              <dt className="sr-only">{fact.label}</dt>
              <dd>
                <span className="font-heading block text-3xl font-bold tracking-tight sm:text-4xl">{fact.value}</span>
                <span className="text-muted-foreground mt-1 block text-sm">{fact.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Partners />

      {/* ------------------------------------------------------- how it works */}
      <Section className="!py-20" deferPaint>
        <SectionHeading
          eyebrow="How it works"
          title="Three steps from an AI answer to a fix on your site"
          description="The check takes about a minute. The plan behind it keeps reading the answers every week and tells you what moved."
        />
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              data-reveal
              data-reveal-delay={index * 80}
              className="bg-card group relative flex flex-col rounded-2xl border p-7 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className="bg-ink text-ink-foreground flex size-12 items-center justify-center rounded-xl">
                  <step.icon className="size-5" aria-hidden />
                </span>
                <span className="font-heading text-foreground/10 text-6xl leading-none font-bold" aria-hidden>
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-6 text-xl font-bold">{step.title}</h3>
              <p className="text-muted-foreground mt-2 leading-relaxed">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ------------------------------------------- what the report shows (ink) */}
      <section className="bg-ink text-ink-foreground relative isolate overflow-hidden">
        <div className="bg-studio-grid-ink absolute inset-0 -z-10" aria-hidden />
        <div className="bg-primary/30 absolute -top-40 -left-40 -z-10 size-[30rem] rounded-full blur-3xl" aria-hidden />
        <Section className="!py-20" deferPaint>
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <p className="text-brand-accent text-xs font-semibold tracking-[0.18em] uppercase">The report</p>
              <h2 className="balance mt-3 text-3xl font-bold sm:text-[2.6rem] sm:leading-[1.1]">
                What your AI visibility report shows
              </h2>
              <p className="text-ink-foreground/70 mt-4 text-lg leading-relaxed">
                Every number comes from an answer we stored, so you can open it and read what the assistant
                actually said.
              </p>
              <ul className="mt-8 space-y-4">
                {REPORT_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <span className="bg-brand-accent text-brand-accent-foreground mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                    <span className="text-ink-foreground/90">{point}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/ai-visibility-checker"
                className="text-ink-foreground mt-9 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
              >
                Run the free check <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <div data-reveal>
              <div className="overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/40">
                <Shot
                  src={site.branding.report}
                  alt="A report: the questions won and lost, competitors named instead, and the fix list"
                  className="h-auto w-full"
                />
              </div>
            </div>
          </div>
        </Section>
      </section>

      {/* ----------------------------------------------------------- benefits */}
      <Section className="!py-20" deferPaint>
        <SectionHeading eyebrow="What you get" title="Everything AEO and GEO need, in one workspace" />
        <div className="grid gap-5 md:grid-cols-3">
          {BENEFITS.map((benefit, index) => (
            <div
              key={benefit.title}
              data-reveal
              data-reveal-delay={index * 60}
              className={`bg-card relative overflow-hidden rounded-2xl border p-7 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                benefit.wide ? 'md:col-span-2' : ''
              }`}
            >
              {benefit.wide ? (
                <div className="bg-brand-accent/10 absolute -right-16 -bottom-16 size-56 rounded-full blur-2xl" aria-hidden />
              ) : null}
              <span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl">
                <benefit.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-5 text-lg font-bold">{benefit.title}</h3>
              <p className="text-muted-foreground mt-2 max-w-md leading-relaxed">{benefit.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Reviews />

      {/* -------------------------------------------------------------- plans */}
      <div className="bg-muted/50 border-y">
        <Section className="!py-20" deferPaint>
          <SectionHeading eyebrow="Pricing" title="AI SEO plans and pricing" />
          <PricingSection path="/" interval={interval} currency={currency} />
        </Section>
      </div>

      {/* --------------------------------------------------------- industries */}
      {industries.length > 0 ? (
        <Section className="!py-20" deferPaint>
          <SectionHeading eyebrow="Industries" title="Built for your category" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {industries.map((industry, index) => (
              <Link
                key={industry.path}
                href={industry.path}
                data-reveal
                data-reveal-delay={index * 50}
                className="bg-card hover:border-primary group flex h-full flex-col rounded-2xl border p-6 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5"
              >
                <span className="flex items-center justify-between gap-3 font-semibold">
                  {industry.title}
                  <ArrowUpRight
                    className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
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
      ) : null}

      {/* ---------------------------------------------------------------- FAQ */}
      <Section className="!py-20" deferPaint>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHeading
              eyebrow="FAQ"
              title="Questions people ask"
              description="Straight answers about AEO, GEO and what the check does."
            />
          </div>
          <FaqList items={faqs.length ? faqs : FAQS.slice(0, 4)} />
        </div>
      </Section>

      {/* ----------------------------------------------------------- CTA band */}
      <Section className="!pt-4 !pb-20">
        <div className="bg-ink text-ink-foreground relative isolate overflow-hidden rounded-3xl px-6 py-16 text-center sm:px-12">
          <div className="bg-studio-grid-ink absolute inset-0 -z-10" aria-hidden />
          <div className="bg-brand-accent/30 absolute -right-24 -bottom-32 -z-10 size-96 rounded-full blur-3xl" aria-hidden />
          <div className="bg-primary/40 absolute -top-32 -left-24 -z-10 size-96 rounded-full blur-3xl" aria-hidden />
          <h2 className="balance mx-auto max-w-3xl text-3xl font-bold sm:text-5xl sm:leading-[1.05]">
            See what AI says about your brand
          </h2>
          <p className="text-ink-foreground/70 mx-auto mt-4 max-w-xl text-lg">
            Enter your site. The first report is free and needs no card.
          </p>
          <div className="text-foreground mx-auto mt-8 max-w-xl text-left">
            <UrlCheckForm returnTo="/" anchor={false} buttonLabel="Check my brand" />
          </div>
          <Button
            render={<Link href="/pricing" />}
            variant="ghost"
            size="sm"
            className="text-ink-foreground/80 hover:text-ink-foreground mt-5 hover:bg-white/10"
          >
            Or see the plans
          </Button>
        </div>
      </Section>
    </>
  );
}
