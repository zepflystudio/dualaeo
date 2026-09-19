import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';
import { prisma } from './db';
import { readImpersonationTicket } from './admin/impersonation';
import type { UserRole } from '@/generated/prisma/enums';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: UserRole;
  impersonatedBy: string | null;
};

const SELECT = { id: true, email: true, name: true, image: true, role: true } as const;

/** Deduplicated per request — many layouts and pages ask for the session. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: SELECT });
  if (!user) return null;

  // Only a signed-in SUPER_ADMIN can be holding an impersonation ticket, and
  // the ticket itself is HMAC-signed, so this cannot be forged client-side.
  if (user.role === 'SUPER_ADMIN') {
    const ticket = await readImpersonationTicket();
    if (ticket && ticket.actorId === user.id && ticket.targetUserId !== user.id) {
      const target = await prisma.user.findUnique({
        where: { id: ticket.targetUserId },
        select: SELECT,
      });
      if (target) return { ...target, impersonatedBy: user.id };
    }
  }

  return { ...user, impersonatedBy: null };
});

/** The real signed-in user, ignoring any impersonation. */
export async function getActingAdmin(): Promise<SessionUser | null> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: SELECT });
  return user ? { ...user, impersonatedBy: null } : null;
}

export async function requireUser(redirectTo = '/login'): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(redirectTo);
  return user;
}

export async function requireRole(roles: UserRole[], redirectTo = '/login'): Promise<SessionUser> {
  const user = await requireUser(redirectTo);
  if (!roles.includes(user.role)) redirect(defaultHomeFor(user.role));
  return user;
}

export function defaultHomeFor(role: UserRole): string {
  if (role === 'SUPER_ADMIN') return '/admin';
  if (role === 'TEAM') return '/team';
  return '/app';
}

export function isStaff(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'TEAM';
}
