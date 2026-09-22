'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { writeAuditLog } from '@/lib/audit';
import { consume, EntitlementError } from '@/lib/entitlements';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

const rescanSchema = z.object({ workspaceId: z.string().min(1) });

/** On-demand rescan: a metered plan feature, used up atomically before the job is queued. */
export async function requestRescanAction(formData: FormData): Promise<void> {
  const parsed = rescanSchema.safeParse({ workspaceId: formData.get('workspaceId') });
  if (!parsed.success) redirect('/app');
  const { workspaceId } = parsed.data;

  const user = await requireUser();
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  let notice: string;
  try {
    const { used, limit } = await consume(workspaceId, 'on_demand_rescans', 1);
    await enqueue(QUEUES.weeklyScan, { workspaceId }, { singletonKey: `rescan:${workspaceId}:${Date.now()}` });
    await writeAuditLog({ actorId: user.id, action: 'scan.rescan', entity: 'Workspace', entityId: workspaceId, diff: { used, limit } });
    notice = `Rescan started. ${limit === null ? '' : `${limit - used} left this period.`}`.trim();
  } catch (error) {
    notice = error instanceof EntitlementError ? 'Your plan has no rescans left this period.' : 'Could not start a rescan.';
  }
  redirect(`/app/${workspaceId}?notice=${encodeURIComponent(notice)}`);
}
