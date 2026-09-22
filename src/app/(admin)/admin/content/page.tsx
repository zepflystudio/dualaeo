import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { SubTabs, TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Content' };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { q } = await searchParams;

  const pages = await prisma.contentPage.findMany({
    where: q ? { OR: [{ path: { contains: q, mode: 'insensitive' } }, { title: { contains: q, mode: 'insensitive' } }] } : {},
    orderBy: [{ updatedAt: 'desc' }],
    take: 300,
    select: {
      id: true,
      path: true,
      title: true,
      type: true,
      status: true,
      lintScore: true,
      humanReviewed: true,
      scheduledAt: true,
      updatedAt: true,
      author: { select: { name: true } },
    },
  });

  return (
    <>
      <PageHeader
        title="Content"
        description="Every page on the marketing site, with revisions, lint reports and scheduling."
        actions={
          <Button size="sm" render={<Link href="/admin/content/new" />}>New page</Button>
        }
      />
      <SubTabs
        items={[
          { href: '/admin/content', label: 'Pages' },
          { href: '/admin/content/new', label: 'New page' },
          { href: '/admin/content/authors', label: 'Authors' },
        ]}
        active="/admin/content"
      />
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Edit, lint and publish. Guides, blog posts and alternatives need a human review before they can go live.
      </TabIntro>

      <form className="mb-4 flex gap-2" action="/admin/content">
        <input
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search path or title"
          className="border-input bg-background h-9 w-64 rounded-md border px-3 text-sm"
        />
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
      </form>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Path</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Author</TableHead>
                <TableHead className="text-right">Lint</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.map((page) => (
                <TableRow key={page.id}>
                  <TableCell className="font-medium">
                    <Link href={`/admin/content/${page.id}`} className="underline-offset-4 hover:underline">
                      {page.path}
                    </Link>
                    <span className="text-muted-foreground block text-xs">{page.title}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{page.type}</TableCell>
                  <TableCell>
                    <Badge variant={page.status === 'PUBLISHED' ? 'default' : 'secondary'}>{page.status}</Badge>
                    {page.scheduledAt ? (
                      <span className="text-muted-foreground block text-xs">for {page.scheduledAt.toISOString().slice(0, 10)}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{page.author?.name ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {page.lintScore ?? '—'}
                    {page.humanReviewed ? ' ✓' : ''}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{page.updatedAt.toISOString().slice(0, 10)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
