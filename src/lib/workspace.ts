import { prisma } from './db';
import { getSessionUser, type SessionUser } from './session';
import type { MembershipRole, UserRole } from '@/generated/prisma/enums';
import type { WorkspaceModel } from '@/generated/prisma/models';

/** A workspace row plus its industry label, which every tenant page shows. */
export type Workspace = WorkspaceModel & { industry: { name: string; slug: string } | null };

const WITH_INDUSTRY = { industry: { select: { name: true, slug: true } } } as const;

export class UnauthorizedError extends Error {
  constructor(message = 'You must be signed in.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  constructor(message = 'You do not have access to this workspace.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Not found.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export type WorkspaceActor = { id: string; role: UserRole };

/** How the actor reached this workspace. Staff access is never a membership. */
export type WorkspaceAccessLevel = MembershipRole | 'SUPER_ADMIN' | 'TEAM';

export type WorkspaceContext = {
  workspace: Workspace;
  actor: WorkspaceActor;
  access: WorkspaceAccessLevel;
  /** True for SUPER_ADMIN and for TEAM users, who act on behalf of the client. */
  isStaff: boolean;
};

/**
 * The single gate for tenant data. Throws `ForbiddenError` when the actor has
 * no membership of the workspace and is not staff — every query for tenant
 * rows must go through `withWorkspace()` so this check cannot be skipped.
 */
export async function resolveWorkspaceAccess(
  actor: WorkspaceActor,
  workspaceId: string,
): Promise<WorkspaceContext> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: WITH_INDUSTRY,
  });
  if (!workspace) throw new NotFoundError('Workspace not found.');

  if (actor.role === 'SUPER_ADMIN') {
    return { workspace, actor, access: 'SUPER_ADMIN', isStaff: true };
  }

  if (actor.role === 'TEAM') {
    return { workspace, actor, access: 'TEAM', isStaff: true };
  }

  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: actor.id, workspaceId } },
    select: { role: true },
  });
  if (!membership) throw new ForbiddenError();

  return { workspace, actor, access: membership.role, isStaff: false };
}

/**
 * Runs `fn` against a workspace the signed-in user is allowed to touch.
 *
 *     const assets = await withWorkspace(id, ({ workspace }) =>
 *       prisma.asset.findMany({ where: { workspaceId: workspace.id } }),
 *     );
 */
export async function withWorkspace<T>(
  workspaceId: string,
  fn: (ctx: WorkspaceContext) => Promise<T> | T,
): Promise<T> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError();
  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  return fn(ctx);
}

/** Workspaces the actor may open, newest first. */
export async function listAccessibleWorkspaces(actor: WorkspaceActor): Promise<Workspace[]> {
  if (actor.role === 'SUPER_ADMIN') {
    return prisma.workspace.findMany({ orderBy: { createdAt: 'desc' }, include: WITH_INDUSTRY });
  }
  if (actor.role === 'TEAM') {
    return prisma.workspace.findMany({
      where: { OR: [{ assignedTeamUserId: actor.id }, { assignedTeamUserId: null }] },
      orderBy: { createdAt: 'desc' },
      include: WITH_INDUSTRY,
    });
  }
  return prisma.workspace.findMany({
    where: { memberships: { some: { userId: actor.id } } },
    orderBy: { createdAt: 'desc' },
    include: WITH_INDUSTRY,
  });
}

/** The workspace a client lands on after signing in. */
export async function primaryWorkspaceFor(user: SessionUser): Promise<Workspace | null> {
  const [first] = await listAccessibleWorkspaces({ id: user.id, role: user.role });
  return first ?? null;
}
