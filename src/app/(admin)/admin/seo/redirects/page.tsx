import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { deleteRedirectAction, saveRedirectAction } from '../../content/content-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Redirects and IndexNow' };

export default async function RedirectsPage() {
  await requireRole(['SUPER_ADMIN']);
  const [redirects, pings] = await Promise.all([
    prisma.redirect.findMany({ orderBy: { from: 'asc' }, take: 300 }),
    prisma.indexNowPing.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
  ]);

  async function save(formData: FormData) {
    'use server';
    await saveRedirectAction(Object.fromEntries(formData));
  }
  async function remove(formData: FormData) {
    'use server';
    await deleteRedirectAction({ id: String(formData.get('id')) });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Every moved page keeps a 301. Use 410 for pages that should be gone for good.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Redirects ({redirects.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="text-right">Hits</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {redirects.map((redirect) => (
                  <TableRow key={redirect.id}>
                    <TableCell className="font-mono text-xs">{redirect.from}</TableCell>
                    <TableCell className="font-mono text-xs">{redirect.code === 410 ? '—' : redirect.to}</TableCell>
                    <TableCell>
                      <Badge variant={redirect.code === 410 ? 'destructive' : 'secondary'}>{redirect.code}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{redirect.hits}</TableCell>
                    <TableCell className="text-right">
                      <form action={remove}>
                        <input type="hidden" name="id" value={redirect.id} />
                        <Button type="submit" size="sm" variant="ghost">
                          Remove
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Add a redirect</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={save} className="space-y-3">
                <div>
                  <Label htmlFor="from">From</Label>
                  <Input id="from" name="from" placeholder="/old-path" required />
                </div>
                <div>
                  <Label htmlFor="to">To</Label>
                  <Input id="to" name="to" placeholder="/new-path" required defaultValue="/" />
                </div>
                <div>
                  <Label htmlFor="code">Code</Label>
                  <NativeSelect id="code" name="code" defaultValue="301">
                    <option value="301">301 permanent</option>
                    <option value="302">302 temporary</option>
                    <option value="410">410 gone</option>
                  </NativeSelect>
                </div>
                <Button type="submit" size="sm">
                  Save
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">IndexNow log</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs">
                {pings.map((ping) => (
                  <li key={ping.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{ping.sample || `${ping.urls} URLs`}</span>
                    <Badge variant={ping.ok ? 'secondary' : 'destructive'}>{ping.ok ? ping.status ?? 'ok' : ping.error || 'failed'}</Badge>
                  </li>
                ))}
                {pings.length === 0 ? <li className="text-muted-foreground">No pings yet.</li> : null}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
