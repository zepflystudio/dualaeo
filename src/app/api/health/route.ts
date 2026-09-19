import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Railway's health check. Reports the database round-trip so a deploy with an
 * unreachable Postgres fails fast rather than serving broken pages.
 */
export async function GET(): Promise<NextResponse> {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { ok: true, database: 'up', latencyMs: Date.now() - startedAt },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        database: 'down',
        error: error instanceof Error ? error.message : 'unknown',
      },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
