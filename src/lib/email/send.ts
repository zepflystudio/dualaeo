import { prisma } from '../db';
import { appUrl, isProduction } from '../env';
import { getProviderConfig } from '../settings';
import {
  isTransactional,
  renderEmail,
  unsubscribeUrl,
  type EmailPayloads,
  type EmailTemplateName,
} from './render';

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  template: string;
  workspaceId?: string | null;
};

export type SendEmailResult = {
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  skipped?: 'unsubscribed';
};

async function sendWithResend(input: SendEmailInput): Promise<SendEmailResult | null> {
  const config = await getProviderConfig('resend');
  if (!config.apiKey || !config.fromEmail) return null;

  const { Resend } = await import('resend');
  const client = new Resend(config.apiKey);
  const from = config.fromName ? `${config.fromName} <${config.fromEmail}>` : config.fromEmail;

  const result = await client.emails.send({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    ...(config.replyTo ? { replyTo: config.replyTo } : {}),
    // One-click unsubscribe for the mail clients that honour it.
    ...(isTransactional(input.template)
      ? {}
      : {
          headers: {
            'List-Unsubscribe': `<${unsubscribeUrl(input.to)}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }),
  });

  if (result.error) return { ok: false, provider: 'resend', error: result.error.message };
  return { ok: true, provider: 'resend', messageId: result.data?.id };
}

async function sendWithGmail(input: SendEmailInput): Promise<SendEmailResult | null> {
  const config = await getProviderConfig('gmail_smtp');
  if (!config.user || !config.appPassword) return null;

  const { createTransport } = await import('nodemailer');
  const transport = createTransport({
    service: 'gmail',
    auth: { user: config.user, pass: config.appPassword },
  });
  const info = await transport.sendMail({
    from: config.user,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    ...(isTransactional(input.template)
      ? {}
      : { list: { unsubscribe: { url: unsubscribeUrl(input.to), comment: 'Unsubscribe' } } }),
  });
  return { ok: true, provider: 'gmail_smtp', messageId: info.messageId };
}

function logToConsole(input: SendEmailInput): SendEmailResult {
  if (!isProduction()) {
    console.info(`\n[email:${input.template}] to=${input.to} subject=${input.subject}`);
    console.info(
      (input.text ?? input.html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 500),
    );
  }
  return { ok: true, provider: 'console' };
}

async function hasUnsubscribed(email: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: { unsubscribedAt: true },
  });
  return Boolean(user?.unsubscribedAt);
}

/**
 * Resend first, Gmail SMTP as fallback, console in development. Every send is
 * logged; non-transactional mail is suppressed for anyone who opted out.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  if (!isTransactional(input.template) && (await hasUnsubscribed(input.to))) {
    await logSend(input, { ok: true, provider: 'suppressed', skipped: 'unsubscribed' });
    return { ok: true, provider: 'suppressed', skipped: 'unsubscribed' };
  }

  let result: SendEmailResult;
  try {
    result = (await sendWithResend(input)) ?? (await sendWithGmail(input)) ?? logToConsole(input);
  } catch (error) {
    result = {
      ok: false,
      provider: 'unknown',
      error: error instanceof Error ? error.message : String(error),
    };
  }

  await logSend(input, result);
  return result;
}

async function logSend(input: SendEmailInput, result: SendEmailResult): Promise<void> {
  await prisma.emailLog
    .create({
      data: {
        to: input.to,
        template: input.template,
        subject: input.subject,
        provider: result.provider,
        status: result.ok ? 'SENT' : 'FAILED',
        providerMessageId: result.messageId ?? null,
        error: result.error ?? null,
        workspaceId: input.workspaceId ?? null,
      },
    })
    .catch(() => undefined);
}

/** Renders a React Email template and sends it. This is the path all jobs use. */
export async function sendTemplate<T extends EmailTemplateName>(input: {
  to: string;
  template: T;
  payload: EmailPayloads[T];
  workspaceId?: string | null;
}): Promise<SendEmailResult> {
  const rendered = await renderEmail({
    template: input.template,
    payload: input.payload,
    recipient: input.to,
  });

  return sendEmail({
    to: input.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    template: input.template,
    workspaceId: input.workspaceId,
  });
}

export async function sendMagicLinkEmail({ to, url }: { to: string; url: string }): Promise<void> {
  await sendTemplate({ to, template: 'magic-link', payload: { url } });
}

export { appUrl };
