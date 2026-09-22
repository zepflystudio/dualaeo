import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { getEntitlements, limitOf } from '@/lib/entitlements';
import { billingPortalUrl } from '@/lib/payments/checkout';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { CancelSubscriptionButton } from './cancel-button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Billing' };

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  ACTIVE: 'default',
  TRIALING: 'secondary',
  PAST_DUE: 'destructive',
  CANCELLED: 'secondary',
  INCOMPLETE: 'secondary',
};

export default async function BillingPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const [subscription, payments, invoices, portalUrl] = await Promise.all([
    prisma.subscription.findFirst({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    }),
    prisma.payment.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
    prisma.invoice.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
    billingPortalUrl(workspace.id),
  ]);

  const entitlements = await getEntitlements(workspace.id);
  const amountOf = (key: string, unit: string) => {
    const value = limitOf(entitlements, key);
    return value === null ? `unlimited ${unit}` : `${value} ${unit}`;
  };
  const plan = subscription?.plan ?? (workspace.planId
    ? await prisma.plan.findUnique({ where: { id: workspace.planId } })
    : null);

  return (
    <>
      <PageHeader
        title="Billing"
        description={`${workspace.name} · ${workspace.domain}`}
        actions={
          portalUrl ? (
            <Button render={<a href={portalUrl} target="_blank" rel="noreferrer" />} size="sm">
              Manage payment method
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>{plan?.name ?? 'No plan'}</CardTitle>
                <CardDescription>
                  {plan
                    ? [
                        amountOf('tracked_prompts', 'buyer questions'),
                        amountOf('content_pieces', 'content pieces/month'),
                        amountOf('locations', 'location(s)'),
                      ].join(' · ')
                    : 'Pick a plan to start weekly tracking.'}
                </CardDescription>
              </div>
              {subscription ? (
                <Badge variant={STATUS_VARIANT[subscription.status] ?? 'secondary'}>
                  {subscription.status.replace('_', ' ').toLowerCase()}
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {subscription ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Amount</dt>
                  <dd className="font-medium">
                    {subscription.currency.toUpperCase()} {Number(subscription.amount).toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Current period ends</dt>
                  <dd className="font-medium">
                    {subscription.periodEnd
                      ? subscription.periodEnd.toISOString().slice(0, 10)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Gateway</dt>
                  <dd className="font-medium">{subscription.provider}</dd>
                </div>
                {subscription.graceUntil ? (
                  <div>
                    <dt className="text-muted-foreground">Grace period ends</dt>
                    <dd className="text-destructive font-medium">
                      {subscription.graceUntil.toISOString().slice(0, 10)}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-muted-foreground text-sm">
                This workspace has no active subscription.
              </p>
            )}

            {subscription?.status === 'PAST_DUE' ? (
              <p className="border-destructive/40 bg-destructive/10 rounded-lg border p-3 text-sm">
                Your last payment failed. Update your card to keep scans and publishing running.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button render={<Link href="/pricing" />} variant="outline" size="sm">
                {subscription ? 'Change plan' : 'See plans'}
              </Button>
              {subscription && subscription.status !== 'CANCELLED' ? (
                <CancelSubscriptionButton subscriptionId={subscription.id} />
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Payments</CardTitle>
            <CardDescription>Most recent first.</CardDescription>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="text-muted-foreground text-sm">No payments yet.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">
                      {payment.createdAt.toISOString().slice(0, 10)}
                    </span>
                    <span className="font-medium tabular-nums">
                      {payment.currency.toUpperCase()} {Number(payment.amount).toFixed(2)}
                    </span>
                    <Badge variant={payment.status === 'SUCCEEDED' ? 'default' : 'secondary'}>
                      {payment.status.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {invoices.length > 0 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Number</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>{invoice.createdAt.toISOString().slice(0, 10)}</TableCell>
                    <TableCell className="font-mono text-xs">{invoice.number ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {invoice.currency.toUpperCase()} {Number(invoice.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>{invoice.status.toLowerCase()}</TableCell>
                    <TableCell className="text-right">
                      {invoice.hostedUrl ? (
                        <a
                          href={invoice.hostedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary text-sm underline"
                        >
                          View
                        </a>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
