'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { requireRole } from '@/lib/session';
import { setSetting, SETTING_KEYS } from '@/lib/settings';

const schema = z.object({
  enabled: z.boolean(),
  promptCount: z.coerce.number().int().min(1).max(10),
  cacheTtlDays: z.coerce.number().int().min(1).max(60),
  engines: z
    .string()
    .transform((value) => value.split(',').map((key) => key.trim()).filter(Boolean))
    .pipe(z.array(z.string().regex(/^[a-z0-9_]+$/)).min(1).max(5)),
});

/** The free-check recipe: every number is an admin setting (spec 12.1). */
export async function saveFreeCheckSettingsAction(formData: FormData): Promise<void> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = schema.safeParse({
    enabled: formData.get('enabled') === 'on',
    promptCount: formData.get('promptCount'),
    cacheTtlDays: formData.get('cacheTtlDays'),
    engines: String(formData.get('engines') ?? ''),
  });
  if (!parsed.success) redirect(`/admin/caps?notice=${encodeURIComponent(parsed.error.issues[0]?.message ?? 'Check the values.')}`);
  await setSetting(SETTING_KEYS.freeCheck, parsed.data);
  await writeAuditLog({ actorId: admin.id, action: 'setting.free_check', entity: 'AppSetting', entityId: SETTING_KEYS.freeCheck, diff: parsed.data });
  revalidatePath('/admin/caps');
  redirect(`/admin/caps?notice=${encodeURIComponent('Free-check settings saved.')}`);
}
