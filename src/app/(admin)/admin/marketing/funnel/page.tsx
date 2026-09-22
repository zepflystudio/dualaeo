import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { loadFunnel } from '@/lib/marketing/funnel';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Funnel' };

export default async function FunnelPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; medium?: string; campaign?: string; country?: string; from?: string; to?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const filters = await searchParams;
  const funnel = await loadFunnel({
    source: filters.source,
    medium: filters.medium,
    campaign: filters.campaign,
    country: filters.country,
    from: filters.from ? new Date(filters.from) : undefined,
    to: filters.to ? new Date(filters.to) : undefined,
  });

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Built from our own tables, so it works even when analytics cookies are refused.
      </TabIntro>

      <form className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6" action="/admin/marketing/funnel">
        {[
          ['source', 'Source'],
          ['medium', 'Medium'],
          ['campaign', 'Campaign'],
          ['country', 'Country'],
        ].map(([name, label]) => (
          <div key={name}>
            <Label htmlFor={name} className="text-xs">
              {label}
            </Label>
            <Input id={name} name={name} defaultValue={filters[name as keyof typeof filters] ?? ''} />
          </div>
        ))}
        <div>
          <Label htmlFor="from" className="text-xs">
            From
          </Label>
          <Input id="from" name="from" type="date" defaultValue={filters.from ?? ''} />
        </div>
        <div className="flex items-end">
          <Button type="submit" size="sm" variant="outline">
            Filter
          </Button>
        </div>
      </form>

      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Step</TableHead>
                <TableHead className="text-right">Count</TableHead>
                <TableHead className="text-right">Conversion</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {funnel.steps.map((step) => (
                <TableRow key={step.key}>
                  <TableCell className="text-sm">{step.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{step.count}</TableCell>
                  <TableCell className="text-right tabular-nums">{step.rate === null ? '—' : `${(step.rate * 100).toFixed(1)}%`}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="text-sm font-medium">MRR from these leads</TableCell>
                <TableCell className="text-right tabular-nums">${funnel.mrrUsd.toFixed(0)}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {[
          { title: 'By source', rows: funnel.bySource.map((row) => ({ key: row.source, ...row })) },
          { title: 'By landing page', rows: funnel.byLanding.map((row) => ({ key: row.landing, ...row })) },
        ].map((group) => (
          <Card key={group.title}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{group.title}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Key</TableHead>
                    <TableHead className="text-right">Leads</TableHead>
                    <TableHead className="text-right">Customers</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.rows.map((row) => (
                    <TableRow key={row.key}>
                      <TableCell className="text-xs">{row.key}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.leads}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.customers}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
