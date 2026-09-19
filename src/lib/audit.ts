import { headers } from 'next/headers';
import { prisma } from './db';

export type AuditInput = {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string;
  diff?: Record<string, unknown>;
  ip?: string | null;
};

/** Best-effort client IP from the proxy headers Railway/Cloudflare set. */
export async function requestIp(): Promise<string | null> {
  try {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for');
    return forwarded?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? null;
  } catch {
    return null;
  }
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? '',
      diff: (input.diff ?? {}) as object,
      ip: input.ip ?? (await requestIp()),
    },
  });
}

/** Never store secret values in the audit trail — only which fields changed. */
export function redactedDiff(values: Record<string, string>, secretFields: string[]) {
  const diff: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === '') continue;
    diff[key] = secretFields.includes(key) ? '«changed»' : value;
  }
  return diff;
}
