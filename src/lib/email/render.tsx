import { render } from '@react-email/render';
import { createHmac } from 'node:crypto';
import { appUrl, requireEnv } from '@/lib/env';
import { safeEqual } from '@/lib/crypto';
import {
  AdminAlertEmail,
  ApprovalNeededEmail,
  AssetPublishedEmail,
  AuditReadyEmail,
  ChangesRequestedEmail,
  DailyDigestEmail,
  FreeCheckReportEmail,
  IntegrationDisconnectedEmail,
  MagicLinkEmail,
  MondayBriefEmail,
  NurtureEmail,
  MonthlyReportEmail,
  PaymentFailedEmail,
  PaymentReceiptEmail,
  PaymentLinkEmail,
  CheckoutReminderEmail,
  ToolResultEmail,
  WelcomeEmail,
  WorkspaceInviteEmail,
  type BaseProps,
} from '@/emails/templates';

export const BRAND_NAME = 'BrandStudio360';

/**
 * Transactional mail is about the recipient's own account and carries no
 * unsubscribe link; everything else does, and is suppressed once they opt out.
 */
export const NON_TRANSACTIONAL = new Set(['monday-brief', 'monthly-report', 'checkout-reminder', 'nurture']);

export function isTransactional(template: string): boolean {
  return !NON_TRANSACTIONAL.has(template);
}

// ───────────────────────────── unsubscribe ─────────────────────────────

function signUnsubscribe(email: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET'))
    .update(`unsubscribe:${email.toLowerCase()}`)
    .digest('base64url');
}

export function unsubscribeUrl(email: string): string {
  const token = signUnsubscribe(email);
  return `${appUrl()}/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`;
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  return safeEqual(signUnsubscribe(email), token);
}

// ─────────────────────────────── rendering ───────────────────────────────

export type EmailPayloads = {
  'magic-link': { url: string };
  'nurture': { businessName: string; headline: string; lines: string[]; ctaLabel: string; ctaUrl: string };
  'daily-digest': { dateLabel: string; sections: { title: string; items: string[] }[]; kpis: { label: string; value: string }[]; todayUrl: string };
  'free-check-report': { businessName: string; domain: string; score: number; reportUrl: string };
  'audit-ready': { businessName: string; score: number; dashboardUrl: string; promptCount: number };
  welcome: { planName: string; dashboardUrl: string };
  'approval-needed': {
    businessName: string;
    title: string;
    count: number;
    approvalsUrl: string;
  };
  'changes-requested': {
    businessName: string;
    title: string;
    note: string;
    reviewUrl: string;
  };
  'asset-published': { title: string; publishedUrl: string; dashboardUrl: string };
  'integration-disconnected': { kind: string; connectionsUrl: string };
  'payment-receipt': { planName: string; amount: string; reference: string; billingUrl: string };
  'payment-failed-0': { billingUrl: string };
  'payment-failed-3': { billingUrl: string };
  'payment-failed-7': { billingUrl: string };
  'payment-link': { planName: string; amount: string; dueDate: string; payUrl: string };
  'checkout-reminder': { planName: string; resumeUrl: string };
  'tool-result': { toolName: string; target: string; resultUrl: string };
  'monday-brief': {
    businessName: string;
    score: number;
    delta: number | null;
    mentionedPrompts: number;
    totalPrompts: number;
    competitors: string[];
    shipped: { title: string; url: string | null }[];
    awaitingApproval: number;
    dashboardUrl: string;
  };
  'monthly-report': {
    businessName: string;
    month: string;
    startScore: number;
    endScore: number;
    published: number;
    reportUrl: string;
    dashboardUrl: string;
  };
  'admin-alert': { title: string; detail: string; adminUrl: string };
  'workspace-invite': { invitedBy: string; workspaceName: string; loginUrl: string };
};

export type EmailTemplateName = keyof EmailPayloads;

export const EMAIL_SUBJECTS: Record<EmailTemplateName, (payload: never) => string> = {
  'magic-link': () => 'Your sign-in link',
  nurture: (p: EmailPayloads['nurture']) => p.headline,
  'daily-digest': (p: EmailPayloads['daily-digest']) => `Today · ${p.dateLabel}`,
  'free-check-report': (p: EmailPayloads['free-check-report']) =>
    `${p.businessName}: AI visibility ${p.score}/100`,
  'audit-ready': (p: EmailPayloads['audit-ready']) => `${p.businessName}: your full audit is ready`,
  welcome: (p: EmailPayloads['welcome']) => `Welcome to ${p.planName}`,
  'approval-needed': (p: EmailPayloads['approval-needed']) =>
    `Ready for your approval: ${p.title}`,
  'changes-requested': (p: EmailPayloads['changes-requested']) =>
    `${p.businessName} asked for changes: ${p.title}`,
  'asset-published': (p: EmailPayloads['asset-published']) => `Published: ${p.title}`,
  'integration-disconnected': (p: EmailPayloads['integration-disconnected']) =>
    `Action needed: reconnect ${p.kind}`,
  'payment-receipt': (p: EmailPayloads['payment-receipt']) => `Receipt — ${p.planName}`,
  'payment-failed-0': () => 'Your payment did not go through',
  'payment-failed-3': () => 'Reminder: your payment is still failing',
  'payment-failed-7': () => 'Your workspace has been paused',
  'payment-link': (p: EmailPayloads['payment-link']) => `${p.planName}: renewal due ${p.dueDate}`,
  'checkout-reminder': (p: EmailPayloads['checkout-reminder']) => `Finish starting ${p.planName}`,
  'tool-result': (p: EmailPayloads['tool-result']) => `Your ${p.toolName} result for ${p.target}`,
  'monday-brief': (p: EmailPayloads['monday-brief']) =>
    `${p.businessName}: AI visibility ${p.score}/100`,
  'monthly-report': (p: EmailPayloads['monthly-report']) =>
    `${p.businessName}: ${p.month} report`,
  'admin-alert': (p: EmailPayloads['admin-alert']) => `[admin] ${p.title}`,
  'workspace-invite': (p: EmailPayloads['workspace-invite']) =>
    `You were added to ${p.workspaceName}`,
} as Record<EmailTemplateName, (payload: never) => string>;

