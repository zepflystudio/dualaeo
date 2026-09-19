/**
 * Plain-language policies. These are a starting point written by engineers —
 * `docs/LAUNCH_CHECKLIST.md` requires a lawyer to review them before launch.
 */

export type LegalSection = { heading: string; body: string[] };

export const PRIVACY_UPDATED = '2026-09-19';
export const TERMS_UPDATED = '2026-09-19';

export const PRIVACY: LegalSection[] = [
  {
    heading: 'What we collect',
    body: [
      'When you run a free check we collect the business name, website, city, state, trade and email address you enter, plus your IP address and any campaign parameters in the link you arrived on.',
      'When you become a customer we additionally store the people you invite, the content we draft for you, the integrations you connect and your billing records. Payment card details are handled by Stripe or Razorpay and never touch our servers.',
    ],
  },
  {
    heading: 'What we do with it',
    body: [
      'We use your business details to run the checks, produce your report and the work that follows from it, and to email you about your account.',
      'We use your IP address only to rate-limit the free check and to spot abuse.',
      'We do not sell your data, and we do not share it with advertisers.',
    ],
  },
  {
    heading: 'Who we share it with',
    body: [
      'To run a check we send your business name, website, city and trade to the AI providers we query (currently OpenRouter, Perplexity and DataForSEO) as part of the questions we ask them. We do not send them your email address.',
      'We use Resend (email), Stripe and Razorpay (payments), Sentry (error tracking), PostHog (product analytics) and Railway (hosting) as processors.',
    ],
  },
  {
    heading: 'Public profiles',
    body: [
      'Every AI visibility profile we create is private and marked noindex by default. It only becomes publicly indexable if the business owner explicitly opts in, or if we publish it with identifying details removed.',
    ],
  },
  {
    heading: 'How long we keep it',
    body: [
      'Scan results and reports are kept for as long as your account is open, and for 12 months after it closes so you can come back to them.',
      'Free-check leads that never convert are deleted after 24 months.',
      'Rate-limit records are deleted automatically once their window expires.',
    ],
  },
  {
    heading: 'Your choices',
    body: [
      'You can ask us for a copy of your data, ask us to correct it, or ask us to delete it, by emailing the address on our contact page. We act on deletion requests within 30 days.',
      'Every non-transactional email has an unsubscribe link. Account and billing emails are transactional and cannot be unsubscribed while the account is open.',
    ],
  },
  {
    heading: 'Security',
    body: [
      'Third-party credentials you give us are encrypted with AES-256-GCM before they are stored. We never ask for or store your CMS administrator password.',
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    heading: 'What we provide',
    body: [
      'We measure how often AI assistants recommend your business for buyer questions in your trade and city, audit your website for AI readiness, and — on paid plans — draft and publish fixes after you approve them.',
    ],
  },
  {
    heading: 'What we do not promise',
    body: [
      'AI assistants are probabilistic systems that change without notice. We do not promise any particular position, mention rate or ranking, and we cannot control how any model ranks anything.',
      'We are not affiliated with OpenAI, Google, Anthropic or Perplexity.',
    ],
  },
  {
    heading: 'Your responsibilities',
    body: [
      'You confirm that the business details you give us are accurate and that you are authorised to act for the business.',
      'You review and approve content before it is published. You remain responsible for the claims made on your own website, including any licence numbers, warranties or pricing we reproduce from information you gave us.',
    ],
  },
  {
    heading: 'Publishing and access',
    body: [
      'Where you connect an integration, you grant us permission to publish approved content to it. You can revoke that access at any time.',
      'We will never ask for your CMS administrator password, and you should not send us one.',
    ],
  },
  {
    heading: 'Payment, renewal and cancellation',
    body: [
      'One-time purchases are charged once. Monthly plans renew automatically until cancelled and can be cancelled at any time from your billing page, taking effect at the end of the current period.',
      'If a payment fails we will email you and keep the account active for a seven-day grace period before pausing it.',
    ],
  },
  {
    heading: 'Refunds',
    body: [
      'If a full audit does not deliver the deliverables described on the pricing page, contact us within 14 days of delivery and we will refund it.',
      'Monthly plans are not refunded for time already served, because the work is delivered continuously.',
    ],
  },
  {
    heading: 'Limitation of liability',
    body: [
      'To the extent permitted by law, our total liability for any claim relating to the service is limited to the amount you paid us in the twelve months before the claim.',
    ],
  },
  {
    heading: 'Changes',
    body: [
      'We may update these terms. If a change materially affects you we will email you at least 30 days before it takes effect.',
    ],
  },
];
