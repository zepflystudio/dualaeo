import { requestIp } from './audit';
import { consumeRateLimit } from './rate-limit';

export class RateLimited extends Error {
  readonly retryAt: Date;

  constructor(message: string, retryAt: Date) {
    super(message);
    this.name = 'RateLimited';
    this.retryAt = retryAt;
  }
}

export type GuardResult = { ok: true } | { ok: false; message: string };

/**
 * Per-IP throttle for public server actions and routes. Postgres-backed —
 * there is no Redis in this system.
 */
export async function guardByIp(input: {
  bucket: string;
  limit: number;
  windowSeconds: number;
  message?: string;
}): Promise<GuardResult> {
  const ip = await requestIp();
  // An unidentifiable caller is not throttled here; the per-email and
  // per-domain limits still apply downstream.
  if (!ip) return { ok: true };

  const result = await consumeRateLimit({
    bucket: input.bucket,
    key: ip,
    limit: input.limit,
    windowSeconds: input.windowSeconds,
  });

  if (result.allowed) return { ok: true };

  const minutes = Math.max(1, Math.ceil((result.resetAt.getTime() - Date.now()) / 60_000));
  return {
    ok: false,
    message: input.message ?? `Too many attempts. Try again in ${minutes} minute(s).`,
  };
}

/** Same throttle, keyed by something other than the IP (an email, a lead id). */
export async function guardByKey(input: {
  bucket: string;
  key: string;
  limit: number;
  windowSeconds: number;
  message?: string;
}): Promise<GuardResult> {
  const result = await consumeRateLimit({
    bucket: input.bucket,
    key: input.key,
    limit: input.limit,
    windowSeconds: input.windowSeconds,
  });

  if (result.allowed) return { ok: true };
  const minutes = Math.max(1, Math.ceil((result.resetAt.getTime() - Date.now()) / 60_000));
  return {
    ok: false,
    message: input.message ?? `Too many attempts. Try again in ${minutes} minute(s).`,
  };
}
