import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { safeEqual } from '@/lib/crypto';
import { signRevalidation } from '@/lib/content/publish';
import { clearRoutingTable } from '@/lib/seo/routing';

const bodySchema = z.object({ tags: z.array(z.string().max(300)).min(1).max(200) });

/** Worker → web cache revalidation, HMAC-signed with AUTH_SECRET. */
export async function POST(request: Request): Promise<NextResponse> {
  const raw = await request.text();
  const signature = request.headers.get('x-signature') ?? '';
  if (!safeEqual(signRevalidation(raw), signature)) return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
  const parsed = bodySchema.safeParse(JSON.parse(raw || '{}'));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid body.' }, { status: 400 });
  for (const tag of parsed.data.tags) revalidateTag(tag);
  clearRoutingTable();
  return NextResponse.json({ revalidated: parsed.data.tags.length });
}
