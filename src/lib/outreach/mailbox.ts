import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { appUrl, isAiMock } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import { createInstallToken, verifyInstallToken } from '@/lib/integrations/install-token';
import { readIntegration, saveIntegration, mergeIntegrationMeta } from '@/lib/integrations/credentials';
import { getFreshAccessToken, getGoogleTokens } from '@/lib/integrations/google';

/**
 * The client's own mailbox (spec 20, A7). Outreach is sent as the client,
 * from their domain, one message at a time — never from ours. Gmail uses the
 * Google OAuth connection (kind GMAIL); Outlook uses Microsoft Graph.
 */
export type MailboxKind = 'GMAIL' | 'OUTLOOK';

export type SendInput = { to: string; subject: string; text: string; threadId?: string | null; inReplyTo?: string | null };
export type SendResult = { messageId: string; threadId: string };

export async function connectedMailbox(workspaceId: string): Promise<{ kind: MailboxKind; from: string } | null> {
  const rows = await prisma.integration.findMany({ where: { workspaceId, kind: { in: ['GMAIL', 'OUTLOOK'] }, status: 'CONNECTED' } });
  const row = rows.find((integration) => integration.kind === 'GMAIL') ?? rows[0];
  if (!row) return null;
  const meta = (row.meta ?? {}) as { email?: string };
  return { kind: row.kind as MailboxKind, from: meta.email ?? '' };
}

/** RFC 822 message, base64url, as Gmail's send endpoint wants it. Pure. */
export function rfc822(input: SendInput & { from: string }): string {
  const encodeHeader = (value: string) => (/^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value).toString('base64')}?=`);
  const lines = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${encodeHeader(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    ...(input.inReplyTo ? [`In-Reply-To: ${input.inReplyTo}`, `References: ${input.inReplyTo}`] : []),
    '',
    input.text,
  ];
  return Buffer.from(lines.join('\r\n')).toString('base64url');
}

async function gmailSend(workspaceId: string, from: string, input: SendInput): Promise<SendResult> {
  const tokens = await getGoogleTokens(workspaceId, 'GMAIL');
  if (!tokens) throw new Error('Gmail is not connected.');
  if (tokens.mock) return { messageId: `mock-${Date.now()}`, threadId: input.threadId ?? `mock-thread-${Date.now()}` };
  const accessToken = await getFreshAccessToken(workspaceId, 'GMAIL');
  if (!accessToken) throw new Error('Could not refresh the Gmail token.');
  return withTimeout(20_000, async (signal) => {
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      signal,
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ raw: rfc822({ ...input, from }), ...(input.threadId ? { threadId: input.threadId } : {}) }),
    });
    if (!response.ok) throw new Error(`Gmail returned ${response.status}.`);
    const body = (await response.json()) as { id: string; threadId: string };
    return { messageId: body.id, threadId: body.threadId };
  });
}

/** Messages in a Gmail thread that did not come from the sender: a reply. */
async function gmailHasReply(workspaceId: string, threadId: string, from: string): Promise<boolean> {
  const tokens = await getGoogleTokens(workspaceId, 'GMAIL');
  if (!tokens || tokens.mock) return false;
  const accessToken = await getFreshAccessToken(workspaceId, 'GMAIL');
  if (!accessToken) return false;
  return withTimeout(15_000, async (signal) => {
    const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/threads/${threadId}?format=metadata&metadataHeaders=From`, {
      signal,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { messages?: { payload?: { headers?: { name: string; value: string }[] } }[] };
    return (body.messages ?? []).some((message) => {
      const sender = message.payload?.headers?.find((header) => header.name.toLowerCase() === 'from')?.value ?? '';
      return sender && !sender.toLowerCase().includes(from.toLowerCase());
    });
  });
}

// ───────────────────────────── Outlook (Microsoft Graph) ─────────────────────────────

type OutlookCredentials = { accessToken: string; refreshToken: string; expiresAt: number };

export const MICROSOFT_SCOPES = ['offline_access', 'User.Read', 'Mail.Send', 'Mail.ReadBasic'];

export function microsoftRedirectUri(): string {
  return `${appUrl()}/api/integrations/microsoft/callback`;
}

async function microsoftApp(): Promise<{ clientId: string; clientSecret: string; tenant: string }> {
  const config = await getProviderConfig('microsoft');
  if (!config.clientId || !config.clientSecret) throw new Error('The Microsoft app is not set up in /admin/integrations.');
  return { clientId: config.clientId, clientSecret: config.clientSecret, tenant: config.tenant || 'common' };
}

export async function microsoftAuthorizeUrl(workspaceId: string): Promise<string> {
  const app = await microsoftApp();
  const params = new URLSearchParams({
    client_id: app.clientId,
    response_type: 'code',
    redirect_uri: microsoftRedirectUri(),
    response_mode: 'query',
    scope: MICROSOFT_SCOPES.join(' '),
    state: createInstallToken(workspaceId, 'oauth-state', 15 * 60 * 1000),
  });
  return `https://login.microsoftonline.com/${app.tenant}/oauth2/v2.0/authorize?${params.toString()}`;
}

async function tokenRequest(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
  const app = await microsoftApp();
  return withTimeout(20_000, async (signal) => {
    const response = await fetch(`https://login.microsoftonline.com/${app.tenant}/oauth2/v2.0/token`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: microsoftRedirectUri(), scope: MICROSOFT_SCOPES.join(' '), ...body }),
    });
    if (!response.ok) throw new Error(`Microsoft returned ${response.status}.`);
    return (await response.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  });
}

