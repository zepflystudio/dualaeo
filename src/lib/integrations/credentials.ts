import { decryptJson, encryptJson } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import type { IntegrationKind } from '@/generated/prisma/enums';

/** Encrypted credentials + public meta for token-based connections (Webflow, Wix, Outlook, ...). */
export async function saveIntegration<T>(input: {
  workspaceId: string;
  kind: IntegrationKind;
  credentials: T;
  meta: Record<string, unknown>;
  ok: boolean;
  error?: string | null;
}): Promise<void> {
  const data = {
    status: input.ok ? ('CONNECTED' as const) : ('ERROR' as const),
    encryptedCredentials: encryptJson(input.credentials),
    meta: input.meta as Prisma.InputJsonValue,
    lastCheckedAt: new Date(),
    lastError: input.ok ? null : (input.error ?? 'Could not connect.'),
  };
  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId: input.workspaceId, kind: input.kind } },
    create: { workspaceId: input.workspaceId, kind: input.kind, ...data },
    update: data,
  });
}

export async function readIntegration<T>(workspaceId: string, kind: IntegrationKind): Promise<{ credentials: T; meta: Record<string, unknown>; id: string } | null> {
  const integration = await prisma.integration.findUnique({ where: { workspaceId_kind: { workspaceId, kind } } });
  if (!integration?.encryptedCredentials || integration.status !== 'CONNECTED') return null;
  try {
    return {
      credentials: decryptJson<T>(integration.encryptedCredentials),
      meta: (integration.meta ?? {}) as Record<string, unknown>,
      id: integration.id,
    };
  } catch {
    return null;
  }
}

export async function mergeIntegrationMeta(id: string, patch: Record<string, unknown>): Promise<void> {
  const row = await prisma.integration.findUniqueOrThrow({ where: { id }, select: { meta: true } });
  await prisma.integration.update({
    where: { id },
    data: { meta: { ...((row.meta ?? {}) as Record<string, unknown>), ...patch } as Prisma.InputJsonValue },
  });
}
