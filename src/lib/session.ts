import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';
import { prisma } from './db';
import type { UserRole } from '@/generated/prisma/enums';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: UserRole;
  impersonatedBy: string | null;
};

/** Deduplicated per request — many layouts and pages ask for the session. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, image: true, role: true },
  });
  if (!user) return null;

  return {
    ...user,
    impersonatedBy: (session.session as { impersonatedBy?: string | null }).impersonatedBy ?? null,
  };
});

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
