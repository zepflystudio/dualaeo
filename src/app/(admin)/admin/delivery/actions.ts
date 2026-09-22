'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { writeAuditLog } from '@/lib/audit';
import { runDeliveryCheck } from '@/lib/delivery/check';
import { requireRole } from '@/lib/session';

/** Runs the daily delivery-check job now, from the monitor page. */
export async function runDeliveryCheckAction(): Promise<void> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const result = await runDeliveryCheck();
  await writeAuditLog({ actorId: admin.id, action: 'delivery.check', entity: 'DeliveryCheck', entityId: 'all', diff: result });
  revalidatePath('/admin/delivery');
  redirect(`/admin/delivery?notice=${encodeURIComponent(`Checked ${result.checked} workspaces; ${result.flagged} need attention.`)}`);
}
