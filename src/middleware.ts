import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Optimistic gate only — it just checks that a session cookie exists so
 * signed-out visitors never see a protected shell. Role checks happen in the
 * server layouts, which read the real session.
 */
export function middleware(request: NextRequest): NextResponse {
  const hasSession = getSessionCookie(request, { cookiePrefix: 'aeo' });
  if (hasSession) return NextResponse.next();

  const login = new URL('/login', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/app/:path*', '/team/:path*', '/admin/:path*'],
};
