import Link from 'next/link';
import { Check, Gauge, Rocket, Sparkles, Trophy, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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

/** One icon per plan, picked from the plan key so the DB stays in charge. */
const PLAN_ICON: Record<string, typeof Gauge> = {
  starter: Gauge,
  pro: Rocket,
  growth: Sparkles,
  dominate: Trophy,
  audit: Wand2,
};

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
            className={`flex h-full flex-col shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md${featured ? ' border-primary shadow-lg order-first sm:order-none' : ''}`}
          >
            <CardHeader>
              {(() => {
                const Icon = PLAN_ICON[plan.key] ?? Gauge;
                return (
                  <span className="bg-primary/10 text-primary mb-3 flex size-10 items-center justify-center rounded-xl">
                    <Icon className="size-5" aria-hidden />
                  </span>
                );
              })()}
              {plan.badge ? <Badge className="mb-2 w-fit">{plan.badge}</Badge> : null}
              <CardTitle>{plan.name}</CardTitle>
              {plan.price ? (
                <p className="mt-2">
                  <span className="text-3xl font-semibold tracking-tight">
                    {money(plan.price.amount, plan.price.currency)}
                  </span>
                  <span className="text-muted-foreground text-sm">{suffix(plan.price.interval)}</span>
                  {plan.perMonth !== null ? (
                    <span className="text-muted-foreground block text-xs">
                      {money(plan.perMonth, plan.price.currency)} a month, billed yearly
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="text-muted-foreground mt-2 text-sm">Price on request</p>
              )}
              <CardDescription className="mt-2 line-clamp-2">{plan.tagline || plan.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-6">
              <ul className="space-y-2">
                {plan.features.slice(0, maxFeatures).map((feature) => (
                  <li key={feature.label} className="flex gap-2 text-sm">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className={feature.highlight ? 'font-medium' : undefined}>{feature.label}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-2">
                {plan.selfServe && plan.price && checkout ? (
                  <Button render={<Link href={checkout} />} variant={featured ? 'default' : 'outline'} className="w-full">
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
        <Badge className="mb-2 w-fit">Start here</Badge>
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
