'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { disconnectGoogle, type GoogleKind } from '@/lib/integrations/google';
import { setGbpLocation } from '@/lib/integrations/gbp';
import { saveWordPressCredentials } from '@/lib/integrations/wordpress';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import type { IntegrationKind } from '@/generated/prisma/enums';

export type ConnectionResult = { ok: boolean; message: string };

async function guard(workspaceId: string) {
  const user = await requireUser();
  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  return { user, ctx };
}

const wordpressSchema = z.object({
  workspaceId: z.string().min(1),
  siteUrl: z
    .string()
    .trim()
    .min(4, 'Enter the site URL from the plugin settings.')
    .max(200),
  connectionKey: z.string().trim().min(16, 'That key looks too short.').max(200),
});

/** Saves the key from the plugin settings screen and immediately pings the site. */
export async function connectWordPressAction(input: unknown): Promise<ConnectionResult> {
  const parsed = wordpressSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  }

  const { user } = await guard(parsed.data.workspaceId);
  const { can } = await import('@/lib/entitlements');
  if (!(await can(parsed.data.workspaceId, 'wordpress_publish')) && !(await can(parsed.data.workspaceId, 'done_for_you'))) {
    return { ok: false, message: 'WordPress publishing is included from the Pro plan up.' };
  }

  let result;
  try {
    result = await saveWordPressCredentials(parsed.data);
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not reach that site.',
    };
  }

  await writeAuditLog({
    actorId: user.id,
    action: result.ok ? 'integration.connect' : 'integration.connect.failed',
    entity: 'Integration',
    entityId: `${parsed.data.workspaceId}:WORDPRESS`,
    diff: { siteUrl: parsed.data.siteUrl, ok: result.ok },
  });

  revalidatePath(`/app/${parsed.data.workspaceId}/connections`);
  return { ok: result.ok, message: result.message };
}

const disconnectSchema = z.object({
  workspaceId: z.string().min(1),
  kind: z.enum(['WORDPRESS', 'SHOPIFY', 'GSC', 'GBP']),
});

export async function disconnectAction(input: unknown): Promise<ConnectionResult> {
  const parsed = disconnectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const { user } = await guard(parsed.data.workspaceId);
  const kind = parsed.data.kind as IntegrationKind;

  if (kind === 'GSC' || kind === 'GBP') {
    await disconnectGoogle(parsed.data.workspaceId, kind as GoogleKind);
  } else {
    await prisma.integration.updateMany({
      where: { workspaceId: parsed.data.workspaceId, kind },
      data: {
        status: 'NOT_CONNECTED',
        encryptedCredentials: null,
        meta: {},
        lastError: null,
        lastCheckedAt: new Date(),
      },
    });
  }

  await writeAuditLog({
    actorId: user.id,
    action: 'integration.disconnect',
    entity: 'Integration',
    entityId: `${parsed.data.workspaceId}:${kind}`,
    diff: {},
  });

  revalidatePath(`/app/${parsed.data.workspaceId}/connections`);
  return { ok: true, message: `${kind} disconnected.` };
}

const locationSchema = z.object({
  workspaceId: z.string().min(1),
  locationName: z.string().trim().min(1).max(200),
});

export async function setGbpLocationAction(input: unknown): Promise<ConnectionResult> {
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Pick a location.' };

  const { user } = await guard(parsed.data.workspaceId);
  const { can } = await import('@/lib/entitlements');
  if (!(await can(parsed.data.workspaceId, 'gbp_posts'))) {
    return { ok: false, message: 'Google Business Profile posts are part of the done-for-you plans.' };
  }
  await setGbpLocation(parsed.data.workspaceId, parsed.data.locationName);

  await writeAuditLog({
    actorId: user.id,
    action: 'integration.gbp.location',
    entity: 'Integration',
    entityId: `${parsed.data.workspaceId}:GBP`,
    diff: { locationName: parsed.data.locationName },
  });

  revalidatePath(`/app/${parsed.data.workspaceId}/connections/gbp`);
  return { ok: true, message: 'Location saved — posts go here from now on.' };
}
