import { NextResponse } from 'next/server';
import { redirectTo } from '@/lib/http/redirect';
import { z } from 'zod';
import { CONSENT_COOKIE, serializeConsent } from '@/lib/analytics/consent';

const formSchema = z.object({
  choice: z.enum(['accept', 'reject', 'custom']),
  analytics: z.string().optional(),
  ads: z.string().optional(),
  back: z.string().regex(/^\/(?!\/)[^\s]*$/).default('/'),
});

/** Consent banner and settings post here; works without JavaScript. */
export async function POST(request: Request): Promise<NextResponse> {
  const form = await request.formData();
  const parsed = formSchema.safeParse({
    choice: form.get('choice'),
    analytics: form.get('analytics') ?? undefined,
    ads: form.get('ads') ?? undefined,
    back: form.get('back') ?? undefined,
  });
  if (!parsed.success) return redirectTo('/');

  const { choice } = parsed.data;
  const consent =
    choice === 'accept'
      ? { analytics: true, ads: true }
      : choice === 'reject'
        ? { analytics: false, ads: false }
        : { analytics: parsed.data.analytics === 'on', ads: parsed.data.ads === 'on' };

  const response = redirectTo(parsed.data.back);
  response.cookies.set(CONSENT_COOKIE, serializeConsent(consent), {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  return response;
}
