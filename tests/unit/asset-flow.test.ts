import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { stopBoss } from '@/jobs/boss';
import { publishAsset } from '@/lib/assets/publish';
import {
  ALLOWED_TRANSITIONS,
  AssetTransitionForbidden,
  InvalidAssetTransition,
  canActorTransition,
  canTransition,
  transitionAsset,
} from '@/lib/assets/transition';
import { autoApproveUnlocked } from '@/lib/dashboard/queries';
import { disconnectPrisma, prisma } from '@/lib/db';
import { diffLines, diffStats } from '@/lib/team/diff';
import { effectiveSeconds, formatDuration, listQueue, readChecklist } from '@/lib/team/tasks';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();

let workspaceId: string;
let teamUserId: string;
let otherTeamUserId: string;
let clientUserId: string;
let otherWorkspaceId: string;

async function makeAsset(title: string) {
  return prisma.asset.create({
    data: {
      workspaceId,
      type: 'SCHEMA',
      title,
      content: '{"@context":"https://schema.org","@type":"LocalBusiness","name":"Test"}',
      status: 'DRAFT',
      createdBy: 'system',
    },
  });
}

describe('asset state machine (pure)', () => {
  it('only allows the documented moves', () => {
    expect(canTransition('DRAFT', 'TEAM_APPROVED')).toBe(true);
    expect(canTransition('TEAM_APPROVED', 'CLIENT_APPROVED')).toBe(true);
    expect(canTransition('CLIENT_APPROVED', 'PUBLISHED')).toBe(true);
    expect(canTransition('CLIENT_APPROVED', 'FAILED')).toBe(true);

    // The client cannot be skipped, and nothing jumps straight to live.
    expect(canTransition('DRAFT', 'CLIENT_APPROVED')).toBe(false);
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransition('TEAM_APPROVED', 'PUBLISHED')).toBe(false);
  });

  it('gates each move by actor role', () => {
    expect(canActorTransition('TEAM_APPROVED', 'TEAM')).toBe(true);
    expect(canActorTransition('TEAM_APPROVED', 'CLIENT')).toBe(false);
    expect(canActorTransition('CLIENT_APPROVED', 'CLIENT')).toBe(true);
    expect(canActorTransition('CLIENT_APPROVED', 'TEAM')).toBe(false);
    expect(canActorTransition('PUBLISHED', 'system')).toBe(true);
    expect(canActorTransition('PUBLISHED', 'TEAM')).toBe(false);
  });

  it('has a rule for every status', () => {
    const statuses = Object.keys(ALLOWED_TRANSITIONS);
    expect(statuses).toHaveLength(6);
    for (const targets of Object.values(ALLOWED_TRANSITIONS)) {
      for (const target of targets) expect(statuses).toContain(target);
    }
  });
});

describe('review diff', () => {
  it('marks added and removed lines', () => {
    const lines = diffLines('one\ntwo\nthree', 'one\ntwo point five\nthree');
    expect(diffStats(lines)).toEqual({ added: 1, removed: 1 });
    expect(lines.filter((line) => line.kind === 'same')).toHaveLength(2);
  });

  it('is empty when nothing changed', () => {
    expect(diffStats(diffLines('same text', 'same text'))).toEqual({ added: 0, removed: 0 });
  });

  it('handles a pure insert and a pure delete', () => {
    expect(diffStats(diffLines('a', 'a\nb'))).toEqual({ added: 1, removed: 0 });
    expect(diffStats(diffLines('a\nb', 'a'))).toEqual({ added: 0, removed: 1 });
  });
});

describe('team task helpers', () => {
  it('reads a checklist and ignores malformed entries', () => {
    expect(readChecklist([{ label: 'ok', done: true }, { nope: 1 }, 'bad'])).toEqual([
      { label: 'ok', done: true },
    ]);
    expect(readChecklist(null)).toEqual([]);
  });

  it('adds the running timer to the stored seconds', () => {
    const startedAgo = new Date(Date.now() - 65_000);
    expect(effectiveSeconds({ timeSpentSec: 100, runningSince: null })).toBe(100);
    expect(effectiveSeconds({ timeSpentSec: 100, runningSince: startedAgo })).toBeGreaterThanOrEqual(
      164,
    );
  });

  it('formats durations for the queue', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(600)).toBe('10m');
    expect(formatDuration(3900)).toBe('1h 5m');
  });
});

