import { appUrl } from '@/lib/env';
import { renderEmail, type EmailPayloads, type EmailTemplateName } from './render';

/**
 * Representative payloads so the admin Emails page previews the real template,
 * not a second copy of the wording that could drift from it.
 */
export const EMAIL_TEMPLATES: EmailTemplateName[] = [
  'magic-link',
  'free-check-report',
  'audit-ready',
  'welcome',
  'monday-brief',
  'approval-needed',
  'changes-requested',
  'asset-published',
  'integration-disconnected',
  'payment-receipt',
  'payment-failed-0',
  'payment-failed-3',
  'payment-failed-7',
  'payment-link',
  'checkout-reminder',
  'tool-result',
  'monthly-report',
  'workspace-invite',
  'admin-alert',
  'nurture',
  'daily-digest',
];

export const TEMPLATE_DESCRIPTIONS: Record<EmailTemplateName, string> = {
  'magic-link': 'Sign-in link. Transactional — no unsubscribe.',
  'free-check-report': 'Unlocks the free-check report after the email gate.',
  'audit-ready': 'The $297 audit has finished running.',
  welcome: 'First email after a subscription starts.',
  'monday-brief': 'Weekly: what moved and what we shipped. Carries an unsubscribe link.',
  'approval-needed': 'A draft is waiting for the client to approve.',
  'changes-requested': 'The client sent something back to the team.',
  'asset-published': 'Confirmation that approved work is live.',
  'integration-disconnected': 'WordPress or GBP needs reconnecting.',
  'payment-receipt': 'Receipt for a successful payment.',
  'payment-failed-0': 'Dunning day 0 — card declined.',
  'payment-failed-3': 'Dunning day 3 — still failing.',
  'payment-failed-7': 'Dunning day 7 — workspace paused.',
  'payment-link': 'Payment-link billing: next period due in 3 days.',
  'checkout-reminder': 'Abandoned checkout, 1 hour and 24 hours after it started.',
  'tool-result': 'A free tool result the visitor asked to receive.',
  'monthly-report': 'Monthly recap with the PDF. Carries an unsubscribe link.',
  'workspace-invite': 'Someone was added to a workspace.',
  'admin-alert': 'Internal: spend cap, webhook failure or a contact form message.',
  nurture: 'Lead nurture step (days 2, 5, 9 and 16). Carries an unsubscribe link.',
  'daily-digest': 'Internal: the Today page at 08:00 in the site timezone.',
};

/** Sample data for previews and for re-sending a logged email. */
export function samplePayload(
  template: EmailTemplateName,
  context: { workspaceId?: string | null } = {},
): EmailPayloads[EmailTemplateName] {
  const base = appUrl();
  const dashboard = context.workspaceId ? `${base}/app/${context.workspaceId}` : `${base}/app`;

  switch (template) {
    case 'magic-link':
      return { url: `${base}/api/auth/magic-link/verify?token=sample` };
    case 'free-check-report':
      return {
        businessName: 'Summit Roofing',
        domain: 'summitroofing.com',
        score: 38,
        reportUrl: `${base}/check/sample`,
      };
    case 'audit-ready':
      return { businessName: 'Summit Roofing', score: 41, dashboardUrl: dashboard, promptCount: 50 };
    case 'welcome':
      return { planName: 'Growth', dashboardUrl: dashboard };
    case 'approval-needed':
      return {
        businessName: 'Summit Roofing',
        title: 'FAQ block — 6 questions we are losing',
        count: 2,
        approvalsUrl: `${dashboard}/approvals`,
      };
    case 'changes-requested':
      return {
        businessName: 'Summit Roofing',
        title: 'Roofing in Austin, TX',
        note: 'We do not cover Round Rock — please take it out of the service area.',
        reviewUrl: `${base}/team/review/sample`,
      };
    case 'asset-published':
      return {
        title: 'LocalBusiness schema',
        publishedUrl: 'https://summitroofing.com/',
        dashboardUrl: `${dashboard}/fixes`,
      };
    case 'integration-disconnected':
      return { kind: 'WORDPRESS', connectionsUrl: `${dashboard}/connections/wordpress` };
    case 'payment-receipt':
      return {
        planName: 'Growth',
        amount: 'USD 997.00',
        reference: 'pi_sample',
        billingUrl: `${dashboard}/billing`,
      };
    case 'payment-failed-0':
    case 'payment-failed-3':
    case 'payment-failed-7':
      return { billingUrl: `${dashboard}/billing` };
    case 'payment-link':
      return { planName: 'Growth', amount: 'GBP 799.00', dueDate: '2026-10-01', payUrl: `${base}/pay/sample` };
    case 'checkout-reminder':
      return { planName: 'Pro', resumeUrl: `${base}/checkout/pro?currency=USD` };
    case 'tool-result':
      return { toolName: 'AI crawler checker', target: 'example.com', resultUrl: `${base}/tools/ai-crawler-checker?url=example.com` };
    case 'monday-brief':
      return {
        businessName: 'Summit Roofing',
        score: 46,
        delta: 8,
        mentionedPrompts: 14,
        totalPrompts: 50,
        competitors: ['Lone Star Roofers', 'Texas Peak Roofing'],
        shipped: [
          { title: 'FAQ block — storm damage', url: 'https://summitroofing.com/faq' },
          { title: 'llms.txt', url: 'https://summitroofing.com/llms.txt' },
        ],
        awaitingApproval: 2,
        dashboardUrl: dashboard,
      };
    case 'monthly-report':
      return {
        businessName: 'Summit Roofing',
        month: new Date().toISOString().slice(0, 7),
        startScore: 33,
        endScore: 46,
        published: 5,
        reportUrl: `${base}/api/workspaces/sample/report.pdf`,
        dashboardUrl: dashboard,
      };
    case 'workspace-invite':
      return {
        invitedBy: 'owner@summitroofing.com',
        workspaceName: 'Summit Roofing',
        loginUrl: `${base}/login`,
      };
    case 'nurture':
      return {
        businessName: 'Summit Roofing',
        headline: 'The biggest gap we found',
        lines: [
          'ChatGPT named three other roofers for "storm damage repair in Denver" and cited Angi for each of them.',
          'Your Angi profile has no services listed, so there is nothing for it to quote.',
        ],
        ctaLabel: 'Open your report',
        ctaUrl: `${base}/check/sample`,
      };
    case 'daily-digest':
      return {
        dateLabel: '22 September 2026',
        sections: [
          { title: 'Checklists', items: ['SEO: 3 daily items left'] },
          { title: 'Problems', items: [] },
        ],
        kpis: [
          { label: 'Free checks', value: '12' },
          { label: 'New MRR', value: '149 USD' },
        ],
        todayUrl: `${base}/admin/today`,
      };
    default:
      return {
        title: 'Daily spend cap reached',
        detail: '$31.25 of $30.00 used today. Provider calls are blocked.',
        adminUrl: `${base}/admin/usage`,
      };
  }
}

export function isKnownTemplate(value: string): value is EmailTemplateName {
  return (EMAIL_TEMPLATES as string[]).includes(value);
}

export async function renderPreview(
  template: EmailTemplateName,
  context: { workspaceId?: string | null; recipient?: string } = {},
) {
  return renderEmail({
    template,
    payload: samplePayload(template, context) as never,
    recipient: context.recipient ?? 'preview@example.com',
  });
}
