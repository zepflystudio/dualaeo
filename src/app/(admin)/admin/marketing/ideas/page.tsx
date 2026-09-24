import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { deleteIdeaAction, saveIdeaAction, setIdeaStatusAction } from '../social-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Growth ideas' };

const COLUMNS = [
  { status: 'TODO' as const, label: 'To do' },
  { status: 'DOING' as const, label: 'Doing' },
  { status: 'DONE' as const, label: 'Done' },
];

export default async function IdeasPage() {
  await requireRole(['SUPER_ADMIN']);
  const ideas = await prisma.marketingIdea.findMany({
    orderBy: [{ impact: 'desc' }, { createdAt: 'desc' }],
  });

  async function save(formData: FormData) {
    'use server';
    await saveIdeaAction({ ...Object.fromEntries(formData), id: String(formData.get('id') ?? '') || undefined });
  }
  async function move(formData: FormData) {
    'use server';
    await setIdeaStatusAction(String(formData.get('id')), formData.get('status') as 'TODO' | 'DOING' | 'DONE');
  }
  async function remove(formData: FormData) {
    'use server';
    await deleteIdeaAction(String(formData.get('id')));
  }

  return (
    <>
      <PageHeader title="Growth ideas" description="The marketing backlog: page categories, campaigns, experiments." />
      <TabIntro>
        Anything that would bring more of the right people to the site. Ranked by the impact you give
        it, so the top of the To do column is what to pick up next.
      </TabIntro>

      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add an idea</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={save} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value="" />
            <div className="sm:col-span-2">
              <Label htmlFor="title">Idea</Label>
              <Input id="title" name="title" required placeholder="Build /ai-seo-for/veterinarians" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="detail">Detail</Label>
              <Textarea id="detail" name="detail" rows={2} placeholder="Why, and what it needs." />
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              <NativeSelect id="category" name="category" defaultValue="content">
                <option value="content">Content</option>
                <option value="seo">SEO</option>
                <option value="ads">Ads</option>
                <option value="partnerships">Partnerships</option>
                <option value="product">Product</option>
                <option value="general">General</option>
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="impact">Impact (1–5)</Label>
              <Input id="impact" name="impact" type="number" min={1} max={5} defaultValue={3} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">
                Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((column) => {
          const items = ideas.filter((idea) => idea.status === column.status);
          return (
            <Card key={column.status}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {column.label} ({items.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {items.map((idea) => (
                  <div key={idea.id} className="rounded-xl border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{idea.title}</span>
                      <Badge variant="secondary">{idea.impact}</Badge>
                    </div>
                    {idea.detail ? <p className="text-muted-foreground mt-1 text-xs">{idea.detail}</p> : null}
                    <p className="text-muted-foreground mt-1 text-xs">{idea.category}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {COLUMNS.filter((target) => target.status !== idea.status).map((target) => (
                        <form action={move} key={target.status}>
                          <input type="hidden" name="id" value={idea.id} />
                          <input type="hidden" name="status" value={target.status} />
                          <Button type="submit" size="sm" variant="outline">
                            {target.label}
                          </Button>
                        </form>
                      ))}
                      <form action={remove}>
                        <input type="hidden" name="id" value={idea.id} />
                        <Button type="submit" size="sm" variant="ghost">
                          Delete
                        </Button>
                      </form>
                    </div>
                  </div>
                ))}
                {items.length === 0 ? <p className="text-muted-foreground text-sm">Nothing here.</p> : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
