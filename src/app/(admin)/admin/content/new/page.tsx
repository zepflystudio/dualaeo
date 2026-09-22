import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { SubTabs, TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { templateFor } from '@/lib/content/templates';
import { requireRole } from '@/lib/session';
import { savePageAction } from '../content-actions';
import type { ContentType } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New page' };

const TYPES: ContentType[] = [
  'GUIDE',
  'BLOG',
  'INDUSTRY',
  'INDUSTRY_CITY',
  'CITY',
  'COUNTRY',
  'ALTERNATIVE',
  'SERVICE',
  'TOOL',
  'CORE',
  'REPORT',
  'HUB',
  'LEGAL',
];

export default async function NewContentPage() {
  await requireRole(['SUPER_ADMIN']);

  async function create(formData: FormData) {
    'use server';
    const type = String(formData.get('type')) as ContentType;
    const result = await savePageAction({
      type,
      path: String(formData.get('path')),
      title: String(formData.get('title')),
      h1: String(formData.get('title')),
      primaryKeyword: String(formData.get('primaryKeyword') ?? ''),
      bodyMd: templateFor(type),
      indexable: false,
      humanReviewed: false,
      note: 'Created from the wizard',
    });
    const data = result.data as { id?: string } | undefined;
    if (result.ok && data?.id) redirect(`/admin/content/${data.id}`);
  }

  return (
    <>
      <PageHeader title="New page" description="Pick a type; the wizard fills in the outline from the page briefs." />
      <SubTabs
        items={[
          { href: '/admin/content', label: 'Pages' },
          { href: '/admin/content/new', label: 'New page' },
          { href: '/admin/content/authors', label: 'Authors' },
        ]}
        active="/admin/content/new"
      />
      <TabIntro>New pages start as drafts with noindex on. Write, lint, review, then publish.</TabIntro>

      <Card className="max-w-xl">
        <CardContent className="py-6">
          <form action={create} className="space-y-4">
            <div>
              <Label htmlFor="type">Type</Label>
              <NativeSelect id="type" name="type" defaultValue="GUIDE">
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required />
            </div>
            <div>
              <Label htmlFor="path">Path</Label>
              <Input id="path" name="path" placeholder="/guides/example" required />
            </div>
            <div>
              <Label htmlFor="primaryKeyword">Primary keyword</Label>
              <Input id="primaryKeyword" name="primaryKeyword" />
            </div>
            <Button type="submit">Create draft</Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
