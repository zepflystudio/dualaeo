import { PageHeader } from '@/components/layout/app-shell';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PriceTable, type PriceRow } from './price-table';

export const metadata = { title: 'Model prices' };
export const dynamic = 'force-dynamic';

export default async function PricesPage() {
  await requireRole(['SUPER_ADMIN']);

  const [prices, engines] = await Promise.all([
    prisma.modelPrice.findMany({
      where: { effectiveTo: null },
      orderBy: [{ provider: 'asc' }, { model: 'asc' }],
    }),
    prisma.engine.findMany({ select: { provider: true, model: true } }),
  ]);

  const used = new Set(engines.map((engine) => `${engine.provider}::${engine.model}`));

  const rows: PriceRow[] = prices.map((price) => ({
    id: price.id,
    provider: price.provider,
    model: price.model,
    inputPer1M: Number(price.inputPer1M),
    outputPer1M: Number(price.outputPer1M),
    perRequest: Number(price.perRequest),
    per1kRequests: Number(price.per1kRequests),
    effectiveFrom: price.effectiveFrom.toISOString().slice(0, 10),
    usedByEngine: used.has(`${price.provider}::${price.model}`),
  }));

  const missing = engines.filter(
    (engine) => !rows.some((row) => row.provider === engine.provider && row.model === engine.model),
  );

  return (
    <>
      <PageHeader
        title="Model prices"
        description="Every cost row is computed from these rates — nothing is hardcoded in the app."
      />
      {missing.length > 0 ? (
        <div className="border-destructive/40 bg-destructive/10 mb-6 rounded-lg border p-4 text-sm">
          <strong>{missing.length} engine model(s) have no price.</strong> Calls to{' '}
          {missing.map((m) => `${m.provider}/${m.model}`).join(', ')} are currently metered at $0.
        </div>
      ) : null}
      <PriceTable rows={rows} />
    </>
  );
}
