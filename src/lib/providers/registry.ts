/**
 * Every third-party credential the platform can hold. Values are stored
 * encrypted in `ProviderCredential.encryptedJson` and edited at
 * /admin/integrations — never in environment variables (the `envKey` on each
 * field is only a read-only fallback for bootstrapping).
 */

export type ProviderFieldType = 'text' | 'password' | 'textarea';

export type ProviderField = {
  name: string;
  label: string;
  type: ProviderFieldType;
  required: boolean;
  secret: boolean;
  placeholder?: string;
  help?: string;
  /** Read-only fallback when the database has no value for this field. */
  envKey?: string;
};

export type ProviderDefinition = {
  key: string;
  label: string;
  purpose: string;
  group: 'ai' | 'payments' | 'email' | 'platform';
  dashboardUrl: string;
  /** What the "Test connection" button actually calls. */
  testDescription: string;
  testable: boolean;
  fields: ProviderField[];
};

function secret(
  name: string,
  label: string,
  envKey: string,
  extra: Partial<ProviderField> = {},
): ProviderField {
  return { name, label, type: 'password', required: true, secret: true, envKey, ...extra };
}

function text(
  name: string,
  label: string,
  envKey: string,
  extra: Partial<ProviderField> = {},
): ProviderField {
  return { name, label, type: 'text', required: false, secret: false, envKey, ...extra };
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    key: 'openrouter',
    label: 'OpenRouter',
    purpose: 'ChatGPT / Claude / Gemini / Grok scans and content generation',
    group: 'ai',
    dashboardUrl: 'https://openrouter.ai/keys',
    testDescription: 'Lists available models',
    testable: true,
    fields: [
      secret('apiKey', 'API key', 'OPENROUTER_API_KEY', { placeholder: 'sk-or-v1-...' }),
      text('scanModel', 'Default model — scans', 'OPENROUTER_SCAN_MODEL', {
        placeholder: 'openai/gpt-4o-mini',
      }),
      text('contentModel', 'Default model — content', 'OPENROUTER_CONTENT_MODEL', {
        placeholder: 'anthropic/claude-3.5-sonnet',
      }),
    ],
  },
  {
    key: 'perplexity',
    label: 'Perplexity Sonar',
    purpose: 'Perplexity answers and citations',
    group: 'ai',
    dashboardUrl: 'https://www.perplexity.ai/settings/api',
    testDescription: 'Sends a 1-token query',
    testable: true,
    fields: [
      secret('apiKey', 'API key', 'PERPLEXITY_API_KEY', { placeholder: 'pplx-...' }),
      text('model', 'Model', 'PERPLEXITY_MODEL', { placeholder: 'sonar' }),
      text('searchContext', 'Search context size', 'PERPLEXITY_SEARCH_CONTEXT', {
        placeholder: 'low',
      }),
    ],
  },
  {
    key: 'dataforseo',
    label: 'DataForSEO',
    purpose: 'Google AI Overviews / AI Mode results',
    group: 'ai',
    dashboardUrl: 'https://app.dataforseo.com/api-access',
    testDescription: 'Reads the account balance',
    testable: true,
    fields: [
      { name: 'login', label: 'Login', type: 'text', required: true, secret: false, envKey: 'DATAFORSEO_LOGIN' },
      secret('password', 'Password', 'DATAFORSEO_PASSWORD'),
      text('mode', 'Mode (live | standard)', 'DATAFORSEO_MODE', { placeholder: 'live' }),
    ],
  },
  {
    key: 'anthropic',
    label: 'Anthropic (optional)',
    purpose: 'Direct Claude access when not routed through OpenRouter',
    group: 'ai',
    dashboardUrl: 'https://console.anthropic.com/settings/keys',
    testDescription: 'Sends a 1-token message',
    testable: true,
    fields: [
      secret('apiKey', 'API key', 'ANTHROPIC_API_KEY', {
        required: false,
        placeholder: 'sk-ant-...',
      }),
      text('model', 'Model', 'ANTHROPIC_MODEL', { placeholder: 'claude-sonnet-5' }),
    ],
  },
  {
    key: 'stripe',
    label: 'Stripe',
    purpose: 'USD subscriptions and the one-time audit',
    group: 'payments',
    dashboardUrl: 'https://dashboard.stripe.com/apikeys',
    testDescription: 'Retrieves the connected account',
    testable: true,
    fields: [
      secret('secretKey', 'Secret key', 'STRIPE_SECRET_KEY', { placeholder: 'sk_test_...' }),
      text('publishableKey', 'Publishable key', 'STRIPE_PUBLISHABLE_KEY', {
        placeholder: 'pk_test_...',
      }),
      secret('webhookSecret', 'Webhook signing secret', 'STRIPE_WEBHOOK_SECRET', {
        required: false,
        placeholder: 'whsec_...',
      }),
    ],
  },
  {
    key: 'razorpay',
    label: 'Razorpay International',
    purpose: 'INR and international card payments',
    group: 'payments',
    dashboardUrl: 'https://dashboard.razorpay.com/app/keys',
    testDescription: 'Fetches the plan list',
    testable: true,
    fields: [
      { name: 'keyId', label: 'Key id', type: 'text', required: true, secret: false, envKey: 'RAZORPAY_KEY_ID' },
      secret('keySecret', 'Key secret', 'RAZORPAY_KEY_SECRET'),
      secret('webhookSecret', 'Webhook secret', 'RAZORPAY_WEBHOOK_SECRET', { required: false }),
    ],
  },
  {
    key: 'resend',
    label: 'Resend',
    purpose: 'Transactional email and the Monday brief',
    group: 'email',
    dashboardUrl: 'https://resend.com/api-keys',
    testDescription: 'Lists verified domains',
    testable: true,
    fields: [
      secret('apiKey', 'API key', 'RESEND_API_KEY', { placeholder: 're_...' }),
      text('fromName', 'From name', 'RESEND_FROM_NAME', { placeholder: 'AEO Platform' }),
      text('fromEmail', 'From email', 'RESEND_FROM_EMAIL', { placeholder: 'hello@example.com' }),
      text('replyTo', 'Reply-to', 'RESEND_REPLY_TO'),
    ],
  },
  {
    key: 'gmail_smtp',
    label: 'Gmail SMTP (fallback)',
    purpose: 'Email fallback when Resend is unavailable',
    group: 'email',
    dashboardUrl: 'https://myaccount.google.com/apppasswords',
    testDescription: 'Verifies the SMTP connection',
    testable: true,
    fields: [
      { name: 'user', label: 'SMTP user', type: 'text', required: true, secret: false, envKey: 'GMAIL_SMTP_USER' },
      secret('appPassword', 'App password', 'GMAIL_SMTP_PASSWORD'),
    ],
  },
  {
    key: 'google_oauth',
    label: 'Google OAuth',
    purpose: 'Login, Search Console and Business Profile',
    group: 'platform',
    dashboardUrl: 'https://console.cloud.google.com/apis/credentials',
    testDescription: 'Checks the token endpoint accepts the client id',
    testable: true,
    fields: [
      { name: 'clientId', label: 'Client id', type: 'text', required: true, secret: false, envKey: 'GOOGLE_CLIENT_ID' },
      secret('clientSecret', 'Client secret', 'GOOGLE_CLIENT_SECRET'),
      {
        name: 'scopes',
        label: 'Enabled scopes',
        type: 'textarea',
        required: false,
        secret: false,
        envKey: 'GOOGLE_SCOPES',
        help: 'One scope per line. Login works without extra scopes.',
      },
    ],
  },
  {
    key: 'shopify',
    label: 'Shopify app',
    purpose: 'Publish to Shopify stores (feature-flagged)',
    group: 'platform',
    dashboardUrl: 'https://partners.shopify.com/',
    testDescription: 'Not testable from here',
    testable: false,
    fields: [
      { name: 'apiKey', label: 'API key', type: 'text', required: false, secret: false, envKey: 'SHOPIFY_API_KEY' },
      secret('apiSecret', 'API secret', 'SHOPIFY_API_SECRET', { required: false }),
    ],
  },
  {
    key: 'wordpress',
    label: 'WordPress plugin',
    purpose: 'Publish assets to client WordPress sites',
    group: 'platform',
    dashboardUrl: 'https://wordpress.org/plugins/',
    testDescription: 'Not testable from here',
    testable: false,
    fields: [
      secret('signingSecret', 'Shared signing secret', 'WORDPRESS_SIGNING_SECRET', {
        required: false,
        help: 'Generated automatically the first time it is needed.',
      }),
    ],
  },
  {
    key: 'turnstile',
    label: 'Cloudflare Turnstile',
    purpose: 'Bot protection on the free check and signup',
    group: 'platform',
    dashboardUrl: 'https://dash.cloudflare.com/?to=/:account/turnstile',
    testDescription: 'Calls siteverify with a test token',
    testable: true,
    fields: [
      { name: 'siteKey', label: 'Site key', type: 'text', required: true, secret: false, envKey: 'TURNSTILE_SITE_KEY' },
      secret('secretKey', 'Secret key', 'TURNSTILE_SECRET_KEY'),
    ],
  },
  {
    key: 'sentry',
    label: 'Sentry',
    purpose: 'Error tracking',
    group: 'platform',
    dashboardUrl: 'https://sentry.io/settings/projects/',
    testDescription: 'Not testable from here',
    testable: false,
    fields: [
      { name: 'dsn', label: 'DSN', type: 'text', required: false, secret: false, envKey: 'SENTRY_DSN' },
    ],
  },
  {
    key: 'posthog',
    label: 'PostHog',
    purpose: 'Product analytics',
    group: 'platform',
    dashboardUrl: 'https://app.posthog.com/project/settings',
    testDescription: 'Not testable from here',
    testable: false,
    fields: [
      { name: 'projectKey', label: 'Project API key', type: 'text', required: false, secret: false, envKey: 'POSTHOG_KEY' },
      text('host', 'Host', 'POSTHOG_HOST', { placeholder: 'https://us.i.posthog.com' }),
    ],
  },
];

export const PROVIDER_KEYS = PROVIDERS.map((p) => p.key);

export function getProviderDefinition(key: string): ProviderDefinition {
  const definition = PROVIDERS.find((p) => p.key === key);
  if (!definition) throw new Error(`Unknown provider "${key}".`);
  return definition;
}

export const PROVIDER_GROUP_LABELS: Record<ProviderDefinition['group'], string> = {
  ai: 'AI engines & data',
  payments: 'Payments',
  email: 'Email',
  platform: 'Platform',
};
