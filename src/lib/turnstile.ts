import { isAiMock } from './env';
import { getProviderConfig } from './settings';

export type TurnstileResult = { ok: boolean; reason?: string; enforced: boolean };

/**
 * Cloudflare Turnstile. When no secret is configured (or AI_MOCK=1) the check
 * is reported as not enforced rather than silently passing — the caller
 * decides, and /admin/integrations shows the provider as Not set.
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  remoteIp?: string | null,
): Promise<TurnstileResult> {
  const config = await getProviderConfig('turnstile').catch(() => ({}) as Record<string, string>);
  if (!config.secretKey || isAiMock()) return { ok: true, enforced: false };
  if (!token) return { ok: false, reason: 'Missing bot-protection token.', enforced: true };

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: config.secretKey,
        response: token,
        ...(remoteIp ? { remoteip: remoteIp } : {}),
      }),
    });
    const body = (await response.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (body.success) return { ok: true, enforced: true };
    return {
      ok: false,
      reason: `Bot check failed (${(body['error-codes'] ?? []).join(', ') || 'unknown'}).`,
      enforced: true,
    };
  } catch {
    // Never fail a real visitor because Cloudflare is unreachable.
    return { ok: true, enforced: true, reason: 'Bot check unavailable.' };
  }
}

export async function turnstileSiteKey(): Promise<string | null> {
  const config = await getProviderConfig('turnstile').catch(() => ({}) as Record<string, string>);
  return config.siteKey || null;
}
