import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { MARKET_NOTES, outboundSettings } from '@/lib/marketing/prospects';
import { requireRole } from '@/lib/session';
import { exportProspectsAction, importProspectsAction, saveOutboundSettingsAction, scanProspectAction, suppressProspectAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Prospects' };

export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ csv?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { csv: showCsv } = await searchParams;

  const [prospects, settings, suppressions] = await Promise.all([
    prisma.prospect.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
    outboundSettings(),
    prisma.suppression.count(),
  ]);

  let exported = '';
  if (showCsv) {
    const result = await exportProspectsAction();
    exported = typeof result.data === 'string' ? result.data : '';
  }

  async function importCsv(formData: FormData) {
    'use server';
    await importProspectsAction({ csv: String(formData.get('csv') ?? ''), source: String(formData.get('source') ?? 'import') });
  }
  async function scan(formData: FormData) {
    'use server';
    await scanProspectAction({ id: String(formData.get('id')) });
  }
  async function suppressOne(formData: FormData) {
    'use server';
    await suppressProspectAction({ email: String(formData.get('email')), reason: 'manual' });
  }
  async function saveMarkets(formData: FormData) {
    'use server';
    const markets = Object.fromEntries(['US', 'GB', 'CA', 'AU'].map((market) => [market, formData.get(market) === 'on']));
    await saveOutboundSettingsAction({ markets, note: String(formData.get('note') ?? '') });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Import prospects, run one cheap scan each, then export a CSV for your own email tool. This product never sends cold email.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Prospects ({prospects.length}) <span className="text-muted-foreground text-xs font-normal">· {suppressions} suppressed</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Business</TableHead>
                  <TableHead>Where</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {prospects.map((prospect) => (
                  <TableRow key={prospect.id}>
                    <TableCell>
                      <span className="text-sm font-medium">{prospect.business}</span>
                      <span className="text-muted-foreground block text-xs">{prospect.email}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {prospect.city ? `${prospect.city}, ` : ''}
                      {prospect.country} · {prospect.industry}
                    </TableCell>
                    <TableCell>
                      <Badge variant={prospect.status === 'SUPPRESSED' ? 'destructive' : 'secondary'}>{prospect.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <form action={scan}>
                          <input type="hidden" name="id" value={prospect.id} />
                          <Button type="submit" size="xs" variant="ghost" disabled={prospect.status !== 'NEW'}>
                            Light scan
                          </Button>
                        </form>
                        <form action={suppressOne}>
                          <input type="hidden" name="email" value={prospect.email} />
                          <Button type="submit" size="xs" variant="ghost">
                            Suppress
                          </Button>
                        </form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {prospects.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground py-6 text-center text-sm">
                      No prospects imported yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Import</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={importCsv} className="space-y-3">
                <Label htmlFor="csv" className="text-xs">
                  Columns: business, website, industry, city, country, email, source
                </Label>
                <Textarea id="csv" name="csv" rows={6} className="font-mono text-xs" required />
                <Input name="source" placeholder="source label" />
                <Button type="submit" size="sm">
                  Import
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Markets</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={saveMarkets} className="space-y-3">
                {Object.entries(MARKET_NOTES).map(([market, note]) => (
                  <label key={market} className="block text-xs">
                    <span className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name={market} defaultChecked={settings.markets[market] ?? false} /> {market}
                    </span>
                    <span className="text-muted-foreground">{note}</span>
                  </label>
                ))}
                <Textarea name="note" rows={2} defaultValue={settings.note} className="text-xs" />
                <Button type="submit" size="sm">
                  Save
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Export</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button size="sm" variant="outline" render={<Link href="/admin/marketing/prospects?csv=1" />}>
                Generate CSV
              </Button>
              {exported ? <Textarea readOnly rows={8} className="font-mono text-[11px]" value={exported} /> : null}
              <p className="text-muted-foreground text-xs">
                Only markets you enabled are exported, and suppressed addresses are never included.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
