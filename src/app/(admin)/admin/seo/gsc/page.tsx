import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { gscSiteUrl, gscSummary } from '@/lib/seo/gsc';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search Console' };

export default async function GscPage() {
  await requireRole(['SUPER_ADMIN']);
  const [summary, siteUrl, recent] = await Promise.all([
    gscSummary(28),
    gscSiteUrl(),
    prisma.contentPage.findMany({
      where: { status: 'PUBLISHED', publishedAt: { gte: new Date(Date.now() - 14 * 86_400_000) } },
      select: { id: true, path: true, publishedAt: true },
      orderBy: { publishedAt: 'desc' },
      take: 20,
    }),
  ]);

  const seen = new Set(summary.topPages.map((page) => page.key.replace(/^https?:\/\/[^/]+/, '')));

  async function sync() {
    'use server';
    await runGrowthJobAction({ queue: 'gsc-sync' });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Clicks, queries and pages from Search Console. Connect it in Integrations to fill this in.
      </TabIntro>

      {!siteUrl ? (
        <Card className="mb-6">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-6">
            <p className="text-sm">Search Console is not connected. Add the property URL and a Google refresh token in Integrations.</p>
            <Button size="sm" render={<Link href="/admin/integrations" />}>Open integrations</Button>
          </CardContent>
        </Card>
      ) : null}

      <StatGrid>
        <StatCard label="Clicks (28 days)" value={String(summary.totals.clicks)} />
        <StatCard label="Impressions" value={String(summary.totals.impressions)} />
        <StatCard label="CTR" value={`${(summary.totals.ctr * 100).toFixed(1)}%`} />
        <StatCard label="Average position" value={summary.totals.position ? summary.totals.position.toFixed(1) : '—'} />
      </StatGrid>

      <div className="my-6">
        <form action={sync}>
          <Button type="submit" size="sm" variant="outline">
            Sync now
          </Button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Top queries</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Query</TableHead>
                  <TableHead className="text-right">Clicks</TableHead>
                  <TableHead className="text-right">Pos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.topQueries.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="text-xs">{row.key}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.clicks}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.position.toFixed(1)}</TableCell>
                  </TableRow>
                ))}
                {summary.topQueries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground py-6 text-center text-sm">
                      No data yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recently published</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {recent.map((page) => (
                <li key={page.id} className="flex items-center justify-between gap-3">
                  <Link href={`/admin/content/${page.id}`} className="underline-offset-4 hover:underline">
                    {page.path}
                  </Link>
                  <span className="text-muted-foreground text-xs">
                    {seen.has(page.path) ? 'seen in GSC' : 'not seen yet — request indexing in GSC'}
                  </span>
                </li>
              ))}
              {recent.length === 0 ? <li className="text-muted-foreground">Nothing published in the last 14 days.</li> : null}
            </ul>
            <p className="text-muted-foreground mt-4 text-xs">
              The API cannot request indexing. Open the URL Inspection tool in Search Console for anything missing.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
