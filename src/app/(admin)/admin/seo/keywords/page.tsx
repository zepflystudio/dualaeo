import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { toCsv } from '@/lib/growth/csv';
import { requireRole } from '@/lib/session';
import { importKeywordsAction } from '../../content/content-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Keywords' };

export default async function KeywordsPage() {
  await requireRole(['SUPER_ADMIN']);
  const keywords = await prisma.keyword.findMany({
    orderBy: [{ priority: 'asc' }, { term: 'asc' }],
    take: 500,
    include: { targetPage: { select: { path: true, status: true } } },
  });

  const csv = toCsv(
    keywords.map((keyword) => ({
      keyword: keyword.term,
      cluster: keyword.cluster,
      intent: keyword.intent,
      market: keyword.marketCode,
      est_monthly_volume: keyword.estVolume,
      priority: keyword.priority,
      target_path: keyword.targetPath ?? '',
      gsc_position: keyword.gscPosition ?? '',
      gsc_clicks: keyword.gscClicks ?? '',
    })),
  );

  async function importCsv(formData: FormData) {
    'use server';
    await importKeywordsAction({ csv: String(formData.get('csv') ?? '') });
  }

  const missing = keywords.filter((keyword) => !keyword.targetPageId);

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Keywords with no page are the backlog. Import and export as CSV.
      </TabIntro>

      <div className="mb-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Keyword</TableHead>
                  <TableHead>Cluster</TableHead>
                  <TableHead>Market</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Target page</TableHead>
                  <TableHead className="text-right">GSC pos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keywords.map((keyword) => (
                  <TableRow key={keyword.id}>
                    <TableCell className="font-medium">{keyword.term}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{keyword.cluster}</TableCell>
                    <TableCell className="text-xs">{keyword.marketCode}</TableCell>
                    <TableCell>
                      <Badge variant={keyword.priority.toLowerCase() === 'high' ? 'default' : 'secondary'}>{keyword.priority}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {keyword.targetPage ? (
                        <Link href={keyword.targetPage.path} className="underline-offset-4 hover:underline">
                          {keyword.targetPage.path}
                        </Link>
                      ) : (
                        <span className="text-destructive">no page</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{keyword.gscPosition?.toFixed(1) ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Import CSV</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={importCsv} className="space-y-3">
                <Label htmlFor="csv" className="text-xs">
                  Columns: keyword, cluster, intent, market, est_monthly_volume, priority, target_path
                </Label>
                <Textarea id="csv" name="csv" rows={8} className="font-mono text-xs" required />
                <Button type="submit" size="sm">
                  Import
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Export</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-2 text-xs">{keywords.length} keywords · {missing.length} without a page</p>
              <Textarea readOnly rows={6} className="font-mono text-[11px]" value={csv} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
