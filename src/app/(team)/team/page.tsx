import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { formatDuration, listQueue, serializeTasks } from '@/lib/team/tasks';
import { requireRole } from '@/lib/session';
import { TaskList } from './task-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My queue' };

export default async function TeamQueuePage() {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const tasks = await listQueue({ userId: user.id, isAdmin: user.role === 'SUPER_ADMIN' });

  const overdue = tasks.filter((task) => task.overdue).length;
  const loggedToday = tasks.reduce((sum, task) => sum + task.timeSpentSec, 0);

  return (
    <>
      <PageHeader
        title="My queue"
        description="Sorted by overdue, then priority, then due date."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Open tasks', value: String(tasks.length) },
          { label: 'Overdue', value: String(overdue) },
          { label: 'Time logged', value: formatDuration(loggedToday) },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="pb-2">
              <CardDescription>{stat.label}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <TaskList tasks={serializeTasks(tasks)} empty="Nothing in your queue. Nice." />
    </>
  );
}
