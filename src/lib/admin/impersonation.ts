import { createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { safeEqual } from '@/lib/crypto';
import { requireEnv } from '@/lib/env';

export const IMPERSONATION_COOKIE = 'aeo.impersonate';
const MAX_AGE_SECONDS = 60 * 60;

export type ImpersonationTicket = {
  /** The user being impersonated. */
  targetUserId: string;
  /** The SUPER_ADMIN doing it — always recorded, never spoofable. */
  actorId: string;
  expiresAt: number;
};

function sign(payload: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET')).update(payload).digest('base64url');
}

export function encodeTicket(ticket: ImpersonationTicket): string {
  const payload = Buffer.from(JSON.stringify(ticket)).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Returns null for anything tampered with or expired. */
export function decodeTicket(value: string | undefined): ImpersonationTicket | null {
  if (!value) return null;
  const [payload, signature] = value.split('.');
  if (!payload || !signature) return null;
  if (!safeEqual(sign(payload), signature)) return null;

  try {
    const ticket = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as
      | ImpersonationTicket
      | undefined;
    if (!ticket?.targetUserId || !ticket.actorId) return null;
    if (ticket.expiresAt <= Date.now()) return null;
    return ticket;
  } catch {
    return null;
  }
}

export async function startImpersonation(input: {
  targetUserId: string;
  actorId: string;
}): Promise<void> {
  const store = await cookies();
  store.set(
    IMPERSONATION_COOKIE,
    encodeTicket({
      targetUserId: input.targetUserId,
      actorId: input.actorId,
      expiresAt: Date.now() + MAX_AGE_SECONDS * 1000,
    }),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: MAX_AGE_SECONDS,
    },
  );
}

export async function stopImpersonation(): Promise<void> {
  const store = await cookies();
  store.delete(IMPERSONATION_COOKIE);
}

export async function readImpersonationTicket(): Promise<ImpersonationTicket | null> {
  try {
    const store = await cookies();
    return decodeTicket(store.get(IMPERSONATION_COOKIE)?.value);
  } catch {
    return null;
  }
}