export async function completeMicrosoftConnect(params: URLSearchParams): Promise<{ workspaceId: string; email: string }> {
  const claim = verifyInstallToken(params.get('state') ?? '', 'oauth-state');
  if (!claim) throw new Error('This sign-in link has expired. Start again from your dashboard.');
  const code = params.get('code');
  if (!code) throw new Error(params.get('error_description') ?? 'Microsoft did not send a code.');
  const token = await tokenRequest({ grant_type: 'authorization_code', code });
  const me = await withTimeout(15_000, async (signal) => {
    const response = await fetch('https://graph.microsoft.com/v1.0/me', { signal, headers: { authorization: `Bearer ${token.access_token}` } });
    return (await response.json()) as { mail?: string; userPrincipalName?: string };
  });
  const email = me.mail ?? me.userPrincipalName ?? '';
  await saveIntegration<OutlookCredentials>({
    workspaceId: claim.workspaceId,
    kind: 'OUTLOOK',
    credentials: { accessToken: token.access_token, refreshToken: token.refresh_token ?? '', expiresAt: Date.now() + token.expires_in * 1000 },
    meta: { email },
    ok: true,
  });
  return { workspaceId: claim.workspaceId, email };
}

async function outlookToken(workspaceId: string): Promise<string> {
  const integration = await readIntegration<OutlookCredentials>(workspaceId, 'OUTLOOK');
  if (!integration) throw new Error('Outlook is not connected.');
  const { credentials } = integration;
  if (credentials.expiresAt - 60_000 > Date.now()) return credentials.accessToken;
  const token = await tokenRequest({ grant_type: 'refresh_token', refresh_token: credentials.refreshToken });
  await saveIntegration<OutlookCredentials>({
    workspaceId,
    kind: 'OUTLOOK',
    credentials: { accessToken: token.access_token, refreshToken: token.refresh_token ?? credentials.refreshToken, expiresAt: Date.now() + token.expires_in * 1000 },
    meta: integration.meta,
    ok: true,
  });
  return token.access_token;
}

async function outlookSend(workspaceId: string, input: SendInput): Promise<SendResult> {
  const accessToken = await outlookToken(workspaceId);
  const graph = async <T>(path: string, init: { method: string; body?: unknown }) =>
    withTimeout(20_000, async (signal) => {
      const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
        method: init.method,
        signal,
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
      if (!response.ok) throw new Error(`Outlook returned ${response.status}.`);
      const text = await response.text();
      return (text ? JSON.parse(text) : {}) as T;
    });

  // A follow-up is a reply in the same conversation; a first message is a fresh draft.
  const draft = input.inReplyTo
    ? await graph<{ id: string; conversationId: string }>(`/me/messages/${input.inReplyTo}/createReply`, { method: 'POST', body: { comment: input.text } })
    : await graph<{ id: string; conversationId: string }>('/me/messages', {
        method: 'POST',
        body: { subject: input.subject, body: { contentType: 'Text', content: input.text }, toRecipients: [{ emailAddress: { address: input.to } }] },
      });
  await graph(`/me/messages/${draft.id}/send`, { method: 'POST' });
  return { messageId: draft.id, threadId: draft.conversationId };
}

async function outlookHasReply(workspaceId: string, conversationId: string, from: string): Promise<boolean> {
  const accessToken = await outlookToken(workspaceId).catch(() => null);
  if (!accessToken) return false;
  return withTimeout(15_000, async (signal) => {
    const filter = encodeURIComponent(`conversationId eq '${conversationId.replace(/'/g, "''")}'`);
    const response = await fetch(`https://graph.microsoft.com/v1.0/me/messages?$filter=${filter}&$select=from&$top=20`, {
      signal,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { value?: { from?: { emailAddress?: { address?: string } } }[] };
    return (body.value ?? []).some((message) => {
      const sender = message.from?.emailAddress?.address ?? '';
      return sender && sender.toLowerCase() !== from.toLowerCase();
    });
  });
}

// ───────────────────────────── one entry point ─────────────────────────────

export async function sendFromMailbox(workspaceId: string, input: SendInput): Promise<SendResult> {
  const mailbox = await connectedMailbox(workspaceId);
  if (!mailbox) {
    if (isAiMock()) return { messageId: `mock-${Date.now()}`, threadId: input.threadId ?? `mock-thread-${Date.now()}` };
    throw new Error('No mailbox is connected for outreach.');
  }
  return mailbox.kind === 'GMAIL' ? gmailSend(workspaceId, mailbox.from, input) : outlookSend(workspaceId, input);
}

export async function threadHasReply(workspaceId: string, threadId: string): Promise<boolean> {
  const mailbox = await connectedMailbox(workspaceId);
  if (!mailbox) return false;
  return mailbox.kind === 'GMAIL' ? gmailHasReply(workspaceId, threadId, mailbox.from) : outlookHasReply(workspaceId, threadId, mailbox.from);
}

/** Records the Gmail address once after OAuth, so replies can be told apart from our own messages. */
export async function rememberGmailAddress(workspaceId: string): Promise<void> {
  const tokens = await getGoogleTokens(workspaceId, 'GMAIL');
  if (!tokens || tokens.mock) return;
  const accessToken = await getFreshAccessToken(workspaceId, 'GMAIL');
  if (!accessToken) return;
  const profile = await withTimeout(15_000, async (signal) => {
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { signal, headers: { authorization: `Bearer ${accessToken}` } });
    return response.ok ? ((await response.json()) as { emailAddress?: string }) : {};
  });
  const integration = await prisma.integration.findUnique({ where: { workspaceId_kind: { workspaceId, kind: 'GMAIL' } } });
  if (integration && profile.emailAddress) await mergeIntegrationMeta(integration.id, { email: profile.emailAddress });
}
