import { NextResponse } from 'next/server';
import { redirectTo } from '@/lib/http/redirect';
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
  if (!parsed.success) return redirectTo('/', 302);
  await trackEvent('cta_click', { location: parsed.data.loc, target: parsed.data.to });
  return redirectTo(parsed.data.to, 302);
}
