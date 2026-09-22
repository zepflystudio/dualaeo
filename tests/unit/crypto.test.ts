import { beforeAll, describe, expect, it } from 'vitest';
import { decrypt, decryptJson, encrypt, encryptJson, maskSecret, safeEqual, scrubSecrets } from '@/lib/crypto';
import { resetEnvCache } from '@/lib/env';

beforeAll(() => {
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  resetEnvCache();
});

describe('lib/crypto', () => {
  it('round-trips a string', () => {
    const secret = 'sk-or-v1-abcdef0123456789';
    expect(decrypt(encrypt(secret))).toBe(secret);
  });

  it('round-trips JSON', () => {
    const config = { apiKey: 'sk-test', model: 'sonar', nested: { a: 1 } };
    expect(decryptJson<typeof config>(encryptJson(config))).toEqual(config);
  });

  it('produces a different ciphertext every time (random IV)', () => {
    expect(encrypt('same input')).not.toBe(encrypt('same input'));
  });

  it('rejects a tampered ciphertext', () => {
    const payload = encrypt('do not touch');
    const body = Buffer.from(payload.slice(3), 'base64');
    body[body.length - 1] ^= 0xff;
    expect(() => decrypt(`v1:${body.toString('base64')}`)).toThrow();
  });

  it('rejects an unknown format', () => {
    expect(() => decrypt('plaintext')).toThrow(/Unrecognised/);
  });

  it('rejects a key that is not 32 bytes', () => {
    process.env.ENCRYPTION_KEY = Buffer.alloc(16, 1).toString('base64');
    resetEnvCache();
    expect(() => encrypt('x')).toThrow(/32 random bytes/);
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    resetEnvCache();
  });

  it('masks everything but the last four characters', () => {
    expect(maskSecret('sk_test_1234ABCD')).toMatch(/ABCD$/);
    expect(maskSecret('sk_test_1234ABCD')).not.toContain('sk_test');
    expect(maskSecret('')).toBe('');
    expect(maskSecret('ab')).toBe('••');
  });

  it('compares in constant time without leaking length mismatches', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('scrubSecrets', () => {
  it('removes anything that looks like a credential', () => {
    const scrubbed = scrubSecrets(
      'OpenRouter 401 for key sk-or-v1-abcdef0123456789abcdef; header Bearer abcdefghijklmnopqrstuvwxyz012345; url https://api.example.com/v1?api_key=topsecretvalue',
    );
    expect(scrubbed).not.toContain('sk-or-v1-abcdef0123456789abcdef');
    expect(scrubbed).not.toContain('abcdefghijklmnopqrstuvwxyz012345');
    expect(scrubbed).not.toContain('topsecretvalue');
    expect(scrubbed).toContain('[redacted]');
  });

  it('leaves ordinary error text alone', () => {
    const message = 'Request timed out after 30 seconds. Check the account status.';
    expect(scrubSecrets(message)).toBe(message);
  });
});
