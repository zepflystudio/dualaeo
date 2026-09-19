import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getFreeCheckStatus } from '@/lib/free-check/report';

export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ leadId: z.string().min(1).max(60) });

/** Polled by the free-check progress screen. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ leadId: string }> },
): Promise<NextResponse> {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const status = await getFreeCheckStatus(parsed.data.leadId);
  if (!status) return NextResponse.json({ error: 'Not found.' }, { status: 404 });

  return NextResponse.json(status, { headers: { 'cache-control': 'no-store' } });
}
