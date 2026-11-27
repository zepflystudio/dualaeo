import { prisma } from '@/lib/db';
import { writeAuditLog } from '@/lib/audit';
import type { AssetStatus, UserRole } from '@/generated/prisma/enums';
import type { AssetModel } from '@/generated/prisma/models';

export class InvalidAssetTransition extends Error {
  constructor(from: AssetStatus, to: AssetStatus) {
    super(`An asset cannot move from ${from} to ${to}.`);
    this.name = 'InvalidAssetTransition';
  }
}

export class AssetTransitionForbidden extends Error {
  constructor(to: AssetStatus, role: UserRole | 'autopilot') {
    super(`A ${role} user may not move an asset to ${to}.`);
    this.name = 'AssetTransitionForbidden';
  }
}

/**
 * The only legal moves. Every status change in the whole app goes through
 * `transitionAsset()` — nothing else may write `Asset.status`.
 *
 *   DRAFT → TEAM_APPROVED → CLIENT_APPROVED → PUBLISHED
 *      ↑          ↓                ↓              ↓
 *      └── CHANGES_REQUESTED ──────┘           FAILED
 */
export const ALLOWED_TRANSITIONS: Record<AssetStatus, AssetStatus[]> = {
  DRAFT: ['TEAM_APPROVED', 'CHANGES_REQUESTED'],
  TEAM_APPROVED: ['CLIENT_APPROVED', 'CHANGES_REQUESTED'],
  CHANGES_REQUESTED: ['DRAFT', 'TEAM_APPROVED'],
  CLIENT_APPROVED: ['PUBLISHED', 'FAILED', 'CHANGES_REQUESTED'],
  PUBLISHED: ['CHANGES_REQUESTED'],
  FAILED: ['CLIENT_APPROVED', 'CHANGES_REQUESTED'],
};

/**
 * Who is allowed to make each move. `system` is the publish worker;
 * `autopilot` approves drafts that passed the automated quality gate in a
 * workspace on AUTOPILOT mode (spec 20), or holds back the ones that failed.
 */
export type AssetActorRole = UserRole | 'system' | 'autopilot';

const ACTOR_RULES: Record<AssetStatus, AssetActorRole[]> = {
  DRAFT: ['TEAM', 'SUPER_ADMIN', 'system'],
  TEAM_APPROVED: ['TEAM', 'SUPER_ADMIN', 'autopilot'],
  CHANGES_REQUESTED: ['CLIENT', 'TEAM', 'SUPER_ADMIN', 'autopilot'],
  CLIENT_APPROVED: ['CLIENT', 'SUPER_ADMIN', 'autopilot'],
  PUBLISHED: ['system', 'SUPER_ADMIN'],
  FAILED: ['system', 'SUPER_ADMIN'],
};

export function canTransition(from: AssetStatus, to: AssetStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function canActorTransition(to: AssetStatus, role: AssetActorRole): boolean {
  return ACTOR_RULES[to].includes(role);
}

export type TransitionInput = {
  assetId: string;
  to: AssetStatus;
  actor: { id: string | null; role: AssetActorRole };
  note?: string;
  publishedUrl?: string;
};

export async function transitionAsset(input: TransitionInput): Promise<AssetModel> {
  const asset = await prisma.asset.findUniqueOrThrow({ where: { id: input.assetId } });

  if (asset.status === input.to) return asset;
  if (!canTransition(asset.status, input.to)) {
    throw new InvalidAssetTransition(asset.status, input.to);
  }
  if (!canActorTransition(input.to, input.actor.role)) {
    throw new AssetTransitionForbidden(input.to, input.actor.role as UserRole | 'autopilot');
  }

  const updated = await prisma.asset.update({
    where: { id: asset.id },
    data: {
      status: input.to,
      reviewedBy: input.actor.role === 'system' ? asset.reviewedBy : input.actor.role === 'autopilot' ? 'autopilot' : input.actor.id,
      reviewNote: input.note ?? (input.to === 'CHANGES_REQUESTED' ? asset.reviewNote : null),
      publishedUrl: input.publishedUrl ?? asset.publishedUrl,
      publishedAt: input.to === 'PUBLISHED' ? new Date() : asset.publishedAt,
    },
  });

  await writeAuditLog({
    actorId: input.actor.id,
    action: `asset.${input.to.toLowerCase()}`,
    entity: 'Asset',
    entityId: asset.id,
    diff: { from: asset.status, to: input.to, note: input.note ?? null },
  });

  return updated;
}
