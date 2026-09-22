import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardByIp } from '@/lib/guard';
import { generateLlmsTxt, ToolInputError } from '@/lib/tools/checks';

const querySchema = z.object({ url: z.string().trim().min(3).max(200) });

/** Download the llms.txt draft as a file (the page shows the same text). */
export async function GET(request: Request): Promise<NextResponse> {
  const parsed = querySchema.safeParse({ url: new URL(request.url).searchParams.get('url') });
  if (!parsed.success) return NextResponse.json({ error: 'Add ?url=example.com' }, { status: 400 });

  const throttle = await guardByIp({ bucket: 'tool:llms-txt:download', limit: 20, windowSeconds: 3600 });
  if (!throttle.ok) return NextResponse.json({ error: throttle.message }, { status: 429 });

  try {
    const result = await generateLlmsTxt(parsed.data.url);
    return new NextResponse(result.text, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'content-disposition': 'attachment; filename="llms.txt"',
        'cache-control': 'private, max-age=600',
      },
    });
  } catch (error) {
    const message = error instanceof ToolInputError ? error.message : 'Could not build the file.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
