import { afterAll, beforeAll, expect, it } from 'vitest';
import { prisma, disconnectPrisma } from '@/lib/db';
import {
  ForbiddenError,
  NotFoundError,
  listAccessibleWorkspaces,
  resolveWorkspaceAccess,
} from '@/lib/workspace';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();

type Fixture = {
  alice: { id: string };
  bob: { id: string };
  staff: { id: string };
  admin: { id: string };
  acme: { id: string };
  globex: { id: string };
};

let fx: Fixture;

describeDb('withWorkspace() tenant isolation', () => {
  beforeAll(async () => {
    const mk = async (email: string, role: 'CLIENT' | 'TEAM' | 'SUPER_ADMIN') =>
      prisma.user.create({ data: { email: `${email}.${suffix}@test.local`, role } });

    const alice = await mk('alice', 'CLIENT');
    const bob = await mk('bob', 'CLIENT');
    const staff = await mk('staff', 'TEAM');
    const admin = await mk('admin', 'SUPER_ADMIN');

    const mkWorkspace = async (name: string, ownerId: string) =>
      prisma.workspace.create({
        data: {
          name: `${name} ${suffix}`,
          domain: `${name}-${suffix}.test.local`,
          city: 'Austin',
          state: 'TX',
          category: 'roofing',
          memberships: { create: { userId: ownerId, role: 'OWNER' } },
        },
      });

    const acme = await mkWorkspace('acme', alice.id);
    const globex = await mkWorkspace('globex', bob.id);

    fx = { alice, bob, staff, admin, acme, globex };
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: [fx.acme.id, fx.globex.id] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [fx.alice.id, fx.bob.id, fx.staff.id, fx.admin.id] } },
    });
    await disconnectPrisma();
  });

  it('lets a member into their own workspace', async () => {
    const ctx = await resolveWorkspaceAccess({ id: fx.alice.id, role: 'CLIENT' }, fx.acme.id);
    expect(ctx.workspace.id).toBe(fx.acme.id);
    expect(ctx.access).toBe('OWNER');
    expect(ctx.isStaff).toBe(false);
  });

  it('refuses a client reading another tenant', async () => {
    await expect(
      resolveWorkspaceAccess({ id: fx.alice.id, role: 'CLIENT' }, fx.globex.id),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      resolveWorkspaceAccess({ id: fx.bob.id, role: 'CLIENT' }, fx.acme.id),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('does not leak existence of unknown workspaces as access', async () => {
    await expect(
      resolveWorkspaceAccess({ id: fx.alice.id, role: 'CLIENT' }, 'does-not-exist'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('allows staff through without a membership row', async () => {
    const team = await resolveWorkspaceAccess({ id: fx.staff.id, role: 'TEAM' }, fx.globex.id);
    expect(team.access).toBe('TEAM');
    expect(team.isStaff).toBe(true);

    const admin = await resolveWorkspaceAccess({ id: fx.admin.id, role: 'SUPER_ADMIN' }, fx.acme.id);
    expect(admin.access).toBe('SUPER_ADMIN');

    const membershipCount = await prisma.membership.count({
      where: { userId: { in: [fx.staff.id, fx.admin.id] } },
    });
    expect(membershipCount).toBe(0);
  });

  it('lists only the workspaces a client belongs to', async () => {
    const forAlice = await listAccessibleWorkspaces({ id: fx.alice.id, role: 'CLIENT' });
    const ids = forAlice.map((w) => w.id);
    expect(ids).toContain(fx.acme.id);
    expect(ids).not.toContain(fx.globex.id);
  });
});

it('module loads without a database', () => {
  expect(typeof resolveWorkspaceAccess).toBe('function');
});
