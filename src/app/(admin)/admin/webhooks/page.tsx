import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { ReplayButton } from './replay-button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Webhooks' };

export default async function WebhooksPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; failed?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const { provider, failed } = await searchParams;

  const where = {
    ...(provider === 'stripe' || provider === 'razorpay' ? { provider } : {}),
    ...(failed === '1' ? { error: { not: null } } : {}),
  };

  const [events, total, failedCount, unprocessed] = await Promise.all([
    prisma.webhookEvent.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.webhookEvent.count(),
    prisma.webhookEvent.count({ where: { error: { not: null } } }),
    prisma.webhookEvent.count({ where: { processedAt: null } }),
  ]);

  const filters = [
    { href: '/admin/webhooks', label: 'All', active: !provider && failed !== '1' },
    { href: '/admin/webhooks?provider=stripe', label: 'Stripe', active: provider === 'stripe' },
    { href: '/admin/webhooks?provider=razorpay', label: 'Razorpay', active: provider === 'razorpay' },
    { href: '/admin/webhooks?failed=1', label: 'Failed only', active: failed === '1' },
  ];

  return (
    <>
      <PageHeader
        title="Webhooks"
        description="Every delivery is recorded before it is handled, which is what makes replays safe."
      />

      <StatGrid>
        <StatCard label="Events" value={String(total)} />
        <StatCard
          label="Failed"
          value={String(failedCount)}
          tone={failedCount > 0 ? 'bad' : 'good'}
        />
        <StatCard label="Unprocessed" value={String(unprocessed)} />
        <StatCard label="Endpoints" value="2" hint="/api/webhooks/stripe · /api/webhooks/razorpay" />
      </StatGrid>

      <div className="mt-6 mb-4 flex flex-wrap gap-2">
        {filters.map((filter) => (
          <Button
            key={filter.href}
            size="sm"
            variant={filter.active ? 'default' : 'outline'}
            render={<Link href={filter.href} />}
          >
            {filter.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Event id</TableHead>
                <TableHead>Result</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="text-muted-foreground text-xs">
                    {event.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                  </TableCell>
                  <TableCell className="font-medium">{event.provider}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{event.type}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {event.eventId.slice(0, 24)}
                    {event.eventId.length > 24 ? '…' : ''}
                  </TableCell>
                  <TableCell>
                    {event.error ? (
                      <>
                        <Badge variant="destructive">error</Badge>
                        <span className="text-muted-foreground ml-2 text-xs">{event.error}</span>
                      </>
                    ) : event.processedAt ? (
                      <Badge>processed</Badge>
                    ) : (
                      <Badge variant="secondary">pending</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <ReplayButton webhookEventId={event.id} />
                  </TableCell>
                </TableRow>
              ))}
              {events.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground text-center">
                    No webhook deliveries recorded.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
