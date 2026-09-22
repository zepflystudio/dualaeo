import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { renderMarkdown } from '@/lib/content/markdown';
import { getSetting } from '@/lib/settings';
import { requireRole } from '@/lib/session';
import { saveEditableDocAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SEO playbook' };

export default async function SeoPlaybookPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { edit } = await searchParams;
  const markdown = await getSetting<string>('seo_playbook', '# SEO playbook\n\nSeed the playbooks from the Launch tab.');

  async function save(formData: FormData) {
    'use server';
    await saveEditableDocAction({ key: 'seo_playbook', value: String(formData.get('value') ?? '') });
  }

  return (
    <>
      <TabIntro>The playbook every SEO tab links to. Edit it here; the AI drafts use the writing rules, not this file.</TabIntro>

      <Card>
        <CardContent className="py-6">
          {edit ? (
            <form action={save} className="space-y-3">
              <Textarea name="value" rows={28} defaultValue={markdown} className="font-mono text-xs" />
              <Button type="submit" size="sm">
                Save playbook
              </Button>
            </form>
          ) : (
            <>
              <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: renderMarkdown(markdown) }} />
              <Button size="sm" variant="outline" className="mt-6" render={<Link href="/admin/seo/playbook?edit=1" />}>
                Edit
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
