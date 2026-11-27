import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireEnv } from '@/lib/env';

/**
 * Stateless install tokens for zero-step connections (WordPress plugin
 * handshake, Shopify/Webflow OAuth state). HMAC-SHA256 with AUTH_SECRET over
 * `purpose.workspaceId.expiry`; nothing is stored, so a leaked token only
 * connects the workspace it was issued for, and only until it expires.
 */
export type TokenPurpose = 'wp-install' | 'oauth-state';

function sign(payload: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET')).update(payload).digest('base64url');
}

export function createInstallToken(workspaceId: string, purpose: TokenPurpose, ttlMs = 30 * 24 * 60 * 60 * 1000, now = Date.now()): string {
  const payload = `${purpose}.${workspaceId}.${now + ttlMs}`;
  return `${Buffer.from(payload).toString('base64url')}.${sign(payload)}`;
}

export function verifyInstallToken(token: string, purpose: TokenPurpose, now = Date.now()): { workspaceId: string } | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const payload = Buffer.from(encoded, 'base64url').toString('utf8');
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  const [tokenPurpose, workspaceId, expiry] = payload.split('.');
  if (tokenPurpose !== purpose || !workspaceId || !(Number(expiry) > now)) return null;
  return { workspaceId };
}
