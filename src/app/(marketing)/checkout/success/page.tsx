import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Thank you',
  robots: { index: false, follow: false },
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; workspace?: string; simulated?: string; session_id?: string }>;
}) {
  const params = await searchParams;

  const payment = params.ref
    ? await prisma.payment.findFirst({
        where: { providerId: params.ref },
        include: { workspace: { select: { name: true } } },
      })
    : null;

  return (
    <Section>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">You are all set</h1>

        <Card>
          <CardHeader>
            <CardDescription>
              {payment
                ? `We received ${payment.currency.toUpperCase()} ${Number(payment.amount).toFixed(2)} for ${payment.workspace?.name ?? 'your workspace'}.`
                : 'Your payment is confirmed. We are setting your workspace up now.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ol className="text-muted-foreground space-y-3 text-sm">
              <li>1. Your first scan is already queued — it usually finishes within the hour.</li>
              <li>2. We email you the moment the results and the plan are ready.</li>
              <li>3. Sign in any time to watch progress and approve work.</li>
            </ol>

            {params.simulated === '1' ? (
              <p className="text-muted-foreground rounded-lg border p-3 text-xs">
                This was a simulated purchase because no payment gateway is connected. Everything
                else — workspace, scan, emails — ran for real.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <Button render={<Link href="/app" />}>Open my dashboard</Button>
              <Button render={<Link href="/login" />} variant="outline">
                Sign in
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
