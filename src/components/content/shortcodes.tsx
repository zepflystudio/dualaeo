import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FaqList } from '@/components/marketing/pieces';
import { FreeCheckForm } from '@/components/marketing/free-check-form';
import { PricingSection } from '@/components/pricing/pricing-section';
import { ToolWidget, type ToolParams } from '@/components/tools/tool-widget';
import { countryName } from '@/lib/business';
import { planCtaLabel } from '@/lib/plan-format';
import { prisma } from '@/lib/db';
import type { FaqItem, LoadedPage, PageSummary } from '@/lib/content/pages';
import type { Shortcode } from '@/lib/content/markdown';
import { formatMoney } from '@/lib/plans';
import { locationStats, visibilityIndex } from '@/lib/seo/stats';
import { DATA_GATE } from '@/lib/seo/data-gate';
import { turnstileSiteKey } from '@/lib/turnstile';

export type ShortcodeContext = {
  page: LoadedPage;
  faq: FaqItem[];
  related: PageSummary[];
  params: ToolParams;
  /** ?currency= and ?interval= so the plan cards follow the switcher. */
  pricing?: { currency?: string | null; interval?: string | null; leadId?: string | null };
};

const percent = (value: number) => `${Math.round(value * 100)}%`;

export async function Checker({ page }: { page: LoadedPage }) {
  return (
    <Card className="not-prose my-8">
      <CardHeader>
        <CardTitle>Check what AI assistants say about your business</CardTitle>
        <CardDescription>Three real buyer questions on ChatGPT, Perplexity and Google. Free.</CardDescription>
      </CardHeader>
      <CardContent>
        <FreeCheckForm
          turnstileSiteKey={await turnstileSiteKey()}
          compact
          returnTo={page.path}
          defaults={{ industry: page.industry?.slug, country: page.marketCode, city: page.city }}
        />
      </CardContent>
    </Card>
  );
}

