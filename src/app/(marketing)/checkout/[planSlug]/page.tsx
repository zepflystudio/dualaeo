import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { BRAND } from '@/content/marketing';
import { businessFormOptions } from '@/lib/business-options';
import { prisma } from '@/lib/db';
import { toCurrency, visitorCurrency } from '@/lib/markets';
import { gatewayStatuses, defaultGatewayFor } from '@/lib/payments/gateways';
import {
  formatMoney,
  intervalFor,
  intervalSuffix,
  planFeatureLabels,
  resolvePlanPrice,
} from '@/lib/plans';
import { CheckoutForm } from '../checkout-form';
import { trackEvent } from '@/lib/analytics/events';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Checkout',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ planSlug: string }>;
  searchParams: Promise<{ lead?: string; currency?: string; interval?: string }>;
}) {
  const { planSlug } = await params;
  const { lead: leadId, currency: requestedCurrency, interval: requestedInterval } = await searchParams;

  const plan = await prisma.plan.findFirst({
    where: { key: planSlug, active: true, kind: { not: 'FREE' } },
  });
  if (!plan) notFound();

  const currency = toCurrency(requestedCurrency) ?? (await visitorCurrency());
  const interval = intervalFor(plan, requestedInterval);
  const price = await resolvePlanPrice(plan.id, currency, interval);
  if (!price) notFound();

  const [gateways, preferred, features, options, lead] = await Promise.all([
    gatewayStatuses(),
    defaultGatewayFor(price.currency),
    planFeatureLabels(plan.id),
    businessFormOptions(await headers()),
    leadId
      ? prisma.lead.findUnique({
          where: { id: leadId },
          select: {
            id: true,
            email: true,
            businessName: true,
            domain: true,
            city: true,
            country: true,
            industry: { select: { slug: true } },
          },
        })
      : null,
  ]);

  const isSubscription = plan.kind === 'RECURRING';
  await trackEvent('plan_select', { plan: plan.key, currency: price.currency, value: Number(price.amount) });

  return (
    <Section>
      <div className="mx-auto grid max-w-4xl gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <Badge variant="secondary" className="mb-3">
            {isSubscription ? 'Subscription' : 'One-time'}
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight">{plan.name}</h1>
          <p className="mt-2">
            <span className="text-3xl font-semibold tracking-tight">
              {formatMoney(Number(price.amount), price.currency)}
            </span>
            <span className="text-muted-foreground text-sm">{intervalSuffix(price.interval)}</span>
          </p>
          <p className="text-muted-foreground mt-3 leading-relaxed">{plan.description}</p>

          <ul className="text-muted-foreground mt-6 space-y-2 text-sm">
            {features.map((feature) => (
              <li key={feature}>· {feature}</li>
            ))}
          </ul>

          <p className="text-muted-foreground mt-8 text-xs leading-relaxed">{BRAND.disclaimer}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your details</CardTitle>
            <CardDescription>
              We create your workspace with these, so use the business you want checked.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CheckoutForm
              planKey={plan.key}
              currency={price.currency}
              interval={price.interval}
              priceLabel={`${formatMoney(Number(price.amount), price.currency)}${intervalSuffix(price.interval)}`}
              gateways={gateways}
              preferredGateway={preferred}
              lead={
                lead
                  ? {
                      id: lead.id,
                      email: lead.email,
                      businessName: lead.businessName,
                      domain: lead.domain,
                      city: lead.city,
                      country: lead.country,
                      industrySlug: lead.industry?.slug ?? null,
                    }
                  : null
              }
              {...options}
            />
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
