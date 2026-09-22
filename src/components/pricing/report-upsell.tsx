import { visitorCurrency } from '@/lib/markets';
import { getPricing } from '@/lib/pricing';
import { getSiteSettings } from '@/lib/site-settings';
import { PlanCards } from './plan-cards';

/**
 * Upsell under the free-check report (spec 12.1): self-serve Starter/Pro with
 * one-click checkout, then the done-for-you path (Audit, Growth) with "Book a call".
 */
export async function ReportUpsell({ leadId }: { leadId: string }) {
  const [currency, settings] = await Promise.all([visitorCurrency(), getSiteSettings().catch(() => null)]);
  const plans = await getPricing({ currency, interval: 'MONTH' });
  const diy = plans.filter((plan) => plan.group === 'DIY');
  const doneForYou = plans
    .filter((plan) => plan.group === 'AUDIT' || plan.group === 'DONE_FOR_YOU')
    .slice(0, 2)
    // "Book a call" belongs on every done-for-you card here, whatever the pricing page shows.
    .map((plan) => ({ ...plan, bookCall: true }));

  return (
    <div className="mt-12 space-y-10">
      {diy.length ? (
        <section className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Fix it yourself, with weekly tracking</h2>
          <PlanCards plans={diy} leadId={leadId} maxFeatures={6} />
        </section>
      ) : null}
      {doneForYou.length ? (
        <section className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Or have us do the work</h2>
          <PlanCards plans={doneForYou} leadId={leadId} bookingUrl={settings?.bookingUrl || null} maxFeatures={6} />
        </section>
      ) : null}
    </div>
  );
}
