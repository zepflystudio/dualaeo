import Link from 'next/link';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/marketing/site-chrome';
import { CheckBand } from '@/components/marketing/check-band';
import { ToolWidget, type ToolParams } from '@/components/tools/tool-widget';
import { ToolExplainer } from '@/components/tools/tool-explainer';
import { countryName } from '@/lib/business';
import { prisma } from '@/lib/db';
import { toSegments, variablesOf, type Shortcode } from '@/lib/content/markdown';
import { faqOf, listPublished, relatedPages, type LoadedPage, type PageSummary } from '@/lib/content/pages';
import {
  article,
  breadcrumbs,
  dataset,
  product,
  serializeJsonLd,
  service,
  softwareApplication,
  type Crumb,
  type JsonLd,
  type SiteInfo,
} from '@/lib/seo/jsonld';
import { siteInfo } from '@/lib/seo/site';
import { TOOLS } from '@/lib/tools/registry';
import { PageArt } from '@/components/marketing/page-art';
import type { ContentType } from '@/generated/prisma/enums';
import { Byline } from './byline';
import { Checker, DataBlock, Related, ShortcodeView } from './shortcodes';
import { FaqList } from '@/components/marketing/pieces';

/** Section hubs, for breadcrumbs and hub child lists. */
export const HUBS: Record<string, { name: string; types: ContentType[] }> = {
  '/guides': { name: 'Guides', types: ['GUIDE'] },
  '/tools': { name: 'Free tools', types: ['TOOL'] },
  '/ai-seo-for': { name: 'By industry', types: ['INDUSTRY'] },
  '/ai-seo': { name: 'By location', types: ['COUNTRY', 'CITY'] },
  '/alternatives': { name: 'Alternatives', types: ['ALTERNATIVE'] },
  '/blog': { name: 'Blog', types: ['BLOG'] },
  '/services': { name: 'Services', types: ['SERVICE'] },
  '/reports': { name: 'Reports', types: ['REPORT'] },
};

const humanize = (segment: string) => segment.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Home › hub › (country) › page, from the path. */
export async function crumbsFor(page: { path: string; title: string }): Promise<Crumb[]> {
  const segments = page.path.split('/').filter(Boolean);
  const crumbs: Crumb[] = [{ name: 'Home', path: '/' }];
  let current = '';
  for (const [index, segment] of segments.entries()) {
    current += `/${segment}`;
    if (index === segments.length - 1) {
      crumbs.push({ name: page.title, path: current });
    } else {
      const known = HUBS[current]?.name;
      const row = known ? null : await prisma.contentPage.findUnique({ where: { path: current }, select: { title: true } });
      crumbs.push({ name: known ?? row?.title ?? humanize(segment), path: current });
    }
  }
  return page.path === '/' ? [crumbs[0]] : crumbs;
}

/** Product facts, true on every page that shows them. */
const HERO_PROOF = ['Five AI assistants', 'Re-checked every week', 'Free check, no card'];

