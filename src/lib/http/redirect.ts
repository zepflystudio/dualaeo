import { NextResponse } from 'next/server';

/**
 * A same-site redirect that survives a reverse proxy.
 *
 * `NextResponse.redirect(new URL(path, request.url))` resolves against the
 * address the *container* was reached on. Behind Railway that is
 * http://0.0.0.0:8080, so the browser is sent to an address that does not
 * exist. A relative Location is valid (RFC 7231 §7.1.2), stays on the site the
 * visitor is already on, and needs no guessing about the public host.
 */
export function redirectTo(path: string, status: 302 | 303 = 303): NextResponse {
  const safe = /^\/(?!\/)[^\s]*$/.test(path) ? path : '/';
  return new NextResponse(null, { status, headers: { Location: safe } });
}
