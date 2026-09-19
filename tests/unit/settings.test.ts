import { afterAll, beforeEach, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '@/lib/db';
import { testProviderConnection } from '@/lib/providers/test-connection';
import { PROVIDERS, getProviderDefinition } from '@/lib/providers';
import { clearProviderConfigCache, getProviderConfig, setProviderConfig } from '@/lib/settings';
import { describeDb } from '../helpers/db';

const PROVIDER = 'openrouter';

describeDb('getProviderConfig()', () => {
  beforeEach(async () => {
    await prisma.providerCredential.deleteMany({ where: { provider: PROVIDER } });
    clearProviderConfigCache();
    delete process.env.OPENROUTER_API_KEY;
  });

  afterAll(async () => {
    await prisma.providerCredential.deleteMany({ where: { provider: PROVIDER } });
    clearProviderConfigCache();
    await disconnectPrisma();
  });

  it('falls back to the env var of the same name when the DB is empty', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-from-env';
    const config = await getProviderConfig(PROVIDER);
    expect(config.apiKey).toBe('sk-or-from-env');
  });

  it('prefers the encrypted database value over the env var', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-from-env';
    await setProviderConfig(PROVIDER, { apiKey: 'sk-or-from-db' });
    const config = await getProviderConfig(PROVIDER);
    expect(config.apiKey).toBe('sk-or-from-db');
  });

  it('stores the secret encrypted, never as plaintext', async () => {
    await setProviderConfig(PROVIDER, { apiKey: 'sk-or-super-secret' });
    const row = await prisma.providerCredential.findUnique({ where: { provider: PROVIDER } });
    expect(row?.encryptedJson).toBeTruthy();
    expect(row?.encryptedJson).not.toContain('sk-or-super-secret');
    expect(row?.encryptedJson?.startsWith('v1:')).toBe(true);
    expect(row?.status).toBe('CONNECTED');
  });

  it('merges partial saves and drops fields set to empty', async () => {
    await setProviderConfig(PROVIDER, { apiKey: 'key-1', scanModel: 'openai/gpt-4o-mini' });
    await setProviderConfig(PROVIDER, { scanModel: 'anthropic/claude-3.5-sonnet' });
    expect(await getProviderConfig(PROVIDER)).toMatchObject({
      apiKey: 'key-1',
      scanModel: 'anthropic/claude-3.5-sonnet',
    });

    await setProviderConfig(PROVIDER, { scanModel: '' });
    expect((await getProviderConfig(PROVIDER)).scanModel).toBeUndefined();
  });

  it('serves the cached value for 60s and refreshes after an explicit clear', async () => {
    await setProviderConfig(PROVIDER, { apiKey: 'cached-key' });
    expect((await getProviderConfig(PROVIDER)).apiKey).toBe('cached-key');

    await prisma.providerCredential.deleteMany({ where: { provider: PROVIDER } });
    expect((await getProviderConfig(PROVIDER)).apiKey).toBe('cached-key');

    clearProviderConfigCache(PROVIDER);
    expect((await getProviderConfig(PROVIDER)).apiKey).toBeUndefined();
  });

  it('reports missing required fields instead of calling the provider', async () => {
    const result = await testProviderConnection(PROVIDER);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('API key');
  });

  it('passes the mock test once the required fields are stored', async () => {
    await setProviderConfig(PROVIDER, { apiKey: 'sk-or-test' });
    const result = await testProviderConnection(PROVIDER);
    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/Mock OK/);
  });
});

it('every provider definition is coherent', () => {
  const keys = new Set<string>();
  for (const provider of PROVIDERS) {
    expect(keys.has(provider.key)).toBe(false);
    keys.add(provider.key);
    expect(provider.fields.length).toBeGreaterThan(0);
    expect(provider.dashboardUrl.startsWith('https://')).toBe(true);
    for (const field of provider.fields) {
      // Anything secret must be masked in the UI and have an env fallback name.
      if (field.secret) expect(field.type).toBe('password');
      expect(field.envKey).toBeTruthy();
    }
  }
  expect(getProviderDefinition('stripe').label).toBe('Stripe');
  expect(() => getProviderDefinition('nope')).toThrow(/Unknown provider/);
});
