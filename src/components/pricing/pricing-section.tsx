import Link from 'next/link';
import { SUPPORTED_CURRENCIES, toCurrency, visitorCurrency, type Currency } from '@/lib/markets';
import { getPricing } from '@/lib/pricing';
import { getSiteSettings } from '@/lib/site-settings';
import { PlanCards } from './plan-cards';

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

  const intervalHref = (value: 'MONTH' | 'YEAR') => `${path}?interval=${value}${requested ? `&currency=${currency}` : ''}`;

  return (
    <div className="space-y-6">
      {showControls ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          {hasAnnual ? (
            <div className="inline-flex rounded-md border p-1" role="group" aria-label="Billing period">
              {(['MONTH', 'YEAR'] as const).map((value) => (
                <Link
                  key={value}
                  href={intervalHref(value)}
                  aria-current={interval === value ? 'true' : undefined}
                  className={`rounded px-3 py-1 ${interval === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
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
                href={`/api/currency?c=${code}&next=${encodeURIComponent(`${path}?interval=${interval}`)}`}
                aria-current={code === currency ? 'true' : undefined}
                className={code === currency ? 'text-foreground font-medium underline' : 'hover:text-foreground'}
              >
                {code}
              </a>
            ))}
          </nav>
        </div>
      ) : null}
      <PlanCards plans={plans} bookingUrl={settings?.bookingUrl || null} leadId={leadId} />
    </div>
  );
}
