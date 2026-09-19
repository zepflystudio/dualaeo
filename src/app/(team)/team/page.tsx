import { PageHeader } from '@/components/layout/app-shell';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function TeamQueuePage() {
  await requireRole(['TEAM', 'SUPER_ADMIN']);
  return (
    <PageHeader title="Team queue" description="Review and off-site work lands here in phase P6." />
  );
}
