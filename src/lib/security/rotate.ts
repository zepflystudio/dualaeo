import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { decryptJson } from '@/lib/crypto';
import { clearProviderConfigCache } from '@/lib/settings';

/**
 * Encryption key rotation (spec 14.10) without downtime.
 *
 * 1. Generate a new 32-byte key and re-encrypt every provider credential with
 *    it into `pendingJson`, tagged with the new key's fingerprint.
 * 2. The operator sets ENCRYPTION_KEY to the new key and redeploys.
 * 3. On the first read after that, the fingerprint matches and the pending copy
 *    is promoted to the live one. Until then the old key keeps working.
 */

export function keyFingerprint(keyBase64: string): string {
  return createHash('sha256').update(Buffer.from(keyBase64, 'base64')).digest('hex').slice(0, 16);
}

export function currentKeyFingerprint(): string {
  return keyFingerprint(process.env.ENCRYPTION_KEY ?? '');
}

export function generateKey(): string {
  return randomBytes(32).toString('base64');
}

function encryptWith(keyBase64: string, plaintext: string): string {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) throw new Error('The new key must be 32 random bytes encoded as base64.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

export type RotationResult = { rotated: number; failed: string[]; fingerprint: string };

/** Step 1: stage every credential under the new key. Nothing breaks yet. */
export async function stageKeyRotation(newKeyBase64: string): Promise<RotationResult> {
  const fingerprint = keyFingerprint(newKeyBase64);
  const rows = await prisma.providerCredential.findMany({ where: { encryptedJson: { not: null } } });
  const failed: string[] = [];
  let rotated = 0;

  for (const row of rows) {
    try {
      const value = decryptJson<Record<string, string>>(row.encryptedJson as string);
      await prisma.providerCredential.update({
        where: { id: row.id },
        data: { pendingJson: encryptWith(newKeyBase64, JSON.stringify(value)), pendingKeyFp: fingerprint },
      });
      rotated++;
    } catch {
      failed.push(row.provider);
    }
  }

  return { rotated, failed, fingerprint };
}

/** Step 3: called on read; promotes staged copies once the env key matches. */
export async function promotePendingKey(): Promise<number> {
  const fingerprint = currentKeyFingerprint();
  const rows = await prisma.providerCredential.findMany({ where: { pendingKeyFp: fingerprint } });
  for (const row of rows) {
    await prisma.providerCredential.update({
      where: { id: row.id },
      data: { encryptedJson: row.pendingJson, pendingJson: null, pendingKeyFp: null },
    });
  }
  if (rows.length) clearProviderConfigCache();
  return rows.length;
}

export async function rotationStatus(): Promise<{ pending: number; fingerprint: string | null }> {
  const rows = await prisma.providerCredential.findMany({
    where: { pendingKeyFp: { not: null } },
    select: { pendingKeyFp: true },
  });
  return { pending: rows.length, fingerprint: rows[0]?.pendingKeyFp ?? null };
}
