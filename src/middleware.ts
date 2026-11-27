import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Content-Security-Policy with a per-request nonce. `strict-dynamic` lets the
 * scripts Next injects load the rest of the bundle, so no host allow-list is
 * needed for our own code.
 */
function buildCsp(nonce: string, isDev: boolean): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    'https://challenges.cloudflare.com',
    // Razorpay Checkout: loaded by our nonce'd bundle; listed for browsers without strict-dynamic.
    'https://checkout.razorpay.com',
    // Next's dev overlay and React refresh need eval; production does not.
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    // Inline styles are unavoidable: Next injects critical CSS and style props.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://*.ingest.sentry.io https://*.i.posthog.com https://challenges.cloudflare.com https://api.razorpay.com https://lumberjack.razorpay.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
    "frame-src 'self' https://challenges.cloudflare.com https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

const PROTECTED = ['/app', '/team', '/admin'];

const INDEXNOW_FILE = /^\/([a-f0-9]{16,128})\.txt$/;
const NOT_CMS = ['/app', '/team', '/admin', '/api', '/_next', '/check', '/checkout', '/login', '/og', '/s'];
const GONE_HTML =
  '<!doctype html><title>Gone</title><p>This page was removed. <a href="/">Go to the homepage</a> or <a href="/ai-visibility-checker">run the free check</a>.</p>';

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // IndexNow key file (spec 11.6): /<key>.txt answers with the key when it is ours.
  const keyFile = pathname.match(INDEXNOW_FILE);
  if (keyFile) {
    const target = request.nextUrl.clone();
    target.pathname = '/api/indexnow/key';
    target.search = `?key=${keyFile[1]}`;
    return NextResponse.rewrite(target);
  }

  // CMS redirects and 410 Gone for archived pages, from a cached table.
  const lower = pathname.toLowerCase().replace(/\/$/, '') || '/';
  if (request.method === 'GET' && !NOT_CMS.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`))) {
    try {
      const { routingTable, recordRedirectHit } = await import('@/lib/seo/routing');
      const table = await routingTable();
      const redirect = table.redirects.get(lower);
      if (redirect) {
        recordRedirectHit(redirect.id);
        return NextResponse.redirect(new URL(redirect.to, request.url), redirect.code === 308 ? 308 : 301);
      }
      if (table.gone.has(lower)) {
        return new NextResponse(GONE_HTML, { status: 410, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    } catch {
      // No database (build, tests): serve normally.
    }
  }

  const nonce = crypto.randomUUID().replace(/-/g, '');
  const isDev = process.env.NODE_ENV !== 'production';
  const csp = buildCsp(nonce, isDev);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);
  requestHeaders.set('x-pathname', pathname);

  const needsSession = PROTECTED.some(
    (path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`),
  );

  // Optimistic gate only — it checks that a session cookie exists so signed-out
  // visitors never see a protected shell. Role checks happen in the layouts.
  if (needsSession && !getSessionCookie(request, { cookiePrefix: 'aeo' })) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    const redirect = NextResponse.redirect(login);
    redirect.headers.set('content-security-policy', csp);
    return redirect;
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('content-security-policy', csp);

  // First touch is set once, on the first page view (not API calls or assets).
  const { FIRST_TOUCH_COOKIE, buildFirstTouch } = await import('@/lib/analytics/attribution');
  const isPage = request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html');
  if (isPage && !request.cookies.get(FIRST_TOUCH_COOKIE) && !lower.startsWith('/api') && !lower.startsWith('/s/')) {
    const touch = buildFirstTouch({
      url: request.nextUrl,
      referrer: request.headers.get('referer'),
      country: request.headers.get('cf-ipcountry') ?? request.headers.get('x-vercel-ip-country'),
    });
    response.cookies.set(FIRST_TOUCH_COOKIE, encodeURIComponent(JSON.stringify(touch)), {
      path: '/',
      maxAge: 60 * 60 * 24 * 90,
      sameSite: 'lax',
      httpOnly: true,
    });
  }
  return response;
}

export const runtime = 'nodejs';

export const config = {
  matcher: [
    // Everything except static assets and image optimisation.
    {
      source: '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
    // The IndexNow key file is a .txt at the root, which the rule above skips.
    '/:key([a-f0-9]{16,128}).txt',
  ],
};
