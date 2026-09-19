import { PageHeader } from '@/components/layout/app-shell';
import { listQueue, serializeTasks } from '@/lib/team/tasks';
import { requireRole } from '@/lib/session';
import { TaskList } from '../task-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Issues' };

export default async function IssuesPage() {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const tasks = await listQueue({
    userId: user.id,
    isAdmin: user.role === 'SUPER_ADMIN',
    types: ['ISSUE', 'SUPPORT'],
  });

  return (
    <>
      <PageHeader
        title="Issues"
        description="Raised automatically by failed publishes, disconnected integrations and scan errors."
      />
      <TaskList tasks={serializeTasks(tasks)} empty="No open issues." />
    </>
  );
}
