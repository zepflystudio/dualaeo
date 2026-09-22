import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction, saveBacklinkAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Backlinks' };

export default async function BacklinksPage() {
  await requireRole(['SUPER_ADMIN']);
  const backlinks = await prisma.backlink.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 300 });
  const live = backlinks.filter((row) => row.status === 'LIVE').length;

  async function save(formData: FormData) {
    'use server';
    await saveBacklinkAction(Object.fromEntries(formData));
  }
  async function verify() {
    'use server';
    await runGrowthJobAction({ queue: 'backlink-verify' });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Links we earned, checked weekly. A lost link is worth a polite email before it is worth a new one.
      </TabIntro>

      <div className="mb-4 flex items-center gap-3">
        <Badge>
          {live} live / {backlinks.length}
        </Badge>
        <form action={verify}>
          <Button type="submit" size="sm" variant="outline">
            Verify now
          </Button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Checked</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {backlinks.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-[320px] truncate text-xs">{row.sourceUrl}</TableCell>
                    <TableCell className="font-mono text-xs">{row.targetPath}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === 'LIVE' ? 'default' : row.status === 'LOST' ? 'destructive' : 'secondary'}>{row.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {row.lastCheckedAt ? row.lastCheckedAt.toISOString().slice(0, 10) : 'never'}
                    </TableCell>
                  </TableRow>
                ))}
                {backlinks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground py-6 text-center text-sm">
                      No backlinks recorded yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Add a backlink</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={save} className="space-y-3">
              <div>
                <Label htmlFor="sourceUrl">Source URL</Label>
                <Input id="sourceUrl" name="sourceUrl" type="url" required />
              </div>
              <div>
                <Label htmlFor="targetPath">Target path</Label>
                <Input id="targetPath" name="targetPath" defaultValue="/" />
              </div>
              <div>
                <Label htmlFor="anchor">Anchor</Label>
                <Input id="anchor" name="anchor" />
              </div>
              <div>
                <Label htmlFor="type">Type</Label>
                <Input id="type" name="type" placeholder="directory, press, partner" />
              </div>
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
