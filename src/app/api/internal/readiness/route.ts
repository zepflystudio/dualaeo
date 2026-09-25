import { NextResponse } from 'next/server';
import { z } from 'zod';
import { safeEqual } from '@/lib/crypto';
import { normalizeDomain } from '@/lib/free-check/limits';
import { guardByKey } from '@/lib/guard';
import { runReadiness } from '@/lib/scan/readiness';
import { getSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ url: z.string().trim().min(4).max(300) });

/** The key lives in admin settings, with an env fallback for a fresh install. */
async function internalKey(): Promise<string> {
  const stored = await getSetting<string>('internal_api_key', '').catch(() => '');
  return stored || process.env.INTERNAL_API_KEY || '';
}

/**
 * The site audit as an API, for a pipeline that wants the readiness score
 * without a browser. It calls the same `auditSite` path the dashboard and the
 * free report use, so there is one scorer and one set of weights. No AI model
 * is involved: the audit is HTTP plus HTML parsing.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const expected = await internalKey();
  const provided = request.headers.get('x-internal-key') ?? '';
  if (!expected || !provided || !safeEqual(expected, provided)) {
    return NextResponse.json({ error: 'Invalid key.' }, { status: 401 });
  }

  const throttle = await guardByKey({
    bucket: 'internal:readiness',
    key: provided.slice(0, 64),
    limit: 30,
    windowSeconds: 60,
    message: 'Thirty requests a minute per key. Try again shortly.',
  });
  if (!throttle.ok) return NextResponse.json({ error: throttle.message }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send { url }.' }, { status: 400 });

  const domain = normalizeDomain(parsed.data.url);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return NextResponse.json({ error: 'That does not look like a website address.' }, { status: 400 });
  }

  // auditSite fetches only through safeFetch: SSRF-safe, 10s, 2MB decoded.
  const readiness = await runReadiness(domain).catch(() => null);

  if (!readiness || !readiness.evidence.reachable) {
    return NextResponse.json(
      { error: 'unreachable', reason: `We could not load https://${domain}/ within the timeout.` },
      { status: 422 },
    );
  }

  return NextResponse.json(readiness);
}
