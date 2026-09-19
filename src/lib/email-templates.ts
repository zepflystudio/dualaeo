import { appUrl } from './env';

/**
 * Preview copy for every template the platform sends. The admin Emails page
 * renders these, and P9 replaces the bodies with the React Email versions.
 */
export type TemplatePreview = { subject: string; html: string; description: string };

export const EMAIL_TEMPLATES = [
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
  'monthly-report',
  'workspace-invite',
  'contact-form',
  'admin-alert',
] as const;

export type TemplateName = (typeof EMAIL_TEMPLATES)[number];

const DESCRIPTIONS: Record<string, string> = {
  'magic-link': 'Sign-in link. Transactional — no unsubscribe.',
  'free-check-report': 'Unlocks the free-check report after the email gate.',
  'audit-ready': 'The $297 audit has finished running.',
  welcome: 'First email after a subscription starts.',
  'monday-brief': 'Weekly: what moved and what we shipped.',
  'approval-needed': 'A draft is waiting for the client to approve.',
  'changes-requested': 'The client sent something back to the team.',
  'asset-published': 'Confirmation that approved work is live.',
  'integration-disconnected': 'WordPress or GBP needs reconnecting.',
  'payment-receipt': 'Receipt for a successful payment.',
  'payment-failed-0': 'Dunning day 0 — card declined.',
  'payment-failed-3': 'Dunning day 3 — still failing.',
  'payment-failed-7': 'Dunning day 7 — workspace paused.',
  'monthly-report': 'Monthly recap with the PDF.',
  'workspace-invite': 'Someone was added to a workspace.',
  'contact-form': 'Internal: a contact form submission.',
  'admin-alert': 'Internal: spend cap or webhook failure.',
};

function wrap(title: string, body: string): string {
  return [
    `<h2>${title}</h2>`,
    body,
    `<p style="color:#666;font-size:12px">${appUrl()}</p>`,
  ].join('\n');
}

export function renderTemplatePreview(
  template: string,
  context: { workspaceId?: string | null } = {},
): TemplatePreview {
  const dashboard = context.workspaceId ? `${appUrl()}/app/${context.workspaceId}` : `${appUrl()}/app`;
  const description = DESCRIPTIONS[template] ?? 'No description recorded for this template.';

  switch (template) {
    case 'magic-link':
      return {
        subject: 'Your sign-in link',
        html: wrap('Sign in', '<p>Your link expires in 15 minutes.</p>'),
        description,
      };
    case 'monday-brief':
      return {
        subject: 'Your AI visibility this week',
        html: wrap(
          'AI visibility this week',
          `<p>Score, movement, what we shipped and anything waiting for you.</p><p><a href="${dashboard}">Open your dashboard</a></p>`,
        ),
        description,
      };
    case 'approval-needed':
      return {
        subject: 'Ready for your approval',
        html: wrap(
          'Ready for your approval',
          `<p>We drafted and checked something for you.</p><p><a href="${dashboard}/approvals">Review it</a></p>`,
        ),
        description,
      };
    case 'payment-failed-0':
    case 'payment-failed-3':
    case 'payment-failed-7':
      return {
        subject:
          template === 'payment-failed-7'
            ? 'Your workspace has been paused'
            : 'Your payment did not go through',
        html: wrap(
          'Payment problem',
          `<p>Update your card to keep scans and publishing running.</p><p><a href="${dashboard}/billing">Update your card</a></p>`,
        ),
        description,
      };
    default:
      return {
        subject: template.replace(/-/g, ' '),
        html: wrap(
          template.replace(/-/g, ' '),
          `<p>${description}</p><p><a href="${dashboard}">Open your dashboard</a></p>`,
        ),
        description,
      };
  }
}
