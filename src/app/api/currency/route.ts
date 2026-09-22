import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CURRENCY_COOKIE, SUPPORTED_CURRENCIES } from '@/lib/markets';

const querySchema = z.object({
  c: z.enum(SUPPORTED_CURRENCIES),
  // Same-site paths only, so this can never become an open redirect.
  next: z
    .string()
    .regex(/^\/(?!\/)[^\s]*$/)
    .default('/pricing'),
});

/** Currency switcher that works without JavaScript: sets the cookie, goes back. */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    c: url.searchParams.get('c')?.toUpperCase(),
    next: url.searchParams.get('next') ?? undefined,
  });
  if (!parsed.success) return NextResponse.redirect(new URL('/pricing', url), 303);

  const response = NextResponse.redirect(new URL(parsed.data.next, url), 303);
  response.cookies.set(CURRENCY_COOKIE, parsed.data.c, {
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
    sameSite: 'lax',
    httpOnly: false,
  });
  return response;
}
