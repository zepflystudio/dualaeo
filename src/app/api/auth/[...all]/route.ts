import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const { GET: handler } = toNextJsHandler(await getAuth());
  return handler(request);
}

export async function POST(request: Request): Promise<Response> {
  const { POST: handler } = toNextJsHandler(await getAuth());
  return handler(request);
}
