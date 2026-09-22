'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendTemplate } from '@/lib/email';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export type SettingsResult = { ok: boolean; message: string };

const inviteSchema = z.object({
  workspaceId: z.string().min(1),
  email: z.email('Enter a valid email address.'),
});

/** Only an OWNER (or staff) may add people to a workspace. */
async function requireOwner(userId: string, role: 'SUPER_ADMIN' | 'TEAM' | 'CLIENT', workspaceId: string) {
  const ctx = await resolveWorkspaceAccess({ id: userId, role }, workspaceId);
  if (!ctx.isStaff && ctx.access !== 'OWNER') {
    throw new Error('Only the workspace owner can change team members.');
  }
  return ctx;
}

export async function inviteMemberAction(input: unknown): Promise<SettingsResult> {
  const user = await requireUser();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid request.' };
  }

  try {
    await requireOwner(user.id, user.role, parsed.data.workspaceId);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Not allowed.' };
  }

  // Team seats are a plan limit, checked here on the server.
  const { limit } = await import('@/lib/entitlements');
  const seats = await limit(parsed.data.workspaceId, 'team_seats');
  const used = await prisma.membership.count({ where: { workspaceId: parsed.data.workspaceId } });
  if (seats !== null && used >= seats) {
    return { ok: false, message: `Your plan includes ${seats} seat${seats === 1 ? '' : 's'}. Upgrade to add more people.` };
  }

  const email = parsed.data.email.toLowerCase().trim();
  const invitee = await prisma.user.upsert({
    where: { email },
    create: { email, role: 'CLIENT' },
    update: {},
  });

  const existing = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: invitee.id, workspaceId: parsed.data.workspaceId } },
  });
  if (existing) return { ok: false, message: 'That person already has access.' };

  await prisma.membership.create({
    data: { userId: invitee.id, workspaceId: parsed.data.workspaceId, role: 'MEMBER' },
  });

  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: parsed.data.workspaceId },
    select: { name: true },
  });

  await sendTemplate({
    to: email,
    template: 'workspace-invite',
    workspaceId: parsed.data.workspaceId,
    payload: {
      invitedBy: user.email,
      workspaceName: workspace.name,
      loginUrl: `${appUrl()}/login`,
    },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'membership.invite',
    entity: 'Workspace',
    entityId: parsed.data.workspaceId,
    diff: { email },
  });

  revalidatePath(`/app/${parsed.data.workspaceId}/settings`);
  return { ok: true, message: `${email} can now sign in.` };
}

const removeSchema = z.object({ membershipId: z.string().min(1) });

export async function removeMemberAction(input: unknown): Promise<SettingsResult> {
  const user = await requireUser();
  const parsed = removeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const membership = await prisma.membership.findUnique({
    where: { id: parsed.data.membershipId },
    include: { user: { select: { email: true } } },
  });
  if (!membership) return { ok: false, message: 'That person is not on this workspace.' };

  try {
    await requireOwner(user.id, user.role, membership.workspaceId);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Not allowed.' };
  }

  if (membership.role === 'OWNER') {
    const owners = await prisma.membership.count({
      where: { workspaceId: membership.workspaceId, role: 'OWNER' },
    });
    if (owners <= 1) return { ok: false, message: 'A workspace needs at least one owner.' };
  }

  await prisma.membership.delete({ where: { id: membership.id } });

  await writeAuditLog({
    actorId: user.id,
    action: 'membership.remove',
    entity: 'Workspace',
    entityId: membership.workspaceId,
    diff: { email: membership.user.email },
  });

  revalidatePath(`/app/${membership.workspaceId}/settings`);
  return { ok: true, message: `${membership.user.email} no longer has access.` };
}

const brandSchema = z.object({
  workspaceId: z.string().min(1),
  brandNames: z.string().trim().max(400),
});

/** Brand aliases decide what counts as a mention, so clients can correct them. */
export async function updateBrandNamesAction(input: unknown): Promise<SettingsResult> {
  const user = await requireUser();
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, parsed.data.workspaceId);

  const names = parsed.data.brandNames
    .split('\n')
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (names.length === 0) return { ok: false, message: 'Keep at least one business name.' };

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { brandNames: names },
  });

  await writeAuditLog({
    actorId: user.id,
    action: 'workspace.brand_names',
    entity: 'Workspace',
    entityId: ctx.workspace.id,
    diff: { brandNames: names },
  });

  revalidatePath(`/app/${ctx.workspace.id}/settings`);
  return { ok: true, message: 'Saved — the next scan uses these names.' };
}
