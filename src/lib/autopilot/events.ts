import { prisma } from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';

export type AutopilotEventKind =
  | 'facts.refreshed'
  | 'asset.drafted'
  | 'asset.approved'
  | 'asset.rewritten'
  | 'asset.gate_failed'
  | 'asset.published'
  | 'asset.publish_failed'
  | 'autopilot.paused';

/** One line in the client's "what autopilot did" feed. Never throws: logging must not break delivery. */
export async function logAutopilotEvent(input: {
  workspaceId: string;
  kind: AutopilotEventKind | (string & {});
  title: string;
  detail?: Prisma.InputJsonValue;
  assetId?: string | null;
}): Promise<void> {
  await prisma.autopilotEvent
    .create({
      data: {
        workspaceId: input.workspaceId,
        kind: input.kind,
        title: input.title.slice(0, 300),
        detail: input.detail ?? {},
        assetId: input.assetId ?? null,
      },
    })
    .catch(() => undefined);
}

export async function recentAutopilotEvents(workspaceId: string, take = 30) {
  return prisma.autopilotEvent.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    take,
  });
}
