import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { publishAsset } from '@/lib/assets/publish';
import { disconnectPrisma, prisma } from '@/lib/db';
import { encryptJson } from '@/lib/crypto';
import {
  decodeState,
  encodeState,
  GOOGLE_SCOPES,
  getGoogleTokens,
  mockTokens,
  saveGoogleConnection,
} from '@/lib/integrations/google';
import { publishGbpPost } from '@/lib/integrations/gbp';
import { fetchTopQueries } from '@/lib/integrations/gsc';
import { normalizeSiteUrl, signRequest } from '@/lib/integrations/wordpress';
import { describeDb, uniqueSuffix } from '../helpers/db';

const suffix = uniqueSuffix();
const KEY = 'test-connection-key-1234567890';

let workspaceId: string;

describe('WordPress request signing', () => {
  it('signs timestamp.nonce.body the way the plugin verifies it', () => {
    const body = JSON.stringify({ type: 'SCHEMA' });
    const { signature, timestamp, nonce } = signRequest(body, KEY);

    // This is the exact expression in class-aeo-rest.php.
    const expected = createHmac('sha256', KEY)
      .update(`${timestamp}.${nonce}.${body}`)
      .digest('hex');

    expect(signature).toBe(expected);
    expect(signature).toHaveLength(64);
  });

  it('produces a fresh nonce every time, so a request cannot be replayed', () => {
    const body = '{}';
    const first = signRequest(body, KEY);
    const second = signRequest(body, KEY);
    expect(first.nonce).not.toBe(second.nonce);
    expect(first.signature).not.toBe(second.signature);
  });

  it('a different key produces a different signature', () => {
    const body = '{}';
    const now = new Date();
    const a = signRequest(body, KEY, now);
    const b = createHmac('sha256', 'other-key').update(`${a.timestamp}.${a.nonce}.${body}`).digest('hex');
    expect(a.signature).not.toBe(b);
  });

  it('normalises whatever the client pastes as a site URL', () => {
    expect(normalizeSiteUrl('example.com')).toBe('https://example.com');
    expect(normalizeSiteUrl('https://example.com/')).toBe('https://example.com');
    expect(normalizeSiteUrl('  http://example.com/wp-admin  ')).toBe('http://example.com');
  });
});

describe('Google OAuth state', () => {
  it('round-trips a signed state', () => {
    const state = {
      workspaceId: 'ws1',
      kind: 'GSC' as const,
      nonce: 'n',
      expiresAt: Date.now() + 60_000,
    };
    expect(decodeState(encodeState(state))).toEqual(state);
  });

  it('rejects tampering, bad signatures and expiry', () => {
    const state = {
      workspaceId: 'ws1',
      kind: 'GBP' as const,
      nonce: 'n',
      expiresAt: Date.now() + 60_000,
    };
    const encoded = encodeState(state);
    const [payload, signature] = encoded.split('.');

    const swapped = Buffer.from(
      JSON.stringify({ ...state, workspaceId: 'someone-elses-workspace' }),
    ).toString('base64url');

    expect(decodeState(`${swapped}.${signature}`)).toBeNull();
    expect(decodeState(`${payload}.wrong`)).toBeNull();
    expect(decodeState(null)).toBeNull();
    expect(
      decodeState(encodeState({ ...state, expiresAt: Date.now() - 1000 })),
    ).toBeNull();
  });

  it('asks for read-only Search Console and posting rights for Business Profile', () => {
    expect(GOOGLE_SCOPES.GSC).toEqual(['https://www.googleapis.com/auth/webmasters.readonly']);
    expect(GOOGLE_SCOPES.GBP).toEqual(['https://www.googleapis.com/auth/business.manage']);
  });
});

