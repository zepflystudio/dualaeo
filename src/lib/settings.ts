import { prisma } from './db';
import { decryptJson, encryptJson, scrubSecrets } from './crypto';
import { getProviderDefinition, PROVIDER_KEYS } from './providers/registry';
import type { CredentialStatus } from '@/generated/prisma/enums';

export type ProviderConfig = Record<string, string>;

type CacheEntry = { value: ProviderConfig; expiresAt: number };

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, CacheEntry>();

/** Per-process, 60-second cache. No Redis anywhere in this system. */
export function clearProviderConfigCache(provider?: string): void {
  if (provider) cache.delete(provider);
  else cache.clear();
}

function envFallback(provider: string): ProviderConfig {
  const definition = getProviderDefinition(provider);
  const config: ProviderConfig = {};
  for (const field of definition.fields) {
    const value = field.envKey ? process.env[field.envKey] : undefined;
    if (value) config[field.name] = value;
  }
  return config;
}

/**
 * Reads a provider's credentials: database first (AES-256-GCM encrypted),
 * falling back to an environment variable of the same name per field.
 */
export async function getProviderConfig(provider: string): Promise<ProviderConfig> {
  const cached = cache.get(provider);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const fallback = envFallback(provider);
  let stored: ProviderConfig = {};

  const row = await prisma.providerCredential.findUnique({ where: { provider } });
  if (row) {
    // Key rotation: a copy staged under the new key wins once ENCRYPTION_KEY matches it.
    const { currentKeyFingerprint, promotePendingKey } = await import('@/lib/security/rotate');
    const staged = row.pendingJson && row.pendingKeyFp === currentKeyFingerprint();
    const payload = staged ? (row.pendingJson as string) : row.encryptedJson;
    if (payload) {
      try {
        stored = decryptJson<ProviderConfig>(payload);
      } catch {
        stored = {};
      }
    }
    if (staged) await promotePendingKey().catch(() => 0);
  }

  const merged: ProviderConfig = { ...fallback };
  for (const [key, value] of Object.entries(stored)) {
    if (value !== '' && value !== undefined && value !== null) merged[key] = value;
  }

  cache.set(provider, { value: merged, expiresAt: Date.now() + CACHE_TTL_MS });
  return merged;
}

/** Merges new values into a provider's stored config. Empty strings are ignored. */
export async function setProviderConfig(
  provider: string,
  values: ProviderConfig,
): Promise<ProviderConfig> {
  getProviderDefinition(provider);

  const existingRow = await prisma.providerCredential.findUnique({ where: { provider } });
  let existing: ProviderConfig = {};
  if (existingRow?.encryptedJson) {
    try {
      existing = decryptJson<ProviderConfig>(existingRow.encryptedJson);
    } catch {
      existing = {};
    }
  }

  const next: ProviderConfig = { ...existing };
  for (const [key, value] of Object.entries(values)) {
    if (value === '') delete next[key];
    else next[key] = value;
  }

  const status: CredentialStatus = Object.keys(next).length > 0 ? 'CONNECTED' : 'NOT_SET';

  await prisma.providerCredential.upsert({
    where: { provider },
    create: { provider, encryptedJson: encryptJson(next), status },
    update: { encryptedJson: encryptJson(next), status },
  });

  clearProviderConfigCache(provider);
  return next;
}

export async function recordProviderTest(
  provider: string,
  ok: boolean,
  message: string,
): Promise<void> {
  await prisma.providerCredential.upsert({
    where: { provider },
    create: {
      provider,
      status: ok ? 'CONNECTED' : 'ERROR',
      lastTestedAt: new Date(),
      lastTestResult: scrubSecrets(message).slice(0, 500),
    },
    update: {
      status: ok ? 'CONNECTED' : 'ERROR',
      lastTestedAt: new Date(),
      lastTestResult: scrubSecrets(message).slice(0, 500),
    },
  });
  clearProviderConfigCache(provider);
}

export async function listProviderCredentials() {
  const rows = await prisma.providerCredential.findMany({
    where: { provider: { in: PROVIDER_KEYS } },
  });
  return new Map(rows.map((row) => [row.provider, row]));
}

// ───────────────────────────── AppSetting ─────────────────────────────

const settingCache = new Map<string, CacheEntry & { value: unknown }>();

export function clearSettingCache(key?: string): void {
  if (key) settingCache.delete(key);
  else settingCache.clear();
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const cached = settingCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value as T;

  const row = await prisma.appSetting.findUnique({ where: { key } });
  const value = (row?.valueJson ?? fallback) as T;
  settingCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS } as CacheEntry & {
    value: unknown;
  });
  return value;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, valueJson: value as object },
    update: { valueJson: value as object },
  });
  clearSettingCache(key);
}

export const SETTING_KEYS = {
  defaultGatewayByCurrency: 'payments.defaultGatewayByCurrency',
  shopifyEnabled: 'features.shopifyEnabled',
  /** Free-check recipe: prompt count, engines in order, cache TTL, on/off (spec 12.1). */
  freeCheck: 'freeCheck',
  /** Seed scans for data-gated pages: questions per pair, engines (spec 11.4). */
  seedScan: 'seedScan',
} as const;
