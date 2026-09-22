import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Liveness probe for Railway. Deliberately touches nothing — no database, no
 * settings, no provider — so a deploy is marked healthy as soon as the process
 * can serve traffic. `/api/health/db` is the readiness probe that reports the
 * database round-trip.
 */
export function GET(): NextResponse {
  return NextResponse.json(
    { ok: true, service: 'web' },
    { headers: { 'cache-control': 'no-store' } },
  );
}