/** Numbers from our own scans only (spec 11.4). Below the gate it says so instead of guessing. */
export async function DataBlock({ page }: { page: LoadedPage }) {
  const stats = await locationStats({
    marketCode: page.marketCode ?? 'US',
    city: page.city,
    industryId: page.industryId,
    days: DATA_GATE.days,
  });
  const place = page.city ?? countryName(page.marketCode ?? 'US');
  if (stats.results < DATA_GATE.minResults) {
    return (
      <aside className="not-prose bg-muted/40 my-8 rounded-lg border p-5 text-sm">
        <p className="font-medium">Data for {place} is still coming in</p>
        <p className="text-muted-foreground mt-1">
          We only publish numbers once we have scanned enough real questions here. Run the free check and your
          answers count toward it.
        </p>
      </aside>
    );
  }
  return (
    <aside className="not-prose my-8 rounded-lg border p-5" aria-label={`AI answer data for ${place}`}>
      <p className="text-muted-foreground text-xs">From our own scans in the last {DATA_GATE.days} days</p>
      <dl className="mt-3 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground text-sm">AI answers analysed</dt>
          <dd className="text-2xl font-semibold tabular-nums">{stats.results}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">Answers that name a business</dt>
          <dd className="text-2xl font-semibold tabular-nums">{percent(stats.shareNamingBusiness)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">Businesses named per answer</dt>
          <dd className="text-2xl font-semibold tabular-nums">{stats.averageBusinessesNamed.toFixed(1)}</dd>
        </div>
      </dl>
      {stats.sourceTypes.length ? (
        <div className="mt-4 text-sm">
          <p className="font-medium">What the answers cite</p>
          <ul className="mt-2 space-y-1">
            {stats.sourceTypes.slice(0, 4).map((source) => (
              <li key={source.type} className="flex justify-between gap-4">
                <span>{source.type}</span>
                <span className="text-muted-foreground tabular-nums">{percent(source.share)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </aside>
  );
}

export async function ReportIndex() {
  const rows = await visibilityIndex();
  if (rows.length === 0) {
    return <p className="not-prose text-muted-foreground my-6 text-sm">The index appears once enough scans have run.</p>;
  }
  return (
    <div className="not-prose my-8 overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="p-3 text-left font-medium">Industry</th>
            <th className="p-3 text-right font-medium">Answers analysed</th>
            <th className="p-3 text-right font-medium">Businesses named per answer</th>
            <th className="p-3 text-left font-medium">Most-cited source type</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.industry}>
              <td className="p-3">{row.industry}</td>
              <td className="p-3 text-right tabular-nums">{row.results}</td>
              <td className="p-3 text-right tabular-nums">{row.averageBusinessesNamed}</td>
              <td className="text-muted-foreground p-3">{row.topSource ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** At most four cards, all the same height, nothing clipped mid-word. */
export function Related({ related }: { related: PageSummary[] }) {
  if (related.length < 1) return null;
  return (
    <nav aria-label="Related pages" className="not-prose my-10">
      <h2 className="mb-4 text-xl font-semibold tracking-tight">Related</h2>
      <ul className="grid items-stretch gap-3 sm:grid-cols-2">
        {related.slice(0, 4).map((item) => (
          <li key={item.path} className="flex">
            <Link href={item.path} className="hover:border-primary flex w-full flex-col rounded-lg border p-4">
              <span className="font-medium wrap-break-word hyphens-none">{item.title}</span>
              {item.summary ? (
                <span className="text-muted-foreground mt-1 block text-sm wrap-break-word hyphens-none">
                  {item.summary}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

async function PlanCta({ planKey, heading }: { planKey: 'audit' | 'starter'; heading: string }) {
  const plan = await prisma.plan.findUnique({
    where: { key: planKey },
    include: { prices: { where: { currency: 'USD', active: true } } },
  });
  if (!plan || !plan.active) return null;
  const price = plan.prices.find((row) => row.interval === (plan.kind === 'ONE_TIME' ? 'ONCE' : 'MONTH'));
  return (
    <Card className="not-prose my-8">
      <CardHeader>
        <CardTitle>{heading}</CardTitle>
        <CardDescription>
          {plan.tagline}
          {price ? ` · ${formatMoney(Number(price.amount), 'USD')}${plan.kind === 'ONE_TIME' ? ' one-time' : ' a month'}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button render={<Link href={`/checkout/${plan.key}`} />}>{planCtaLabel(plan)}</Button>
      </CardContent>
    </Card>
  );
}

export async function ShortcodeView({ code, context }: { code: Shortcode; context: ShortcodeContext }) {
  switch (code.name) {
    case 'checker':
      return <Checker page={context.page} />;
    case 'pricing-table':
      // The pricing page itself gets the currency and billing switchers; other
      // pages show a teaser in the visitor's detected currency.
      return (
        <div className="not-prose my-10">
          <PricingSection
            path={context.page.path}
            currency={context.pricing?.currency}
            interval={context.pricing?.interval}
            leadId={context.pricing?.leadId}
            showControls={context.page.path === '/pricing'}
          />
        </div>
      );
    case 'faq':
      return context.faq.length ? (
        <section className="not-prose my-10" aria-labelledby="faq">
          <h2 id="faq" className="mb-4 text-2xl font-semibold tracking-tight">
            Questions people ask
          </h2>
          <FaqList items={context.faq} />
        </section>
      ) : null;
    case 'industry-stats':
    case 'city-stats':
      return <DataBlock page={context.page} />;
    case 'related':
      return <Related related={context.related} />;
    case 'cta':
      return code.variant === 'audit' ? (
        <PlanCta planKey="audit" heading="Want the full picture first?" />
      ) : (
        <PlanCta planKey="starter" heading="Track it every week and fix it yourself" />
      );
    case 'tool':
      return (
        <div className="not-prose my-8">
          <ToolWidget tool={code.tool} params={context.params} />
        </div>
      );
    case 'report':
      return <ReportIndex />;
  }
}
