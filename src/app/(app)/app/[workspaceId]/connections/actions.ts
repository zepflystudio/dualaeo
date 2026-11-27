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
  kind: z.enum(['WORDPRESS', 'SHOPIFY', 'GSC', 'GBP', 'WEBFLOW', 'WIX', 'SNIPPET', 'GMAIL', 'OUTLOOK']),
});

export async function disconnectAction(input: unknown): Promise<ConnectionResult> {
  const parsed = disconnectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const { user } = await guard(parsed.data.workspaceId);
  const kind = parsed.data.kind as IntegrationKind;

  if (kind === 'GSC' || kind === 'GBP' || kind === 'GMAIL') {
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

// ───────────────────────────── autopilot platforms (spec 20, A4/A8) ─────────────────────────────

async function sitePublishingAllowed(workspaceId: string): Promise<boolean> {
  const { can } = await import('@/lib/entitlements');
  return (await can(workspaceId, 'wordpress_publish')) || (await can(workspaceId, 'done_for_you'));
}

async function afterConnect(workspaceId: string, label: string): Promise<void> {
  const { logAutopilotEvent } = await import('@/lib/autopilot/events');
  await logAutopilotEvent({ workspaceId, kind: 'platform.connected', title: `${label} connected` });
  const { kickoffAutopilot } = await import('@/lib/autopilot/kickoff');
  await kickoffAutopilot(workspaceId).catch(() => undefined);
}

const webflowSchema = z.object({ workspaceId: z.string().min(1), token: z.string().trim().min(20, 'That token looks too short.').max(400) });

export async function connectWebflowAction(input: unknown): Promise<ConnectionResult> {
  const parsed = webflowSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const { user, ctx } = await guard(parsed.data.workspaceId);
  if (!(await sitePublishingAllowed(parsed.data.workspaceId))) return { ok: false, message: 'Site publishing is not part of this plan.' };
  const { connectWebflow } = await import('@/lib/publishers/webflow');
  const result = await connectWebflow({ workspaceId: parsed.data.workspaceId, token: parsed.data.token, domain: ctx.workspace.domain });
  await writeAuditLog({ actorId: user.id, action: result.ok ? 'integration.connect' : 'integration.connect.failed', entity: 'Integration', entityId: `${parsed.data.workspaceId}:WEBFLOW`, diff: {} });
  if (result.ok) await afterConnect(parsed.data.workspaceId, 'Webflow');
  revalidatePath(`/app/${parsed.data.workspaceId}/connections`);
  return result;
}

const wixSchema = z.object({
  workspaceId: z.string().min(1),
  apiKey: z.string().trim().min(20, 'Paste the API key from your Wix account.').max(2000),
  siteId: z.string().trim().uuid('The site ID is the UUID in your Wix dashboard URL.'),
  memberId: z.string().trim().max(80).optional(),
});

export async function connectWixAction(input: unknown): Promise<ConnectionResult> {
  const parsed = wixSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const { user } = await guard(parsed.data.workspaceId);
  if (!(await sitePublishingAllowed(parsed.data.workspaceId))) return { ok: false, message: 'Site publishing is not part of this plan.' };
  const { connectWix } = await import('@/lib/publishers/wix');
  const result = await connectWix(parsed.data);
  await writeAuditLog({ actorId: user.id, action: result.ok ? 'integration.connect' : 'integration.connect.failed', entity: 'Integration', entityId: `${parsed.data.workspaceId}:WIX`, diff: {} });
  if (result.ok) await afterConnect(parsed.data.workspaceId, 'Wix');
  revalidatePath(`/app/${parsed.data.workspaceId}/connections`);
  return result;
}

const workspaceOnly = z.object({ workspaceId: z.string().min(1) });

/** Looks for the tag on the client's homepage; the tag also marks itself connected on first load. */
export async function verifySnippetAction(input: unknown): Promise<ConnectionResult> {
  const parsed = workspaceOnly.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };
  const { ctx } = await guard(parsed.data.workspaceId);
  const { ensurePublicKey } = await import('@/lib/publishers/snippet');
  const { safeFetchText } = await import('@/lib/fetch/safeFetch');
  const key = await ensurePublicKey(parsed.data.workspaceId);
  const page = await safeFetchText(`https://${ctx.workspace.domain}/`, { cache: false }).catch(() => null);
  const found = Boolean(page?.ok && page.body.includes(`/s/${key}.js`));
  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId: parsed.data.workspaceId, kind: 'SNIPPET' } },
    create: { workspaceId: parsed.data.workspaceId, kind: 'SNIPPET', status: found ? 'CONNECTED' : 'NOT_CONNECTED', lastCheckedAt: new Date() },
    update: { status: found ? 'CONNECTED' : undefined, lastCheckedAt: new Date(), lastError: found ? null : 'The tag was not found on the homepage yet.' },
  });
  if (found) await afterConnect(parsed.data.workspaceId, 'Script tag');
  revalidatePath(`/app/${parsed.data.workspaceId}/connections/snippet`);
  return found
    ? { ok: true, message: 'Found the tag on your homepage. Autopilot can now change this site.' }
    : { ok: false, message: 'We could not see the tag on your homepage yet. Publish the change on your site and try again.' };
}

const settingsSchema = z.object({
  workspaceId: z.string().min(1),
  mode: z.enum(['AUTOPILOT', 'MANUAL']),
  blogPostsPerMonth: z.coerce.number().int().min(0).max(30),
  outreachPerDay: z.coerce.number().int().min(0).max(30),
  refreshAfterDays: z.coerce.number().int().min(60).max(730),
  reviewReplies: z.boolean(),
  technicalFixes: z.boolean(),
  outreach: z.boolean(),
  senderName: z.string().trim().max(120),
});

export async function saveAutopilotSettingsAction(input: unknown): Promise<ConnectionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const { user } = await guard(parsed.data.workspaceId);
  const { workspaceId, mode, ...settings } = parsed.data;
  await prisma.workspace.update({ where: { id: workspaceId }, data: { autopilotMode: mode, autopilotSettings: settings } });
  await writeAuditLog({ actorId: user.id, action: 'autopilot.settings', entity: 'Workspace', entityId: workspaceId, diff: { mode, ...settings } });
  revalidatePath(`/app/${workspaceId}/autopilot`);
  return { ok: true, message: mode === 'AUTOPILOT' ? 'Saved. Autopilot is on.' : 'Saved. Autopilot is paused; drafts now wait for review.' };
}

export async function runAutopilotNowAction(input: unknown): Promise<ConnectionResult> {
  const parsed = workspaceOnly.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };
  await guard(parsed.data.workspaceId);
  const { kickoffAutopilot } = await import('@/lib/autopilot/kickoff');
  await kickoffAutopilot(parsed.data.workspaceId);
  revalidatePath(`/app/${parsed.data.workspaceId}/autopilot`);
  return { ok: true, message: 'Started. The first results show up in the activity feed within the hour.' };
}
