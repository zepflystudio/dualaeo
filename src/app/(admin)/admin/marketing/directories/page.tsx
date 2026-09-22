import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { describeDirectoryAction, saveDirectoryAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Directories' };

const STATUSES = ['NOT_STARTED', 'SUBMITTED', 'LIVE', 'REJECTED'] as const;

export default async function DirectoriesPage() {
  await requireRole(['SUPER_ADMIN']);
  const directories = await prisma.directory.findMany({ orderBy: [{ status: 'asc' }, { name: 'asc' }], take: 200 });
  const live = directories.filter((directory) => directory.status === 'LIVE').length;

  async function save(formData: FormData) {
    'use server';
    await saveDirectoryAction(Object.fromEntries(formData));
  }
  async function describe(formData: FormData) {
    'use server';
    await describeDirectoryAction({ id: String(formData.get('id')) });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Each listing needs its own description. Copy-pasting the same paragraph everywhere is what gets listings rejected.
      </TabIntro>

      <p className="mb-4 text-sm">
        <Badge>{live} / {directories.length} live</Badge>
      </p>

      <div className="space-y-4">
        {directories.map((directory) => (
          <Card key={directory.id}>
            <CardContent className="py-4">
              <form action={save} className="grid gap-3 lg:grid-cols-[1fr_2fr]">
                <input type="hidden" name="id" value={directory.id} />
                <div>
                  <p className="text-sm font-medium">{directory.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {directory.category} · {directory.pricing || 'free'}
                  </p>
                  <a href={directory.url} className="text-xs underline underline-offset-4" target="_blank" rel="noreferrer">
                    {directory.url}
                  </a>
                  <p className="text-muted-foreground mt-1 text-xs">{directory.notes}</p>
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <NativeSelect name="status" defaultValue={directory.status} className="w-40">
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </NativeSelect>
                    <Input name="listingUrl" defaultValue={directory.listingUrl} placeholder="Listing URL" className="flex-1" />
                  </div>
                  <Textarea
                    name="uniqueDescription"
                    rows={3}
                    defaultValue={directory.uniqueDescription}
                    placeholder="Unique description for this listing"
                    className="text-xs"
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">
                      Save
                    </Button>
                  </div>
                </div>
              </form>
              <form action={describe} className="mt-2">
                <input type="hidden" name="id" value={directory.id} />
                <Button type="submit" size="sm" variant="outline">
                  Generate unique description
                </Button>
              </form>
            </CardContent>
          </Card>
        ))}
        {directories.length === 0 ? <p className="text-muted-foreground text-sm">Seed the playbooks to load the directory list.</p> : null}
      </div>
    </>
  );
}
