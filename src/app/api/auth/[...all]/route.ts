import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/auth';
import { guardByIp } from '@/lib/guard';

export const dynamic = 'force-dynamic';

/** Sign-in endpoints send email, so they are throttled per IP. */
async function throttleIfSignIn(request: Request): Promise<Response | null> {
  if (!new URL(request.url).pathname.includes('/sign-in')) return null;

  const throttle = await guardByIp({
    bucket: 'auth:sign-in',
    // Generous enough for a shared office IP, tight enough to stop abuse.
    limit: 20,
    windowSeconds: 900,
    message: 'Too many sign-in attempts. Try again shortly.',
  });
  if (throttle.ok) return null;

  return Response.json({ error: throttle.message }, { status: 429 });
}

export async function GET(request: Request): Promise<Response> {
  const { GET: handler } = toNextJsHandler(await getAuth());
  return handler(request);
}

export async function POST(request: Request): Promise<Response> {
  const limited = await throttleIfSignIn(request);
  if (limited) return limited;

  const { POST: handler } = toNextJsHandler(await getAuth());
  return handler(request);
}
