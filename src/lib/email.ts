import { prisma } from './db';
import { appUrl, isProduction } from './env';
import { getProviderConfig } from './settings';

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  template: string;
  workspaceId?: string | null;
};

export type SendEmailResult = { ok: boolean; provider: string; messageId?: string; error?: string };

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
  });
  return { ok: true, provider: 'gmail_smtp', messageId: info.messageId };
}

/**
 * Resend first, Gmail SMTP as fallback. With neither configured the email is
 * logged to the console so local development still works end to end.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  let result: SendEmailResult;

  try {
    result =
      (await sendWithResend(input)) ??
      (await sendWithGmail(input)) ??
      logToConsole(input);
  } catch (error) {
    result = {
      ok: false,
      provider: 'unknown',
      error: error instanceof Error ? error.message : String(error),
    };
  }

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

  return result;
}

function logToConsole(input: SendEmailInput): SendEmailResult {
  if (!isProduction()) {
    console.info(`\n[email:${input.template}] to=${input.to} subject=${input.subject}`);
    console.info(input.text ?? input.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  return { ok: true, provider: 'console' };
}

export async function sendMagicLinkEmail({ to, url }: { to: string; url: string }): Promise<void> {
  await sendEmail({
    to,
    template: 'magic-link',
    subject: 'Your sign-in link',
    text: `Sign in to AEO Platform: ${url}\n\nThis link expires in 15 minutes.`,
    html: `<p>Sign in to AEO Platform:</p><p><a href="${url}">${url}</a></p><p>This link expires in 15 minutes. If you did not request it you can ignore this email.</p><p>${appUrl()}</p>`,
  });
}
