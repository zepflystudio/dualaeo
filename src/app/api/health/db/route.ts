import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Readiness probe: reports the database round-trip. Kept off `/api/health` so
 * an unreachable Postgres never stops Railway from routing traffic to a process
 * that is otherwise fine — check this one when you want to know about the data.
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
