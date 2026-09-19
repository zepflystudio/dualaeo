import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { EngineRow, type EngineRowData } from './engine-row';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Engines' };

export default async function EnginesPage() {
  await requireRole(['SUPER_ADMIN']);

  const [engines, prices] = await Promise.all([
    prisma.engine.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.modelPrice.findMany({
      where: { effectiveTo: null },
      select: { provider: true, model: true },
    }),
  ]);

  const priced = new Set(prices.map((price) => `${price.provider}::${price.model}`));

  const rows: EngineRowData[] = engines.map((engine) => ({
    id: engine.id,
    key: engine.key,
    displayName: engine.displayName,
    provider: engine.provider,
    model: engine.model,
    weight: engine.weight,
    sortOrder: engine.sortOrder,
    enabled: engine.enabled,
    supportsCitations: engine.supportsCitations,
    hasPrice: priced.has(`${engine.provider}::${engine.model}`),
  }));

  return (
    <>
      <PageHeader
        title="Engines"
        description="Weight decides how much each assistant counts towards the visibility score. Disabling one removes it from every scan."
      />
      <Card>
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Engine</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Model</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Citations</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((engine) => (
                <EngineRow key={engine.id} engine={engine} />
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-muted-foreground mt-4 text-xs">
        The provider must have an adapter in <code>src/engines</code> — currently openrouter,
        perplexity and dataforseo. An engine whose provider has no adapter is skipped by scans.
      </p>
    </>
  );
}
