'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { TEAM_HOURLY_RATE_KEY } from '@/lib/admin/metrics';
import { writeAuditLog } from '@/lib/audit';
import { setSetting } from '@/lib/settings';
import { requireRole } from '@/lib/session';

export type AdminActionResult = { ok: boolean; message: string };

const rateSchema = z.object({ rate: z.coerce.number().min(0).max(1000) });

/** Team cost in the margin table is hours × this rate. */
export async function setHourlyRateAction(input: unknown): Promise<AdminActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = rateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Enter a rate between 0 and 1000.' };

  await setSetting(TEAM_HOURLY_RATE_KEY, parsed.data.rate);
  await writeAuditLog({
    actorId: admin.id,
    action: 'settings.hourly_rate',
    entity: 'AppSetting',
    entityId: TEAM_HOURLY_RATE_KEY,
    diff: { rate: parsed.data.rate },
  });

  revalidatePath('/admin/usage');
  return { ok: true, message: `Team rate set to $${parsed.data.rate}/hour.` };
}
