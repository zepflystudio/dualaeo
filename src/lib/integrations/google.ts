import { createHmac } from 'node:crypto';
import { decryptJson, encryptJson, randomToken, safeEqual } from '@/lib/crypto';
import { prisma } from '@/lib/db';
import { appUrl, isAiMock, requireEnv } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import { withTimeout } from '@/lib/concurrency';
import type { IntegrationKind } from '@/generated/prisma/enums';

export type GoogleKind = Extract<IntegrationKind, 'GSC' | 'GBP' | 'GMAIL'>;

export type GoogleTokens = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scope: string;
  mock?: boolean;
};

/** Read-only for Search Console; posting rights for Business Profile. */
export const GOOGLE_SCOPES: Record<GoogleKind, string[]> = {
  GSC: ['https://www.googleapis.com/auth/webmasters.readonly'],
  GBP: ['https://www.googleapis.com/auth/business.manage'],
  // Outreach from the client's own mailbox (spec 20, A7): send, and read thread metadata to stop on a reply.
  GMAIL: [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.metadata',
    'https://www.googleapis.com/auth/userinfo.email',
  ],
};

export const GOOGLE_KIND_LABEL: Record<GoogleKind, string> = {
  GSC: 'Google Search Console',
  GBP: 'Google Business Profile',
  GMAIL: 'Gmail',
};

export function googleRedirectUri(): string {
  return `${appUrl()}/api/integrations/google/callback`;
}

// ───────────────────────────── state token ─────────────────────────────

export type OAuthState = { workspaceId: string; kind: GoogleKind; nonce: string; expiresAt: number };

function signState(payload: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET')).update(payload).digest('base64url');
}

/** Signed so a third party cannot start an OAuth flow against someone else's workspace. */
export function encodeState(state: OAuthState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString('base64url');
  return `${payload}.${signState(payload)}`;
}

export function decodeState(value: string | null): OAuthState | null {
  if (!value) return null;
  const [payload, signature] = value.split('.');
  if (!payload || !signature) return null;
  if (!safeEqual(signState(payload), signature)) return null;

  try {
    const state = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as OAuthState;
    if (!state.workspaceId || !['GSC', 'GBP', 'GMAIL'].includes(state.kind)) return null;
    if (state.expiresAt <= Date.now()) return null;
    return state;
  } catch {
    return null;
  }
}

// ────────────────────────────── authorise ──────────────────────────────

export type AuthorizeResult =
  | { mode: 'redirect'; url: string }
  | { mode: 'mock'; reason: string };

/**
 * Builds the Google consent URL. When Google is not configured (or AI_MOCK=1)
 * the caller connects a clearly-marked mock instead, so the whole flow stays
 * testable without real credentials.
 */
export async function buildAuthorizeUrl(input: {
  workspaceId: string;
  kind: GoogleKind;
}): Promise<AuthorizeResult> {
  const config = await getProviderConfig('google_oauth').catch(
    () => ({}) as Record<string, string>,
  );

  if (isAiMock() || !config.clientId || !config.clientSecret) {
    return {
      mode: 'mock',
      reason: isAiMock()
        ? 'AI_MOCK is on, so we connected a simulated account.'
        : 'Google OAuth is not configured in /admin/integrations, so we connected a simulated account.',
    };
  }

  const state = encodeState({
    workspaceId: input.workspaceId,
    kind: input.kind,
    nonce: randomToken(12),
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', googleRedirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GOOGLE_SCOPES[input.kind].join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('state', state);

  return { mode: 'redirect', url: url.toString() };
}

export async function exchangeCode(input: {
  code: string;
  kind: GoogleKind;
}): Promise<GoogleTokens> {
  const config = await getProviderConfig('google_oauth');
  if (!config.clientId || !config.clientSecret) throw new Error('Google OAuth is not configured.');

  const body = await withTimeout(20_000, async (signal) => {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: input.code,
        grant_type: 'authorization_code',
        redirect_uri: googleRedirectUri(),
      }),
    });
    if (!response.ok) throw new Error(`Google token exchange failed (${response.status}).`);
    return (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
  });

  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? null,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    scope: body.scope ?? GOOGLE_SCOPES[input.kind].join(' '),
  };
}

export function mockTokens(kind: GoogleKind): GoogleTokens {
  return {
    accessToken: `mock-access-${randomToken(8)}`,
    refreshToken: `mock-refresh-${randomToken(8)}`,
    expiresAt: Date.now() + 3600 * 1000,
    scope: GOOGLE_SCOPES[kind].join(' '),
    mock: true,
  };
}

// ─────────────────────────────── storage ───────────────────────────────

export async function saveGoogleConnection(input: {
  workspaceId: string;
  kind: GoogleKind;
  tokens: GoogleTokens;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const data = {
    status: 'CONNECTED' as const,
    encryptedCredentials: encryptJson(input.tokens),
    meta: {
      ...(input.meta ?? {}),
      mock: Boolean(input.tokens.mock),
      scope: input.tokens.scope,
    },
    lastCheckedAt: new Date(),
    lastError: null,
  };

  await prisma.integration.upsert({
    where: { workspaceId_kind: { workspaceId: input.workspaceId, kind: input.kind } },
    create: { workspaceId: input.workspaceId, kind: input.kind, ...data },
    update: data,
  });
}

export async function getGoogleTokens(
  workspaceId: string,
  kind: GoogleKind,
): Promise<GoogleTokens | null> {
  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId, kind } },
  });
  if (!integration?.encryptedCredentials) return null;

  try {
    return decryptJson<GoogleTokens>(integration.encryptedCredentials);
  } catch {
    return null;
  }
}

/** Refreshes the access token when it is within a minute of expiring. */
export async function getFreshAccessToken(
  workspaceId: string,
  kind: GoogleKind,
): Promise<string | null> {
  const tokens = await getGoogleTokens(workspaceId, kind);
  if (!tokens) return null;
  if (tokens.mock) return tokens.accessToken;
  if (tokens.expiresAt - 60_000 > Date.now()) return tokens.accessToken;
  if (!tokens.refreshToken) return null;

  const config = await getProviderConfig('google_oauth');
  if (!config.clientId || !config.clientSecret) return null;

  try {
    const body = await withTimeout(20_000, async (signal) => {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          refresh_token: tokens.refreshToken!,
          grant_type: 'refresh_token',
        }),
      });
      if (!response.ok) throw new Error(`Google refresh failed (${response.status}).`);
      return (await response.json()) as { access_token: string; expires_in?: number };
    });

    const refreshed: GoogleTokens = {
      ...tokens,
      accessToken: body.access_token,
      expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    };
    await saveGoogleConnection({ workspaceId, kind, tokens: refreshed });
    return refreshed.accessToken;
  } catch (error) {
    await prisma.integration.update({
      where: { workspaceId_kind: { workspaceId, kind } },
      data: {
        status: 'ERROR',
        lastError: error instanceof Error ? error.message : String(error),
        lastCheckedAt: new Date(),
      },
    });
    return null;
  }
}

export async function disconnectGoogle(workspaceId: string, kind: GoogleKind): Promise<void> {
  await prisma.integration.updateMany({
    where: { workspaceId, kind },
    data: {
      status: 'NOT_CONNECTED',
      encryptedCredentials: null,
      meta: {},
      lastCheckedAt: new Date(),
      lastError: null,
    },
  });
}
