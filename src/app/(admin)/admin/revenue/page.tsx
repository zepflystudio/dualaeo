import { PageHeader } from '@/components/layout/app-shell';
import { MrrChart } from '@/components/admin/cost-charts';
import { ExportLink } from '@/components/admin/export-link';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getRevenueSummary } from '@/lib/admin/metrics';
import { formatUsd, roundUsd } from '@/lib/cost/pricing';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { refundPaymentAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Revenue' };

/** Collected payments per month for the last 12 months. */
async function collectedByMonth(): Promise<{ key: string; mrrUsd: number }[]> {
  const from = new Date();
  from.setUTCMonth(from.getUTCMonth() - 11, 1);
  from.setUTCHours(0, 0, 0, 0);

  const payments = await prisma.payment.findMany({
    where: { status: 'SUCCEEDED', createdAt: { gte: from } },
    select: { amount: true, createdAt: true },
  });

  const byMonth = new Map<string, number>();
  for (const payment of payments) {
    const key = payment.createdAt.toISOString().slice(0, 7);
    byMonth.set(key, (byMonth.get(key) ?? 0) + Number(payment.amount));
  }

  const out: { key: string; mrrUsd: number }[] = [];
  const cursor = new Date(from);
  for (let index = 0; index < 12; index += 1) {
    const key = cursor.toISOString().slice(0, 7);
    out.push({ key: key.slice(2), mrrUsd: roundUsd(byMonth.get(key) ?? 0) });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return out;
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  SUCCEEDED: 'default',
  PENDING: 'secondary',
  FAILED: 'destructive',
  REFUNDED: 'secondary',
};

export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { notice } = await searchParams;

  const [revenue, chart, byGateway, payments, invoices, failedCount, refundedTotal] =
    await Promise.all([
      getRevenueSummary(),
      collectedByMonth(),
      prisma.payment.groupBy({
        by: ['provider', 'currency', 'status'],
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { workspace: { select: { name: true } } },
      }),
      prisma.invoice.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { workspace: { select: { name: true } } },
      }),
      prisma.payment.count({ where: { status: 'FAILED' } }),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { status: 'REFUNDED' } }),
    ]);

  return (
    <>
      <PageHeader
        title="Revenue"
        description="What was charged, by which gateway, and what failed."
        actions={
          <ExportLink href="/api/admin/export/payments" />
        }
      />
      {notice ? <p className="mb-6 rounded-lg border p-3 text-sm">{notice}</p> : null}

      <StatGrid>
        <StatCard label="MRR" value={formatUsd(revenue.mrrUsd)} hint={`ARR ${formatUsd(revenue.arrUsd)}`} />
        <StatCard label="Active subscriptions" value={String(revenue.activeSubscriptions)} />
        <StatCard
          label="Failed payments"
          value={String(failedCount)}
          tone={failedCount > 0 ? 'bad' : 'default'}
          hint="All time"
        />
        <StatCard
          label="Refunded"
          value={formatUsd(Number(refundedTotal._sum.amount ?? 0))}
          hint="All time"
        />
      </StatGrid>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Collected per month</CardTitle>
          <CardDescription>Successful payments, all gateways.</CardDescription>
        </CardHeader>
        <CardContent>
          <MrrChart points={chart} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">By gateway and currency</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Gateway</TableHead>
                <TableHead>Currency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Payments</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byGateway.map((row) => (
                <TableRow key={`${row.provider}-${row.currency}-${row.status}`}>
                  <TableCell className="font-medium">{row.provider}</TableCell>
                  <TableCell className="uppercase">{row.currency}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[row.status] ?? 'secondary'}>
                      {row.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row._count._all}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Number(row._sum.amount ?? 0).toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
              {byGateway.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground text-center">
                    No payments yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Recent payments</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Workspace</TableHead>
                <TableHead>Gateway</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Refund</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="text-muted-foreground text-xs">
                    {payment.createdAt.toISOString().slice(0, 10)}
                  </TableCell>
                  <TableCell>{payment.workspace?.name ?? payment.email ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground">{payment.provider}</TableCell>
                  <TableCell className="text-muted-foreground">{payment.kind}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {payment.currency.toUpperCase()} {Number(payment.amount).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[payment.status] ?? 'secondary'}>
                      {payment.status.toLowerCase()}
                    </Badge>
                    {Number(payment.refundedAmount) > 0 && payment.status !== 'REFUNDED' ? (
                      <span className="text-muted-foreground block text-xs">
                        {Number(payment.refundedAmount).toFixed(2)} refunded
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {payment.status === 'SUCCEEDED' ? (
                      <form action={refundPaymentAction} className="flex items-center gap-1">
                        <input type="hidden" name="paymentId" value={payment.id} />
                        <input
                          name="amount"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Full"
                          aria-label="Refund amount"
                          className="border-input h-8 w-20 rounded-md border bg-transparent px-2 text-xs"
                        />
                        <input
                          name="reason"
                          required
                          placeholder="Reason"
                          aria-label="Refund reason"
                          className="border-input h-8 w-28 rounded-md border bg-transparent px-2 text-xs"
                        />
                        <button type="submit" className="text-primary text-xs underline">
                          Refund
                        </button>
                      </form>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
              {payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-center">
                    No payments recorded.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {invoices.length > 0 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">Invoices</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Workspace</TableHead>
                  <TableHead>Number</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="text-muted-foreground text-xs">
                      {invoice.createdAt.toISOString().slice(0, 10)}
                    </TableCell>
                    <TableCell>{invoice.workspace?.name ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs">{invoice.number ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {invoice.currency.toUpperCase()} {Number(invoice.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>{invoice.status.toLowerCase()}</TableCell>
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
