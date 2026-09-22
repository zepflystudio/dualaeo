import { NextResponse } from 'next/server';
import { z } from 'zod';
import { trackEvent } from '@/lib/analytics/events';

const querySchema = z.object({
  // Our own paths only: never an open redirect.
  to: z.string().regex(/^\/(?!\/)[^\s]*$/),
  loc: z.string().max(40).regex(/^[a-z0-9-]+$/).default('unknown'),
});

/** CTA links go through here so `cta_click` is measured without client JS (spec 11.8). */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({ to: url.searchParams.get('to'), loc: url.searchParams.get('loc') ?? undefined });
  if (!parsed.success) return NextResponse.redirect(new URL('/', url), 302);
  await trackEvent('cta_click', { location: parsed.data.loc, target: parsed.data.to });
  return NextResponse.redirect(new URL(parsed.data.to, url), 302);
}