describe('auto-approve unlock', () => {
  it('unlocks only after 90 days', () => {
    const now = new Date('2026-09-19T00:00:00Z');
    expect(autoApproveUnlocked(new Date('2026-09-01T00:00:00Z'), now)).toBe(false);
    expect(autoApproveUnlocked(new Date('2026-06-01T00:00:00Z'), now)).toBe(true);
  });
});

describeDb('draft → team approve → client approve → published', () => {
  beforeAll(async () => {
    const team = await prisma.user.create({
      data: { email: `flow-team-${suffix}@test.local`, role: 'TEAM' },
    });
    const otherTeam = await prisma.user.create({
      data: { email: `flow-team2-${suffix}@test.local`, role: 'TEAM' },
    });
    const client = await prisma.user.create({
      data: { email: `flow-client-${suffix}@test.local`, role: 'CLIENT' },
    });
    teamUserId = team.id;
    otherTeamUserId = otherTeam.id;
    clientUserId = client.id;

    const workspace = await prisma.workspace.create({
      data: {
        name: `Flow Roofing ${suffix}`,
        domain: `flow-${suffix}.test.local`,
        city: 'Austin',
        region: 'TX',
        status: 'ACTIVE',
        // A done-for-you plan: publishing is a paid feature checked on the server.
        planId: (await prisma.plan.findUniqueOrThrow({ where: { key: 'growth' } })).id,
        assignedTeamUserId: team.id,
        memberships: { create: { userId: client.id, role: 'OWNER' } },
      },
    });
    workspaceId = workspace.id;

    const other = await prisma.workspace.create({
      data: {
        name: `Other Roofing ${suffix}`,
        domain: `other-${suffix}.test.local`,
        city: 'Dallas',
        region: 'TX',
        assignedTeamUserId: otherTeam.id,
      },
    });
    otherWorkspaceId = other.id;
  });

  beforeEach(async () => {
    await prisma.asset.deleteMany({ where: { workspaceId } });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: [workspaceId, otherWorkspaceId] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [teamUserId, otherTeamUserId, clientUserId] } },
    });
    await stopBoss();
    await disconnectPrisma();
  });

  it('walks the whole happy path and records who did what', async () => {
    const asset = await makeAsset('Schema for the homepage');

    const teamApproved = await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: teamUserId, role: 'TEAM' },
    });
    expect(teamApproved.status).toBe('TEAM_APPROVED');
    expect(teamApproved.reviewedBy).toBe(teamUserId);

    const clientApproved = await transitionAsset({
      assetId: asset.id,
      to: 'CLIENT_APPROVED',
      actor: { id: clientUserId, role: 'CLIENT' },
    });
    expect(clientApproved.status).toBe('CLIENT_APPROVED');

    // The publish worker uses the mock transport while AI_MOCK=1.
    const published = await publishAsset(asset.id);
    expect(published.status).toBe('PUBLISHED');
    expect(published.publishedUrl).toBeTruthy();

    const final = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(final.status).toBe('PUBLISHED');
    expect(final.publishedAt).not.toBeNull();
    expect(final.publishedUrl).toBe(published.publishedUrl);

    const trail = await prisma.auditLog.findMany({
      where: { entity: 'Asset', entityId: asset.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(trail.map((row) => row.action)).toEqual([
      'asset.team_approved',
      'asset.client_approved',
      'asset.published',
    ]);
  });

  it('refuses to publish anything the client has not approved', async () => {
    const asset = await makeAsset('Unapproved draft');
    const result = await publishAsset(asset.id);
    expect(result.status).toBe('FAILED');
    expect(result.error).toMatch(/CLIENT_APPROVED/);

    const stored = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(stored.status).toBe('DRAFT');
  });

  it('refuses a client approving before the team has', async () => {
    const asset = await makeAsset('Straight to client');
    await expect(
      transitionAsset({
        assetId: asset.id,
        to: 'CLIENT_APPROVED',
        actor: { id: clientUserId, role: 'CLIENT' },
      }),
    ).rejects.toBeInstanceOf(InvalidAssetTransition);
  });

  it('refuses a team member approving on the client’s behalf', async () => {
    const asset = await makeAsset('Team overreach');
    await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: teamUserId, role: 'TEAM' },
    });
    await expect(
      transitionAsset({
        assetId: asset.id,
        to: 'CLIENT_APPROVED',
        actor: { id: teamUserId, role: 'TEAM' },
      }),
    ).rejects.toBeInstanceOf(AssetTransitionForbidden);
  });

  it('sends changes back to the team with the note attached', async () => {
    const asset = await makeAsset('Needs work');
    await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: teamUserId, role: 'TEAM' },
    });
    const returned = await transitionAsset({
      assetId: asset.id,
      to: 'CHANGES_REQUESTED',
      actor: { id: clientUserId, role: 'CLIENT' },
      note: 'We do not cover Round Rock.',
    });
    expect(returned.status).toBe('CHANGES_REQUESTED');
    expect(returned.reviewNote).toBe('We do not cover Round Rock.');

    // From here it can go back to draft or straight to team approval.
    expect(canTransition('CHANGES_REQUESTED', 'DRAFT')).toBe(true);
    expect(canTransition('CHANGES_REQUESTED', 'TEAM_APPROVED')).toBe(true);
  });

  it('re-approving an already-published asset is a no-op, not an error', async () => {
    const asset = await makeAsset('Idempotent');
    await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: teamUserId, role: 'TEAM' },
    });
    const again = await transitionAsset({
      assetId: asset.id,
      to: 'TEAM_APPROVED',
      actor: { id: teamUserId, role: 'TEAM' },
    });
    expect(again.status).toBe('TEAM_APPROVED');
  });

  it('shows a team member only their own clients in the queue', async () => {
    await prisma.task.create({
      data: { workspaceId, type: 'REVIEW', title: `Mine ${suffix}`, priority: 'HIGH' },
    });
    await prisma.task.create({
      data: {
        workspaceId: otherWorkspaceId,
        type: 'REVIEW',
        title: `Not mine ${suffix}`,
        priority: 'HIGH',
      },
    });

    const mine = await listQueue({ userId: teamUserId, isAdmin: false });
    const titles = mine.map((task) => task.title);
    expect(titles).toContain(`Mine ${suffix}`);
    expect(titles).not.toContain(`Not mine ${suffix}`);

    const asAdmin = await listQueue({ userId: teamUserId, isAdmin: true });
    expect(asAdmin.map((task) => task.title)).toContain(`Not mine ${suffix}`);

    await prisma.task.deleteMany({ where: { title: { contains: suffix } } });
  });

  it('sorts overdue work to the top of the queue', async () => {
    await prisma.task.createMany({
      data: [
        {
          workspaceId,
          type: 'REVIEW',
          title: `Later ${suffix}`,
          priority: 'URGENT',
          dueAt: new Date(Date.now() + 86_400_000),
        },
        {
          workspaceId,
          type: 'REVIEW',
          title: `Overdue ${suffix}`,
          priority: 'LOW',
          dueAt: new Date(Date.now() - 86_400_000),
        },
      ],
    });

    // Only this suite's tasks: older runs can leave overdue work in a shared dev database.
    const queue = (await listQueue({ userId: teamUserId, isAdmin: false })).filter((task) =>
      task.title.includes(suffix),
    );
    expect(queue[0].title).toBe(`Overdue ${suffix}`);
    expect(queue[0].overdue).toBe(true);

    await prisma.task.deleteMany({ where: { title: { contains: suffix } } });
  });
});
