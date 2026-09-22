import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { bulkPageAction } from '../../content/content-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SEO pages' };

export default async function SeoPagesPage({ searchParams }: { searchParams: Promise<{ type?: string; status?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { type, status } = await searchParams;

  const [pages, gsc, issues] = await Promise.all([
    prisma.contentPage.findMany({
      where: {
        ...(type ? { type: type as never } : {}),
        ...(status ? { status: status as never } : {}),
      },
      orderBy: [{ type: 'asc' }, { path: 'asc' }],
      take: 400,
      select: {
        id: true,
        type: true,
        path: true,
        status: true,
        indexable: true,
        primaryKeyword: true,
        lintScore: true,
        humanReviewed: true,
        internalLinks: true,
        bodyMd: true,
        updatedAt: true,
      },
    }),
    prisma.gscStat.findMany({ where: { kind: 'page' }, select: { key: true, clicks: true, impressions: true, position: true } }),
    prisma.seoIssue.findMany({ where: { resolvedAt: null, type: 'orphan' }, select: { url: true } }),
  ]);

  const gscByPath = new Map(gsc.map((row) => [row.key.replace(/^https?:\/\/[^/]+/, ''), row]));
  const orphans = new Set(issues.map((issue) => issue.url.replace(/^https?:\/\/[^/]+/, '')));
  const words = (body: string) => body.split(/\s+/).filter(Boolean).length;

  async function bulk(formData: FormData) {
    'use server';
    await bulkPageAction({ ids: formData.getAll('id').map(String), operation: String(formData.get('operation')) });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Every page we publish, with its lint score, review state and Search Console numbers.
      </TabIntro>

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {['', 'PUBLISHED', 'NEEDS_REVIEW', 'DRAFT', 'NOINDEX_DATA_PENDING'].map((value) => (
          <Button
            key={value || 'all'}
            size="sm"
            variant={status === value || (!status && !value) ? 'default' : 'outline'}
            render={<Link href={value ? `/admin/seo/pages?status=${value}` : '/admin/seo/pages'} />}
          >
            {value || 'All'}
          </Button>
        ))}
      </div>

      <form action={bulk}>
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Path</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Keyword</TableHead>
                  <TableHead className="text-right">Words</TableHead>
                  <TableHead className="text-right">Lint</TableHead>
                  <TableHead className="text-right">Clicks</TableHead>
                  <TableHead className="text-right">Pos</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pages.map((page) => {
                  const stats = gscByPath.get(page.path);
                  const links = Array.isArray(page.internalLinks) ? page.internalLinks.length : 0;
                  return (
                    <TableRow key={page.id}>
                      <TableCell>
                        <input type="checkbox" name="id" value={page.id} aria-label={`Select ${page.path}`} />
                      </TableCell>
                      <TableCell className="font-medium">
                        <Link href={`/admin/content/${page.id}`} className="underline-offset-4 hover:underline">
                          {page.path}
                        </Link>
                        {orphans.has(page.path) ? (
                          <Badge variant="destructive" className="ml-2">
                            orphan
                          </Badge>
                        ) : null}
                        {links ? <span className="text-muted-foreground ml-2 text-xs">{links} links out</span> : null}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">{page.type}</TableCell>
                      <TableCell>
                        <Badge variant={page.status === 'PUBLISHED' ? 'default' : 'secondary'}>{page.status}</Badge>
                        {!page.indexable ? <span className="text-muted-foreground ml-1 text-xs">noindex</span> : null}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">{page.primaryKeyword}</TableCell>
                      <TableCell className="text-right tabular-nums">{words(page.bodyMd)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {page.lintScore ?? '—'}
                        {page.humanReviewed ? ' ✓' : ''}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{stats?.clicks ?? '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{stats ? stats.position.toFixed(1) : '—'}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{page.updatedAt.toISOString().slice(0, 10)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ['publish', 'Publish selected'],
            ['noindex', 'Set noindex'],
            ['archive', 'Archive'],
          ].map(([operation, label]) => (
            <Button key={operation} type="submit" name="operation" value={operation} size="sm" variant="outline">
              {label}
            </Button>
          ))}
        </div>
      </form>
    </>
  );
}
