import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { prisma } from '@/lib/db';
import { formatMoney } from '@/lib/plans';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Thank you',
  robots: { index: false, follow: false },
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; simulated?: string; link?: string }>;
}) {
  const params = await searchParams;
  const session = params.session
    ? await prisma.checkoutSession.findUnique({ where: { id: params.session } })
    : null;
  const ready = session?.status === 'COMPLETED';
  // Before the webhook lands we say so plainly and refresh — no client JS needed.
  const waiting = Boolean(session) && !ready && session?.status !== 'FAILED';

  return (
    <Section>
      {waiting ? <meta httpEquiv="refresh" content="3" /> : null}
      <div className="mx-auto max-w-xl">
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">
          {waiting ? 'Activating your account…' : session?.status === 'FAILED' ? 'The payment did not go through' : 'You are all set'}
        </h1>

        <Card>
          <CardHeader>
            <CardDescription>
              {session && ready
                ? `We received ${formatMoney(Number(session.amount), session.currency)}. Your workspace is ready.`
                : waiting
                  ? 'Your payment is being confirmed by the payment provider. This page updates by itself.'
                  : session?.status === 'FAILED'
                    ? 'Nothing was charged. You can try again from the pricing page.'
                    : 'Your payment is confirmed. We are setting your workspace up now.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ol className="text-muted-foreground space-y-3 text-sm">
              <li>1. Your first scan starts within a few minutes of activation.</li>
              <li>2. We email you when the results and the fix plan are ready.</li>
              <li>3. Sign in with the email you paid with to watch progress and approve work.</li>
            </ol>

            {params.simulated === '1' ? (
              <p className="text-muted-foreground rounded-lg border p-3 text-xs">
                This was a simulated purchase because no payment gateway is connected. The workspace,
                scan and emails ran for real.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-3">
              {ready && session?.workspaceId ? (
                <Button render={<Link href={`/app/${session.workspaceId}`} />}>Open my dashboard</Button>
              ) : (
                <Button render={<Link href="/app" />}>Open my dashboard</Button>
              )}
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
