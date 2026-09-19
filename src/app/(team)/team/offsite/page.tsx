import { PageHeader } from '@/components/layout/app-shell';
import { listQueue, serializeTasks } from '@/lib/team/tasks';
import { requireRole } from '@/lib/session';
import { TaskList } from '../task-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Off-site tasks' };

export default async function OffsitePage() {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const tasks = await listQueue({
    userId: user.id,
    isAdmin: user.role === 'SUPER_ADMIN',
    types: ['OFFSITE', 'CONNECT'],
  });

  return (
    <>
      <PageHeader
        title="Off-site tasks"
        description="Listings, citations and connection work. Tick the checklist as you go."
      />
      <TaskList tasks={serializeTasks(tasks)} empty="No off-site work open right now." />
    </>
  );
}
