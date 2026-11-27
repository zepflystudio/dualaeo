import Link from 'next/link';
import { SUPPORTED_CURRENCIES, toCurrency, visitorCurrency, type Currency } from '@/lib/markets';
import { getPricing } from '@/lib/pricing';
import { getSiteSettings } from '@/lib/site-settings';
import { AuditCard, PlanCards } from './plan-cards';

/**
 * Plan cards in the visitor's currency, with a currency switcher and a
 * monthly/yearly toggle that are plain links, so they work without JavaScript.
 */
export async function PricingSection({
  path = '/pricing',
  currency: requested,
  interval: requestedInterval,
  leadId,
  showControls = true,
}: {
  /** Where the switcher sends the visitor back to. */
  path?: string;
  currency?: string | null;
  interval?: string | null;
  leadId?: string | null;
  showControls?: boolean;
}) {
  const currency: Currency = toCurrency(requested) ?? (await visitorCurrency());
  const interval = requestedInterval === 'YEAR' ? 'YEAR' : 'MONTH';
  const [plans, settings] = await Promise.all([
    getPricing({ currency, interval }),
    getSiteSettings().catch(() => null),
  ]);
  const hasAnnual = plans.some((plan) => plan.annualEnabled);

  // Two tracks plus the one-time audit, all still ordered by the database.
  const audit = plans.find((plan) => plan.group === 'AUDIT') ?? null;
  const diy = plans.filter((plan) => plan.group === 'DIY');
  const doneForYou = plans.filter((plan) => plan.group === 'DONE_FOR_YOU');
  const tiers = plans.filter((plan) => plan.group !== 'AUDIT');
  const oneRow = tiers.length <= 3;

  // Both switches are plain links, so the browser navigates. Without the
  // anchor it would land at the top of the page and the visitor would lose the
  // plans they were reading.
  const anchor = '#plans';
  const intervalHref = (value: 'MONTH' | 'YEAR') =>
    `${path}?interval=${value}${requested ? `&currency=${currency}` : ''}${anchor}`;

  return (
    <div id="plans" className="scroll-mt-28 space-y-10">
      {showControls ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          {hasAnnual ? (
            <div className="inline-flex rounded-md border p-1" role="group" aria-label="Billing period">
              {(['MONTH', 'YEAR'] as const).map((value) => (
                <Link
                  key={value}
                  href={intervalHref(value)}
                  aria-current={interval === value ? 'true' : undefined}
                  className={`inline-flex min-h-11 items-center rounded px-3 ${interval === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
                >
                  {value === 'MONTH' ? 'Monthly' : 'Yearly (2 months free)'}
                </Link>
              ))}
            </div>
          ) : (
            <span />
          )}
          <nav aria-label="Currency" className="text-muted-foreground flex flex-wrap items-center gap-2">
            <span>Currency:</span>
            {SUPPORTED_CURRENCIES.map((code) => (
              <a
                key={code}
                href={`/api/currency?c=${code}&next=${encodeURIComponent(`${path}?interval=${interval}${anchor}`)}`}
                aria-current={code === currency ? 'true' : undefined}
                className={`inline-flex min-h-11 items-center px-2 ${code === currency ? 'text-foreground font-medium underline' : 'hover:text-foreground'}`}
              >
                {code}
              </a>
            ))}
          </nav>
        </div>
      ) : null}
      {/* One row while there are three plans or fewer; the two tracks only
          appear when an admin publishes enough plans to need them. */}
      {audit ? <AuditCard plan={audit} currency={currency} interval={interval} leadId={leadId} /> : null}

      {oneRow ? (
        <PlanCards plans={tiers} bookingUrl={settings?.bookingUrl || null} leadId={leadId} />
      ) : (
        <>
          {diy.length > 0 ? (
            <section aria-labelledby="track-diy">
              <h2 id="track-diy" className="mb-1 text-xl font-semibold tracking-tight">
                Do it yourself
              </h2>
              <p className="text-muted-foreground mb-4 text-sm">
                You get the scores, the questions and the fix list. Your team does the work.
              </p>
              <PlanCards plans={diy} bookingUrl={settings?.bookingUrl || null} leadId={leadId} />
            </section>
          ) : null}

          {doneForYou.length > 0 ? (
            <section aria-labelledby="track-dfy">
              <h2 id="track-dfy" className="mb-1 text-xl font-semibold tracking-tight">
                We do it for you
              </h2>
              <p className="text-muted-foreground mb-4 text-sm">
                Autopilot writes the fixes, checks them and publishes them to your site.
              </p>
              <PlanCards plans={doneForYou} bookingUrl={settings?.bookingUrl || null} leadId={leadId} />
            </section>
          ) : null}
        </>
      )}

    </div>
  );
}
