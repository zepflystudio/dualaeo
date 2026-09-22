import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { requireRole } from '@/lib/session';
import { saveUtmLinkAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'UTM links' };

function build(link: { url: string; source: string; medium: string; campaign: string; content: string; term: string }): string {
  const url = new URL(link.url);
  url.searchParams.set('utm_source', link.source);
  url.searchParams.set('utm_medium', link.medium);
  url.searchParams.set('utm_campaign', link.campaign);
  if (link.content) url.searchParams.set('utm_content', link.content);
  if (link.term) url.searchParams.set('utm_term', link.term);
  return url.toString();
}

export default async function UtmPage() {
  await requireRole(['SUPER_ADMIN']);
  const links = await prisma.utmLink.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });

  async function save(formData: FormData) {
    'use server';
    await saveUtmLinkAction(Object.fromEntries(formData));
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Tag every campaign link. First-touch attribution is stored with each lead, so the funnel tab can group by these values.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Link</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {links.map((link) => (
                  <TableRow key={link.id}>
                    <TableCell className="text-sm font-medium">{link.name}</TableCell>
                    <TableCell className="font-mono text-xs break-all">{build(link)}</TableCell>
                  </TableRow>
                ))}
                {links.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-muted-foreground py-6 text-center text-sm">
                      No campaign links yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Build a link</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={save} className="space-y-3">
              <div>
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" required />
              </div>
              <div>
                <Label htmlFor="url">Destination</Label>
                <Input id="url" name="url" type="url" defaultValue={`${appUrl()}/ai-visibility-checker`} required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="source">Source</Label>
                  <Input id="source" name="source" placeholder="linkedin" required />
                </div>
                <div>
                  <Label htmlFor="medium">Medium</Label>
                  <Input id="medium" name="medium" placeholder="social" required />
                </div>
              </div>
              <div>
                <Label htmlFor="campaign">Campaign</Label>
                <Input id="campaign" name="campaign" placeholder="launch" required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="content">Content</Label>
                  <Input id="content" name="content" />
                </div>
                <div>
                  <Label htmlFor="term">Term</Label>
                  <Input id="term" name="term" />
                </div>
              </div>
              <Button type="submit" size="sm">
                Save link
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