async function schemaFor(site: SiteInfo, page: LoadedPage, crumbs: Crumb[]): Promise<JsonLd[]> {
  const out: JsonLd[] = [breadcrumbs(site, crumbs)];
  const description = page.metaDescription || page.summary;
  const place = page.city ?? (page.marketCode ? countryName(page.marketCode).replace(/^the /, '') : null);

  if (page.type === 'HOME' || page.type === 'TOOL' || page.path === '/pricing') {
    const plans = await prisma.plan.findMany({
      where: { active: true, isPublic: true, kind: { not: 'FREE' } },
      orderBy: { sortOrder: 'asc' },
      include: { prices: { where: { currency: 'USD', active: true } } },
    });
    const offers = plans.flatMap((plan) => {
      const price = plan.prices.find((row) => row.interval === (plan.kind === 'ONE_TIME' ? 'ONCE' : 'MONTH'));
      return price ? [{ name: plan.name, price: Number(price.amount), currency: 'USD', url: `/checkout/${plan.key}` }] : [];
    });
    if (page.path === '/pricing') {
      out.push(product(site, { name: `${site.brandName} plans`, description, path: page.path, offers }));
    } else if (page.type === 'TOOL') {
      const tool = TOOLS.find((entry) => entry.path === page.path);
      out.push(softwareApplication(site, { name: tool?.name ?? page.title, description, path: page.path, offers: [{ name: 'Free', price: 0, currency: 'USD', url: page.path }] }));
    } else {
      out.push(softwareApplication(site, { name: site.brandName, description, path: '/', offers: [{ name: 'Free AI visibility check', price: 0, currency: 'USD', url: '/ai-visibility-checker' }, ...offers] }));
    }
  }
  if (page.type === 'SERVICE' || page.type === 'INDUSTRY' || page.type === 'CITY' || page.type === 'INDUSTRY_CITY' || page.type === 'COUNTRY') {
    out.push(
      service(site, {
        name: page.h1 || page.title,
        description,
        path: page.path,
        serviceType: page.primaryKeyword || 'AI search visibility',
        areaServed: place ? [place] : ['United States', 'United Kingdom', 'Canada', 'Australia'],
      }),
    );
  }
  if (page.type === 'GUIDE' || page.type === 'BLOG') {
    out.push(
      article(site, {
        headline: page.h1 || page.title,
        description,
        path: page.path,
        datePublished: page.publishedAt,
        dateModified: page.updatedAt,
        author: page.author ? { name: page.author.name, path: page.author.authorSlug ? `/authors/${page.author.authorSlug}` : null } : null,
      }),
    );
  }
  if (page.type === 'REPORT') {
    out.push(dataset(site, { name: page.h1 || page.title, description, path: page.path, dateModified: page.updatedAt }));
  }
  return out;
}

const DATA_TYPES: ContentType[] = ['CITY', 'INDUSTRY_CITY', 'INDUSTRY', 'COUNTRY'];
const NO_PRICING: ContentType[] = ['LEGAL', 'HUB', 'REPORT', 'CORE'];

