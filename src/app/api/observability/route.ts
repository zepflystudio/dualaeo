import { NextResponse } from 'next/server';
import { sentryDsn } from '@/lib/observability';

export const dynamic = 'force-dynamic';

/** The only public bit of observability config: the browser Sentry DSN. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { dsn: await sentryDsn() },
    { headers: { 'cache-control': 'private, max-age=300' } },
  );
}
