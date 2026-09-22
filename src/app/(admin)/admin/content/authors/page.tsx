import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { SubTabs, TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { saveAuthorAction } from '../content-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Authors' };

export default async function AuthorsPage() {
  await requireRole(['SUPER_ADMIN']);
  const users = await prisma.user.findMany({
    where: { role: { in: ['SUPER_ADMIN', 'TEAM'] } },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, email: true, authorSlug: true, jobTitle: true, bio: true, linkedinUrl: true, _count: { select: { authoredPages: true } } },
  });

  async function save(formData: FormData) {
    'use server';
    await saveAuthorAction(Object.fromEntries(formData));
  }

  return (
    <>
      <PageHeader title="Authors" description="Team profiles for guides and blog posts (E-E-A-T)." />
      <SubTabs
        items={[
          { href: '/admin/content', label: 'Pages' },
          { href: '/admin/content/new', label: 'New page' },
          { href: '/admin/content/authors', label: 'Authors' },
        ]}
        active="/admin/content/authors"
      />
      <TabIntro>
        Guides and blog posts should name a real person. An author slug publishes a profile page at /authors/&lt;slug&gt;.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-2">
        {users.map((user) => (
          <Card key={user.id}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {user.name || user.email}
                <span className="text-muted-foreground ml-2 text-xs font-normal">{user._count.authoredPages} pages</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form action={save} className="space-y-3">
                <input type="hidden" name="userId" value={user.id} />
                <div>
                  <Label htmlFor={`slug-${user.id}`}>Author slug</Label>
                  <Input id={`slug-${user.id}`} name="authorSlug" defaultValue={user.authorSlug ?? ''} placeholder="jane-doe" />
                </div>
                <div>
                  <Label htmlFor={`title-${user.id}`}>Job title</Label>
                  <Input id={`title-${user.id}`} name="jobTitle" defaultValue={user.jobTitle ?? ''} />
                </div>
                <div>
                  <Label htmlFor={`bio-${user.id}`}>Bio</Label>
                  <Textarea id={`bio-${user.id}`} name="bio" rows={3} defaultValue={user.bio ?? ''} />
                </div>
                <div>
                  <Label htmlFor={`li-${user.id}`}>LinkedIn</Label>
                  <Input id={`li-${user.id}`} name="linkedinUrl" defaultValue={user.linkedinUrl ?? ''} />
                </div>
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm">
                    Save
                  </Button>
                  {user.authorSlug ? (
                    <Button size="sm" variant="ghost" render={<Link href={`/authors/${user.authorSlug}`} />}>View profile</Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
