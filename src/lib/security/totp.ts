import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { requireEnv } from '@/lib/env';

/**
 * TOTP (RFC 6238) for admin and team accounts, with no extra dependency.
 * Secrets are encrypted with a key derived from AUTH_SECRET, so rotating the
 * provider ENCRYPTION_KEY never locks anyone out of their own account.
 */

const DIGITS = 6;
const PERIOD = 30;
const WINDOW = 1; // accept the previous and next step for clock drift

function secretKey(): Buffer {
  return createHash('sha256').update(`totp:${requireEnv('AUTH_SECRET')}`).digest();
}

export function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv);
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return `t1:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

export function decryptSecret(payload: string): string {
  const [version, body] = payload.split(':', 2);
  if (version !== 't1' || !body) throw new Error('Unrecognised TOTP secret.');
  const packed = Buffer.from(body, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', secretKey(), packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString('utf8');
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateSecret(bytes = 20): string {
  const buffer = randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function code(secret: string, counter: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) | ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

export function currentCode(secret: string, at: Date = new Date()): string {
  return code(secret, Math.floor(at.getTime() / 1000 / PERIOD));
}

export function verifyCode(secret: string, input: string, at: Date = new Date()): boolean {
  const clean = input.replace(/\D/g, '');
  if (clean.length !== DIGITS) return false;
  const counter = Math.floor(at.getTime() / 1000 / PERIOD);
  for (let drift = -WINDOW; drift <= WINDOW; drift++) {
    const expected = Buffer.from(code(secret, counter + drift));
    const given = Buffer.from(clean);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return true;
  }
  return false;
}

export function otpauthUrl(input: { secret: string; email: string; issuer: string }): string {
  const label = encodeURIComponent(`${input.issuer}:${input.email}`);
  const params = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(PERIOD),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Signed marker proving this session passed 2FA, stored in a cookie. */
export const MFA_COOKIE = 'mfa';

export function signMfa(sessionToken: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET')).update(`mfa:${sessionToken}`).digest('hex');
}

export function verifyMfa(sessionToken: string, value: string | undefined | null): boolean {
  if (!value) return false;
  const expected = Buffer.from(signMfa(sessionToken));
  const given = Buffer.from(value);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