function HubChildren({ items }: { items: PageSummary[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="not-prose my-8 grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.path}>
          <Link href={item.path} className="hover:border-primary block h-full rounded-lg border p-4">
            <span className="font-medium">{item.title}</span>
            {item.summary ? <span className="text-muted-foreground mt-1 block text-sm">{item.summary}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The public page template (spec 11.5): breadcrumb, H1 and answer-first lead,
 * the inline checker, body, data block, pricing teaser, FAQ, related links and
 * a second CTA. Anything the body already placed with a shortcode is not repeated.
 */
export async function PageView({
  page,
  params = {},
  afterLead,
  afterBody,
  pricing,
  hideChecker = false,
}: {
  page: LoadedPage;
  params?: ToolParams;
  /** What a functional route puts right under the lead (pricing table, the full checker, a form). */
  afterLead?: React.ReactNode;
  /** What a functional route puts after the body, before related links (a comparison table). */
  afterBody?: React.ReactNode;
  /** Currency and interval from the query string, for the plan cards. */
  pricing?: { currency?: string | null; interval?: string | null; leadId?: string | null };
  hideChecker?: boolean;
}) {
  const site = await siteInfo();
  const crumbs = await crumbsFor(page);
  const faq = faqOf(page.faq);
  const [related, hubChildren, schema] = await Promise.all([
    relatedPages(page),
    page.type === 'HUB' && HUBS[page.path] ? listPublished(HUBS[page.path].types) : Promise.resolve([]),
    schemaFor(site, page, crumbs),
  ]);
  const segments = toSegments(page.bodyMd, variablesOf(site));
  const used = new Set(segments.flatMap((segment) => (segment.kind === 'shortcode' ? [segment.code.name] : [])));
  const context = { page, faq, related, params, pricing };
  const isArticle = page.type === 'GUIDE' || page.type === 'BLOG';
  const toolKey = TOOLS.find((entry) => entry.path === page.path)?.key ?? null;
  const [lead, ...rest] = segments;

  // A page's summary is derived from its first paragraph, so printing it above
  // the body shows the same words twice — the second time in full. Print it
  // only when someone wrote a summary that is not the opening line.
  const shape = (value: string) =>
    value
      .replace(/<[^>]*>/g, ' ')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 60);
  const leadShape = lead?.kind === 'html' ? shape(lead.html) : '';
  const summaryIsIntro = Boolean(page.summary.trim()) && leadShape.startsWith(shape(page.summary));
  // When the summary is just the opening paragraph cut short, the hero takes
  // the paragraph itself and the body starts after it: one copy, and a hero
  // that is not a headline floating over white space.
  const heroLeadHtml = summaryIsIntro && lead?.kind === 'html' ? lead.html : null;

  const heroTool = page.type === 'TOOL' && toolKey ? toolKey : null;
  const showPricing = !NO_PRICING.includes(page.type) || used.has('pricing-table');
  // /pricing and anything else written around the plans leads with them.
  const pricingFirst = showPricing && (page.path === '/pricing' || used.has('pricing-table'));

  const renderSegment = (segment: (typeof segments)[number], index: number) => {
    if (segment.kind === 'html') return <div key={index} dangerouslySetInnerHTML={{ __html: segment.html }} />;
    // The hero already shows the tool; the copy's own block would repeat it.
    if (heroTool && segment.code.name === 'tool') return null;
    // The plans render once, after the article, at the page's own width.
    if (segment.code.name === 'pricing-table') return null;
    if (wideHero && segment.code.name === 'checker') return null;
    return <ShortcodeView key={index} code={segment.code as Shortcode} context={context} />;
  };

  // Guides and blog posts stay a single reading column. Everything people land
  // on to buy — tools, services, industries, locations — opens on a two-column
  // hero with the point on the left and a picture of it on the right.
  const wideHero = !isArticle && page.type !== 'LEGAL' && page.type !== 'HUB';

  const body = (
    <Section>
      {wideHero ? (
        <div className="bg-muted/40 mb-10 rounded-3xl border px-6 py-10 shadow-sm shadow-black/5 sm:px-10 sm:py-12">
          <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            {crumbs.length > 1 ? (
              <nav aria-label="Breadcrumb" className="text-muted-foreground mb-5 text-sm">
                <ol className="flex flex-wrap gap-1">
                  {crumbs.map((crumb, index) => (
                    <li key={crumb.path} className="flex items-center gap-1">
                      {index > 0 ? <span aria-hidden>›</span> : null}
                      {index === crumbs.length - 1 ? (
                        <span aria-current="page">{crumb.name}</span>
                      ) : (
                        <Link href={crumb.path} className="inline-flex min-h-11 items-center hover:underline">
                          {crumb.name}
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {page.type === 'TOOL' ? (
              <p className="bg-primary/10 text-primary mb-4 inline-flex rounded-full px-3 py-1 text-xs font-medium">
                Free tool
              </p>
            ) : null}
            <h1 className="balance text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              {page.h1 || page.title}
            </h1>
            {heroLeadHtml ? (
              <div
                className="prose prose-neutral dark:prose-invert text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed"
                dangerouslySetInnerHTML={{ __html: heroLeadHtml }}
              />
            ) : page.summary ? (
              <p className="text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed">{page.summary}</p>
            ) : null}

            {page.type === 'TOOL' ? null : (
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button render={<Link href="#free-check" />} size="lg" className="active:translate-y-px">
                  Run the free check
                </Button>
                <Button
                  render={<Link href={page.path === '/pricing' ? '#plans' : '/pricing'} />}
                  size="lg"
                  variant="outline"
                >
                  See plans
                </Button>
              </div>
            )}

            <ul className="text-muted-foreground mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {HERO_PROOF.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="text-primary size-4 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          {/* A tool puts the tool itself where the picture would go — people
              came to run it, not to look at a drawing of it. Below lg the hero
              stacks, so either one sits under the words rather than vanishing. */}
          {heroTool ? (
            <div className="bg-primary/5 w-full rounded-3xl p-3 sm:p-4">
              <div className="bg-background rounded-2xl border p-5 shadow-sm shadow-black/5 sm:p-6">
                <ToolWidget tool={heroTool} params={params} showFreeCheckCta={false} />
              </div>
            </div>
          ) : (
            <div data-reveal className="text-primary mx-auto w-full max-w-md lg:max-w-none">
              <PageArt type={page.type} />
            </div>
          )}
          </div>
        </div>
      ) : null}

      {/* Straight after the hero: the plans on a pricing page, the check
          everywhere else. Both are what the visitor came for; neither should
          wait until the end of the copy. */}
      {wideHero && pricingFirst ? (
        <div className="mb-16">
          <ShortcodeView code={{ name: 'pricing-table' }} context={context} />
        </div>
      ) : null}
      {wideHero && !pricingFirst ? (
        <div className="mb-14">
          <CheckBand defaults={{ country: page.marketCode, city: page.city }} />
        </div>
      ) : null}

      <article className="mx-auto max-w-3xl">
        {!wideHero && crumbs.length > 1 ? (
          <nav aria-label="Breadcrumb" className="text-muted-foreground mb-6 text-sm">
            <ol className="flex flex-wrap gap-1">
              {crumbs.map((crumb, index) => (
                <li key={crumb.path} className="flex items-center gap-1">
                  {index > 0 ? <span aria-hidden>›</span> : null}
                  {index === crumbs.length - 1 ? (
                    <span aria-current="page">{crumb.name}</span>
                  ) : (
                    <Link href={crumb.path} className="inline-flex min-h-11 items-center hover:underline">
                      {crumb.name}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        {wideHero ? null : (
          <h1 className="balance text-3xl font-semibold tracking-tight sm:text-4xl">{page.h1 || page.title}</h1>
        )}
        {isArticle ? (
          <Byline
            author={page.author?.name}
            authorPath={page.author?.authorSlug ? `/authors/${page.author.authorSlug}` : null}
            publishedAt={page.publishedAt}
            updatedAt={page.updatedAt}
          />
        ) : null}

        <div className="prose prose-neutral dark:prose-invert mt-6 max-w-none">
          {lead && !heroLeadHtml ? renderSegment(lead, 0) : null}
          {page.type === 'TOOL' && toolKey && !used.has('tool') && !wideHero ? (
            <div className="not-prose my-8">
              <ToolWidget tool={toolKey} params={params} />
            </div>
          ) : null}
          {afterLead ? <div className="not-prose my-8">{afterLead}</div> : null}
          {!wideHero && !hideChecker && !used.has('checker') && page.type !== 'LEGAL' && page.type !== 'HUB' ? (
            <Checker page={page} />
          ) : null}
          {rest.map((segment, index) => renderSegment(segment, index + 1))}
          <HubChildren items={hubChildren} />
          {DATA_TYPES.includes(page.type) && !used.has('city-stats') && !used.has('industry-stats') ? <DataBlock page={page} /> : null}

          {faq.length && !used.has('faq') ? (
            <section className="not-prose my-10" aria-labelledby="faq">
              <h2 id="faq" className="mb-4 text-2xl font-semibold tracking-tight">
                Questions people ask
              </h2>
              <FaqList items={faq} />
            </section>
          ) : null}
          {afterBody ? <div className="not-prose my-10">{afterBody}</div> : null}
          {!used.has('related') ? <Related related={related} /> : null}
        </div>

        {/* Exactly one closing CTA. A page whose whole job is the checker does
            not get a block below it pointing back at itself. */}
        {!wideHero && page.type !== 'LEGAL' && !used.has('cta') && page.path !== '/ai-visibility-checker' ? (
          <div className="mt-12">
            <CheckBand defaults={{ country: page.marketCode, city: page.city }} />
          </div>
        ) : null}
      </article>

      {showPricing && !pricingFirst && !heroTool ? (
        <div className="mt-16">
          <ShortcodeView code={{ name: 'pricing-table' }} context={context} />
        </div>
      ) : null}

      {/* A pricing page closes on the check instead of opening on it. */}
      {wideHero && pricingFirst ? (
        <div className="mt-16">
          <CheckBand defaults={{ country: page.marketCode, city: page.city }} />
        </div>
      ) : null}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
    </Section>
  );

  // A tool page gets its own furniture under the widget: how it works, what it
  // looks at, and the four other tools.
  if (page.type === 'TOOL' && toolKey) {
    return (
      <>
        {body}
        <ToolExplainer toolKey={toolKey} />
        {showPricing ? (
          <Section className="!pt-0">
            <ShortcodeView code={{ name: 'pricing-table' }} context={context} />
          </Section>
        ) : null}
      </>
    );
  }
  return body;
}
