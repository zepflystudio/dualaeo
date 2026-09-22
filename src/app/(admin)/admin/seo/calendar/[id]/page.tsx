import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { estimateBriefCost } from '@/lib/seo/brief';
import { requireRole } from '@/lib/session';
import { briefCalendarItemAction, deleteCalendarItemAction, saveCalendarItemAction } from '../../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Calendar item' };

const STATUSES = ['IDEA', 'BRIEFED', 'DRAFTING', 'REVIEW', 'SCHEDULED', 'PUBLISHED'] as const;

export default async function CalendarItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { id } = await params;
  const item = await prisma.contentCalendarItem.findUnique({ where: { id }, include: { page: { select: { id: true, path: true, status: true, lintScore: true } } } });
  if (!item) notFound();

  const estimate = await estimateBriefCost();

  async function save(formData: FormData) {
    'use server';
    await saveCalendarItemAction({ ...Object.fromEntries(formData), id });
  }
  async function brief() {
    'use server';
    await briefCalendarItemAction({ itemId: id, draft: false });
  }
  async function briefAndDraft() {
    'use server';
    await briefCalendarItemAction({ itemId: id, draft: true });
  }
  async function remove() {
    'use server';
    await deleteCalendarItemAction({ id });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {item.title} <Badge className="ml-2">{item.status}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form action={save} className="space-y-3">
            <div>
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" defaultValue={item.title} required />
            </div>
            <div>
              <Label htmlFor="path">Path</Label>
              <Input id="path" name="path" defaultValue={item.path} required />
            </div>
            <input type="hidden" name="type" value={item.type} />
            <div>
              <Label htmlFor="primaryKeyword">Primary keyword</Label>
              <Input id="primaryKeyword" name="primaryKeyword" defaultValue={item.primaryKeyword} />
            </div>
            <div>
              <Label htmlFor="angle">Angle</Label>
              <Textarea id="angle" name="angle" rows={3} defaultValue={item.angle} />
            </div>
            <div>
              <Label htmlFor="dueDate">Due date</Label>
              <Input id="dueDate" name="dueDate" type="date" defaultValue={item.dueDate ? item.dueDate.toISOString().slice(0, 10) : ''} />
            </div>
            <div>
              <Label htmlFor="status">Status</Label>
              <NativeSelect id="status" name="status" defaultValue={item.status}>
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm">
                Save
              </Button>
            </div>
          </form>

          <form action={remove} className="mt-4">
            <Button type="submit" size="sm" variant="ghost" className="text-destructive">
              Delete item
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Research and draft</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-muted-foreground text-xs">
              Estimated cost: about ${estimate.costUsd.toFixed(3)} · sources: {estimate.sources.join(', ')}. Every call is metered and capped.
            </p>
            <div className="flex flex-wrap gap-2">
              <form action={brief}>
                <Button type="submit" size="sm" variant="outline">
                  Research &amp; brief
                </Button>
              </form>
              <form action={briefAndDraft}>
                <Button type="submit" size="sm">
                  Brief + draft with AI
                </Button>
              </form>
            </div>
            <p className="text-muted-foreground text-xs">
              Drafts are saved as NEEDS_REVIEW and linted. Guides, blog posts and alternatives cannot go live until a person reviews them.
            </p>
            {item.page ? (
              <p className="text-sm">
                Draft page:{' '}
                <Link href={`/admin/content/${item.page.id}`} className="underline underline-offset-4">
                  {item.page.path}
                </Link>{' '}
                <span className="text-muted-foreground text-xs">
                  {item.page.status} · lint {item.page.lintScore ?? '—'}
                </span>
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Brief</CardTitle>
          </CardHeader>
          <CardContent>
            {item.briefMd ? (
              <pre className="bg-muted max-h-[480px] overflow-auto rounded-md p-3 text-xs whitespace-pre-wrap">{item.briefMd}</pre>
            ) : (
              <p className="text-muted-foreground text-sm">No brief yet. Run Research &amp; brief.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
