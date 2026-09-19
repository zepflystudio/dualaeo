'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { invalidateAuth } from '@/lib/auth';
import { redactedDiff, writeAuditLog } from '@/lib/audit';
import { getProviderDefinition } from '@/lib/providers';
import { testProviderConnection } from '@/lib/providers/test-connection';
import { recordProviderTest, setProviderConfig } from '@/lib/settings';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string };

const saveSchema = z.object({
  provider: z.string().min(1),
  values: z.record(z.string(), z.string()),
});

export async function saveProviderAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid form submission.' };

  const definition = getProviderDefinition(parsed.data.provider);
  const allowed = new Set(definition.fields.map((field) => field.name));
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.data.values)) {
    if (allowed.has(key)) values[key] = value.trim();
  }

  await setProviderConfig(definition.key, values);

  await writeAuditLog({
    actorId: admin.id,
    action: 'provider.save',
    entity: 'ProviderCredential',
    entityId: definition.key,
    diff: redactedDiff(
      values,
      definition.fields.filter((f) => f.secret).map((f) => f.name),
    ),
  });

  // Google login credentials are read when the auth instance is built.
  if (definition.key === 'google_oauth') invalidateAuth();

  revalidatePath('/admin/integrations');
  return { ok: true, message: `${definition.label} saved.` };
}

const testSchema = z.object({ provider: z.string().min(1) });

export async function testProviderAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const definition = getProviderDefinition(parsed.data.provider);
  const result = await testProviderConnection(definition.key);
  await recordProviderTest(definition.key, result.ok, result.message);

  await writeAuditLog({
    actorId: admin.id,
    action: 'provider.test',
    entity: 'ProviderCredential',
    entityId: definition.key,
    diff: { ok: result.ok, message: result.message },
  });

  revalidatePath('/admin/integrations');
  return result;
}
