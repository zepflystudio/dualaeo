import Link from 'next/link';
import { Check, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { planCtaLabel } from '@/lib/plan-format';
import type { PricingCard } from '@/lib/pricing';

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}


function suffix(interval: string): string {
  if (interval === 'MONTH') return '/month';
  if (interval === 'YEAR') return '/year';
  return ' one-time';
}

/**
 * Plan cards rendered from the database. Pure: no data loading, no hooks, so
 * the admin editor can render a live preview with unsaved values.
 */
export function PlanCards({
  plans,
  bookingUrl,
  leadId,
  maxFeatures = 5,
  hrefFor,
}: {
  plans: PricingCard[];
  bookingUrl?: string | null;
  leadId?: string | null;
  maxFeatures?: number;
  /** Override the checkout link (the billing page switches plans instead). */
  hrefFor?: (plan: PricingCard) => string | null;
}) {
  // Never more than three across: four or five columns force a horizontal
  // scroll on a laptop and squeeze the copy.
  const columns = plans.length === 1 ? 'lg:grid-cols-1' : plans.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3';
  return (
    <div className={`grid items-stretch gap-6 sm:grid-cols-2 ${columns}`}>
      {plans.map((plan) => {
        const params = new URLSearchParams();
        if (plan.price) {
          params.set('currency', plan.price.currency);
          params.set('interval', plan.price.interval);
        }
        if (leadId) params.set('lead', leadId);
        const checkout = hrefFor ? hrefFor(plan) : `/checkout/${plan.key}?${params.toString()}`;
        const featured = Boolean(plan.badge);

        return (
          <Card
            key={plan.key}
            id={plan.key}
            className={`relative flex h-full flex-col rounded-2xl p-7 transition-all duration-200 hover:-translate-y-0.5${
              featured
                ? ' ring-primary border-primary/0 shadow-lg shadow-black/5 ring-2 order-first sm:order-none'
                : ' shadow-sm shadow-black/5 hover:shadow-md'
            }`}
          >
            <CardHeader className="p-0">
              <div className="flex items-start justify-between gap-3">
                <CardTitle className="text-xl font-semibold">{plan.name}</CardTitle>
                {plan.badge ? (
                  <span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap">
                    {plan.badge}
                  </span>
                ) : null}
              </div>
              {plan.price ? (
                <p className="mt-4">
                  <span className="text-5xl font-bold tracking-tight">
                    {money(plan.price.amount, plan.price.currency)}
                  </span>
                  <span className="text-muted-foreground ml-1 text-base">{suffix(plan.price.interval)}</span>
                  {plan.perMonth !== null ? (
                    <span className="text-muted-foreground mt-1 block text-sm">
                      {money(plan.perMonth, plan.price.currency)} a month, billed yearly
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="text-muted-foreground mt-4 text-sm">Price on request</p>
              )}
              <CardDescription className="mt-4 leading-relaxed">{plan.tagline || plan.description}</CardDescription>
            </CardHeader>

            <CardContent className="mt-6 flex flex-1 flex-col justify-between gap-7 border-t p-0 pt-6">
              <ul className="space-y-3.5">
                {plan.features.slice(0, maxFeatures).map((feature) => (
                  <li key={feature.label} className="flex gap-3 text-sm">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className={feature.highlight ? 'font-medium' : undefined}>{feature.label}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-2">
                {plan.selfServe && plan.price && checkout ? (
                  <Button
                    render={<Link href={checkout} />}
                    size="lg"
                    className={`h-12 w-full rounded-lg font-semibold${
                      featured ? '' : ' bg-primary/10 text-primary hover:bg-primary/15'
                    }`}
                  >
                    {planCtaLabel(plan)}
                  </Button>
                ) : null}
                {plan.bookCall && bookingUrl ? (
                  <Button render={<a href={bookingUrl} rel="noopener" />} variant="ghost" className="w-full">
                    Book a call
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * The one-time audit sits above both tracks as a single wide card: it is the
 * lowest-risk way in, and it is credited against a done-for-you plan.
 */
export function AuditCard({
  plan,
  currency,
  interval,
  leadId,
}: {
  plan: PricingCard;
  currency: string;
  interval: string;
  leadId?: string | null;
}) {
  const params = new URLSearchParams();
  if (plan.price) {
    params.set('currency', plan.price.currency);
    params.set('interval', plan.price.interval);
  } else {
    params.set('currency', currency);
    params.set('interval', interval);
  }
  if (leadId) params.set('lead', leadId);

  return (
    <Card id={plan.key} className="border-primary/40 shadow-sm shadow-black/5">
      <CardHeader>
        <span className="bg-primary/10 text-primary mb-3 flex size-10 items-center justify-center rounded-xl">
          <Wand2 className="size-5" aria-hidden />
        </span>
        <span className="bg-primary/10 text-primary mb-2 w-fit rounded-full px-3 py-1 text-xs font-medium">Start here</span>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <CardTitle className="text-2xl">{plan.name}</CardTitle>
          {plan.price ? (
            <p>
              <span className="text-3xl font-semibold tracking-tight">
                {money(plan.price.amount, plan.price.currency)}
              </span>
              <span className="text-muted-foreground text-sm"> one-time</span>
            </p>
          ) : null}
        </div>
        <CardDescription className="mt-2">{plan.tagline || plan.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <ul className="grid gap-2 sm:grid-cols-2">
          {plan.features.slice(0, 6).map((feature) => (
            <li key={feature.label} className="flex gap-2 text-sm">
              <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
              <span className={feature.highlight ? 'font-medium' : undefined}>{feature.label}</span>
            </li>
          ))}
        </ul>
        <Button render={<Link href={`/checkout/${plan.key}?${params.toString()}`} />} size="lg">
          {planCtaLabel(plan)}
        </Button>
      </CardContent>
    </Card>
  );
}
