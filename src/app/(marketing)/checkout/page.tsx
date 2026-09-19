import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { BRAND } from '@/content/marketing';
import { prisma } from '@/lib/db';
import { gatewayStatuses, defaultGatewayFor } from '@/lib/payments/gateways';
import { CheckoutForm } from './checkout-form';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Checkout',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; lead?: string }>;
}) {
  const { plan: planKey, lead: leadId } = await searchParams;

  const plan = await prisma.plan.findFirst({
    where: { key: planKey ?? 'growth', active: true, priceUsd: { gt: 0 } },
  });
  if (!plan) notFound();

  const [gateways, preferred] = await Promise.all([gatewayStatuses(), defaultGatewayFor('usd')]);
  const lead = leadId
    ? await prisma.lead.findUnique({
        where: { id: leadId },
        select: {
          id: true,
          email: true,
          businessName: true,
          domain: true,
          city: true,
          state: true,
          category: true,
        },
      })
    : null;

  const features = Array.isArray(plan.features) ? (plan.features as string[]) : [];
  const isSubscription = plan.interval !== 'ONE_TIME';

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
              ${Number(plan.priceUsd).toLocaleString('en-US')}
            </span>
            <span className="text-muted-foreground text-sm">
              {isSubscription ? (plan.interval === 'YEARLY' ? '/year' : '/month') : ' one-time'}
            </span>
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
              gateways={gateways}
              preferredGateway={preferred}
              priceInr={Number(plan.priceInr)}
              lead={lead}
            />
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