describe('WordPress plugin source', () => {
  const pluginDir = path.join(process.cwd(), 'wordpress-plugin', 'aeo-platform');

  it('guards every PHP file against direct access', async () => {
    const files = [
      'aeo-platform.php',
      'includes/class-aeo-rest.php',
      'includes/class-aeo-settings.php',
      'includes/class-aeo-publisher.php',
      'includes/class-aeo-output.php',
      'includes/class-aeo-ops.php',
      'includes/class-aeo-connect.php',
    ];
    for (const file of files) {
      const source = await readFile(path.join(pluginDir, file), 'utf8');
      expect(source).toContain("defined( 'ABSPATH' )");
    }
  });

  it('verifies signatures in constant time and rejects stale requests', async () => {
    const rest = await readFile(path.join(pluginDir, 'includes/class-aeo-rest.php'), 'utf8');
    expect(rest).toContain('hash_equals');
    expect(rest).toContain("hash_hmac( 'sha256'");
    expect(rest).toContain('MAX_SKEW');
    // Every route must be behind the signature check: one signed permission callback per registered route.
    const routes = rest.match(/register_rest_route\(/g) ?? [];
    expect(routes.length).toBeGreaterThanOrEqual(4);
    expect(rest.match(/'permission_callback' => array\( \$this, 'verify_signature' \)/g)).toHaveLength(routes.length);
  });

  it('never asks for a password and says so in the readme', async () => {
    const readme = await readFile(path.join(pluginDir, 'readme.txt'), 'utf8');
    expect(readme).toMatch(/never receives or stores your WordPress password/i);
  });
});

describeDb('integration publishing', () => {
  beforeAll(async () => {
    const workspace = await prisma.workspace.create({
      data: {
        name: `Integrations ${suffix}`,
        domain: `integrations-${suffix}.test.local`,
        city: 'Austin',
        region: 'TX',
        isLocalBusiness: true,
        planId: (await prisma.plan.findUniqueOrThrow({ where: { key: 'growth' } })).id,
      },
    });
    workspaceId = workspace.id;
  });

  afterAll(async () => {
    await prisma.asset.deleteMany({ where: { workspaceId } });
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await disconnectPrisma();
  });

  it('stores Google tokens encrypted', async () => {
    await saveGoogleConnection({ workspaceId, kind: 'GBP', tokens: mockTokens('GBP') });

    const row = await prisma.integration.findUniqueOrThrow({
      where: { workspaceId_kind: { workspaceId, kind: 'GBP' } },
    });
    expect(row.status).toBe('CONNECTED');
    expect(row.encryptedCredentials).toMatch(/^v1:/);
    expect(row.encryptedCredentials).not.toContain('mock-access');

    const tokens = await getGoogleTokens(workspaceId, 'GBP');
    expect(tokens?.mock).toBe(true);
    expect(tokens?.accessToken).toMatch(/^mock-access-/);
  });

  it('publishes a GBP post through the mock connection without calling Google', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const url = await publishGbpPost({
      workspaceId,
      summary: 'Same-week roofing slots in Austin.',
      assetId: 'asset-123',
    });

    expect(url).toBe('https://business.google.com/posts/asset-123');
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('returns mock Search Console rows shaped like the real ones', async () => {
    await saveGoogleConnection({ workspaceId, kind: 'GSC', tokens: mockTokens('GSC') });
    const rows = await fetchTopQueries({ workspaceId });

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(typeof row.query).toBe('string');
      expect(row.clicks).toBeGreaterThanOrEqual(0);
      expect(row.impressions).toBeGreaterThanOrEqual(row.clicks);
    }
  });

  it('routes a GBP asset through the Google transport once connected', async () => {
    const asset = await prisma.asset.create({
      data: {
        workspaceId,
        type: 'GBP_POST',
        title: 'Weekly post',
        content: 'Booked out? We keep same-week slots for emergencies.',
        status: 'CLIENT_APPROVED',
        createdBy: 'system',
      },
    });

    const result = await publishAsset(asset.id);
    expect(result.status).toBe('PUBLISHED');
    expect(result.publishedUrl).toContain('business.google.com');
  });

  it('fails a WordPress publish loudly when the site cannot be reached', async () => {
    await prisma.integration.upsert({
      where: { workspaceId_kind: { workspaceId, kind: 'WORDPRESS' } },
      create: {
        workspaceId,
        kind: 'WORDPRESS',
        status: 'CONNECTED',
        encryptedCredentials: encryptJson({
          siteUrl: 'https://unreachable.test.local',
          connectionKey: KEY,
        }),
      },
      update: {
        status: 'CONNECTED',
        encryptedCredentials: encryptJson({
          siteUrl: 'https://unreachable.test.local',
          connectionKey: KEY,
        }),
      },
    });

    const asset = await prisma.asset.create({
      data: {
        workspaceId,
        type: 'LLMS_TXT',
        title: 'llms.txt',
        content: '# Test',
        status: 'CLIENT_APPROVED',
        createdBy: 'system',
      },
    });

    const result = await publishAsset(asset.id);

    expect(result.status).toBe('FAILED');
    const stored = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(stored.status).toBe('FAILED');

    // A failed publish must surface as an issue, not disappear.
    const issue = await prisma.task.findFirst({
      where: { workspaceId, assetId: asset.id, type: 'ISSUE' },
    });
    expect(issue).not.toBeNull();
    expect(issue!.priority).toBe('HIGH');
  });
});