function element<T extends EmailTemplateName>(
  template: T,
  payload: EmailPayloads[T],
  base: BaseProps,
): React.ReactElement {
  switch (template) {
    case 'magic-link':
      return <MagicLinkEmail {...base} {...(payload as EmailPayloads['magic-link'])} />;
    case 'free-check-report':
      return (
        <FreeCheckReportEmail {...base} {...(payload as EmailPayloads['free-check-report'])} />
      );
    case 'audit-ready':
      return <AuditReadyEmail {...base} {...(payload as EmailPayloads['audit-ready'])} />;
    case 'welcome':
      return <WelcomeEmail {...base} {...(payload as EmailPayloads['welcome'])} />;
    case 'approval-needed':
      return <ApprovalNeededEmail {...base} {...(payload as EmailPayloads['approval-needed'])} />;
    case 'changes-requested':
      return (
        <ChangesRequestedEmail {...base} {...(payload as EmailPayloads['changes-requested'])} />
      );
    case 'asset-published':
      return <AssetPublishedEmail {...base} {...(payload as EmailPayloads['asset-published'])} />;
    case 'integration-disconnected':
      return (
        <IntegrationDisconnectedEmail
          {...base}
          {...(payload as EmailPayloads['integration-disconnected'])}
        />
      );
    case 'payment-receipt':
      return <PaymentReceiptEmail {...base} {...(payload as EmailPayloads['payment-receipt'])} />;
    case 'payment-failed-0':
      return <PaymentFailedEmail {...base} step={0} {...(payload as EmailPayloads['payment-failed-0'])} />;
    case 'payment-failed-3':
      return <PaymentFailedEmail {...base} step={3} {...(payload as EmailPayloads['payment-failed-3'])} />;
    case 'payment-failed-7':
      return <PaymentFailedEmail {...base} step={7} {...(payload as EmailPayloads['payment-failed-7'])} />;
    case 'payment-link':
      return <PaymentLinkEmail {...base} {...(payload as EmailPayloads['payment-link'])} />;
    case 'nurture':
      return <NurtureEmail {...base} {...(payload as EmailPayloads['nurture'])} />;
    case 'daily-digest':
      return <DailyDigestEmail {...base} {...(payload as EmailPayloads['daily-digest'])} />;
    case 'checkout-reminder':
      return <CheckoutReminderEmail {...base} {...(payload as EmailPayloads['checkout-reminder'])} />;
    case 'tool-result':
      return <ToolResultEmail {...base} {...(payload as EmailPayloads['tool-result'])} />;
    case 'monday-brief':
      return <MondayBriefEmail {...base} {...(payload as EmailPayloads['monday-brief'])} />;
    case 'monthly-report':
      return <MonthlyReportEmail {...base} {...(payload as EmailPayloads['monthly-report'])} />;
    case 'admin-alert':
      return <AdminAlertEmail {...base} {...(payload as EmailPayloads['admin-alert'])} />;
    default:
      return <WorkspaceInviteEmail {...base} {...(payload as EmailPayloads['workspace-invite'])} />;
  }
}

export type RenderedEmail = { subject: string; html: string; text: string };

/** Renders one template to the HTML and plain-text parts Resend needs. */
export async function renderEmail<T extends EmailTemplateName>(input: {
  template: T;
  payload: EmailPayloads[T];
  recipient: string;
}): Promise<RenderedEmail> {
  const base: BaseProps = {
    brandName: BRAND_NAME,
    appUrl: appUrl(),
    unsubscribeUrl: isTransactional(input.template) ? null : unsubscribeUrl(input.recipient),
  };

  const node = element(input.template, input.payload, base);
  const subjectFor = EMAIL_SUBJECTS[input.template] as (payload: EmailPayloads[T]) => string;

  const [html, text] = await Promise.all([
    render(node),
    render(node, { plainText: true }),
  ]);

  return { subject: subjectFor(input.payload), html, text };
}
