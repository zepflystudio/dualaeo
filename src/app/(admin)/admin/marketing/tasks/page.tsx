import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { saveMarketingTaskAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Marketing tasks' };

const COLUMNS = ['TODO', 'DOING', 'DONE', 'SKIPPED'] as const;

export default async function MarketingTasksPage() {
  await requireRole(['SUPER_ADMIN']);
  const tasks = await prisma.marketingTask.findMany({ orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }], take: 300 });

  async function move(formData: FormData) {
    'use server';
    await saveMarketingTaskAction({
      id: String(formData.get('id')),
      title: String(formData.get('title')),
      channel: String(formData.get('channel') ?? ''),
      status: String(formData.get('status')),
    });
  }
  async function create(formData: FormData) {
    'use server';
    await saveMarketingTaskAction(Object.fromEntries(formData));
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        The 90-day plan, seeded from the playbook. Move cards as you work.
      </TabIntro>

      <div className="grid gap-4 lg:grid-cols-4">
        {COLUMNS.map((column) => (
          <Card key={column}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">
                {column}
                <span className="text-muted-foreground ml-2 font-normal">{tasks.filter((task) => task.status === column).length}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tasks
                .filter((task) => task.status === column)
                .map((task) => (
                  <div key={task.id} className="rounded-md border p-2">
                    <p className="text-sm font-medium">{task.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {task.channel}
                      {task.dueDate ? ` · ${task.dueDate.toISOString().slice(0, 10)}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {COLUMNS.filter((target) => target !== column).map((target) => (
                        <form key={target} action={move}>
                          <input type="hidden" name="id" value={task.id} />
                          <input type="hidden" name="title" value={task.title} />
                          <input type="hidden" name="channel" value={task.channel} />
                          <input type="hidden" name="status" value={target} />
                          <Button type="submit" size="xs" variant="ghost">
                            → {target.toLowerCase()}
                          </Button>
                        </form>
                      ))}
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6 max-w-xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add a task</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={create} className="space-y-3">
            <div>
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="channel">Channel</Label>
                <Input id="channel" name="channel" placeholder="LinkedIn" />
              </div>
              <div>
                <Label htmlFor="dueDate">Due</Label>
                <Input id="dueDate" name="dueDate" type="date" />
              </div>
            </div>
            <div>
              <Label htmlFor="status">Status</Label>
              <NativeSelect id="status" name="status" defaultValue="TODO">
                {COLUMNS.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button type="submit" size="sm">
              Add
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
