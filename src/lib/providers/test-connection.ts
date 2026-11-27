import { isAiMock } from '../env';
import { getProviderConfig } from '../settings';
import { getProviderDefinition, type ProviderConfig } from './index';

export type ProviderTestResult = { ok: boolean; message: string };

const TIMEOUT_MS = 12_000;

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

function missingFields(provider: string, config: ProviderConfig): string[] {
  return getProviderDefinition(provider)
    .fields.filter((field) => field.required && !config[field.name])
    .map((field) => field.label);
}

type Tester = (config: ProviderConfig) => Promise<ProviderTestResult>;

const testers: Record<string, Tester> = {
  openrouter: async (config) => {
    const res = await request('https://openrouter.ai/api/v1/models', {
      headers: { Authorization: `Bearer ${config.apiKey}` },
    });
    if (!res.ok) return { ok: false, message: `OpenRouter returned ${res.status}` };
    const body = (await res.json()) as { data?: unknown[] };
    return { ok: true, message: `${body.data?.length ?? 0} models available` };
  },

  perplexity: async (config) => {
    const res = await request('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model || 'sonar',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }],
      }),
    });
    if (!res.ok) return { ok: false, message: `Perplexity returned ${res.status}` };
    return { ok: true, message: 'Sonar answered a 1-token query' };
  },

  dataforseo: async (config) => {
    const auth = Buffer.from(`${config.login}:${config.password}`).toString('base64');
    const res = await request('https://api.dataforseo.com/v3/appendix/user_data', {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!res.ok) return { ok: false, message: `DataForSEO returned ${res.status}` };
    const body = (await res.json()) as {
      tasks?: { result?: { money?: { balance?: number } }[] }[];
    };
    const balance = body.tasks?.[0]?.result?.[0]?.money?.balance;
    return { ok: true, message: `Balance $${balance ?? '—'}` };
  },

  anthropic: async (config) => {
    const res = await request('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model || 'claude-sonnet-5',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }],
      }),
    });
    if (!res.ok) return { ok: false, message: `Anthropic returned ${res.status}` };
    return { ok: true, message: 'Claude answered a 1-token message' };
  },

  openai: async (config) => {
    const res = await request('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model || 'gpt-5-mini',
        max_completion_tokens: 16,
        messages: [{ role: 'user', content: 'ping' }],
      }),
    });
    if (!res.ok) return { ok: false, message: `OpenAI returned ${res.status}` };
    return { ok: true, message: 'ChatGPT answered a short message' };
  },

  stripe: async (config) => {
    const res = await request('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${config.secretKey}` },
    });
    if (!res.ok) return { ok: false, message: `Stripe returned ${res.status}` };
    const body = (await res.json()) as { id?: string; country?: string };
    return { ok: true, message: `Account ${body.id ?? '—'} (${body.country ?? '—'})` };
  },

  razorpay: async (config) => {
    const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
    const res = await request('https://api.razorpay.com/v1/plans?count=1', {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!res.ok) return { ok: false, message: `Razorpay returned ${res.status}` };
    const body = (await res.json()) as { count?: number };
    return { ok: true, message: `${body.count ?? 0} plans reachable` };
  },

  resend: async (config) => {
    const res = await request('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${config.apiKey}` },
    });
    if (!res.ok) return { ok: false, message: `Resend returned ${res.status}` };
    const body = (await res.json()) as { data?: unknown[] };
    return { ok: true, message: `${body.data?.length ?? 0} domains configured` };
  },

  gmail_smtp: async (config) => {
    const { createTransport } = await import('nodemailer');
    const transport = createTransport({
      service: 'gmail',
      auth: { user: config.user, pass: config.appPassword },
    });
    await transport.verify();
    return { ok: true, message: `SMTP verified for ${config.user}` };
  },

  google_oauth: async (config) => {
    // Hitting the token endpoint with an intentionally invalid code tells us
    // whether the client id/secret pair itself is recognised.
    const res = await request('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: 'authorization_code',
        code: 'connection-test',
        redirect_uri: 'https://localhost/callback',
      }),
    });
    const body = (await res.json()) as { error?: string; error_description?: string };
    if (body.error === 'invalid_client') {
      return { ok: false, message: 'Google rejected the client id / secret pair' };
    }
    return { ok: true, message: 'Client credentials accepted by Google' };
  },

  turnstile: async (config) => {
    const res = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: config.secretKey, response: 'connection-test' }),
    });
    const body = (await res.json()) as { 'error-codes'?: string[] };
    const codes = body['error-codes'] ?? [];
    if (codes.includes('invalid-input-secret')) {
      return { ok: false, message: 'Cloudflare rejected the secret key' };
    }
    return { ok: true, message: 'Secret key accepted by siteverify' };
  },

  ga4: async (config) => {
    if (!config.apiSecret) return { ok: true, message: 'Measurement ID saved (add the API secret for server events)' };
    const res = await request(
      `https://www.google-analytics.com/debug/mp/collect?measurement_id=${encodeURIComponent(config.measurementId)}&api_secret=${encodeURIComponent(config.apiSecret)}`,
      { method: 'POST', body: JSON.stringify({ client_id: 'test.1', events: [{ name: 'connection_test' }] }) },
    );
    if (!res.ok) return { ok: false, message: `GA4 returned ${res.status}` };
    const body = (await res.json()) as { validationMessages?: { description?: string }[] };
    const problem = body.validationMessages?.[0]?.description;
    return problem ? { ok: false, message: problem } : { ok: true, message: 'Debug event accepted' };
  },

  bing: async (config) => {
    const site = encodeURIComponent(process.env.APP_URL ?? '');
    const res = await request(`https://ssl.bing.com/webmaster/api.svc/json/GetUrlSubmissionQuota?siteUrl=${site}&apikey=${encodeURIComponent(config.apiKey)}`);
    if (!res.ok) return { ok: false, message: `Bing returned ${res.status}` };
    return { ok: true, message: 'URL submission quota readable' };
  },

  indexnow: async (config) => {
    const base = (process.env.APP_URL ?? '').replace(/\/$/, '');
    const res = await request(`https://api.indexnow.org/indexnow?url=${encodeURIComponent(`${base}/`)}&key=${encodeURIComponent(config.key)}`);
    // 200/202 accepted; 403 means the key file is not reachable yet.
    if (res.status === 200 || res.status === 202) return { ok: true, message: 'Ping accepted' };
    return { ok: false, message: `IndexNow returned ${res.status}` };
  },

  pagespeed: async (config) => {
    const base = (process.env.APP_URL ?? 'https://example.com').replace(/\/$/, '');
    const res = await request(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(`${base}/`)}&strategy=mobile&category=performance&key=${encodeURIComponent(config.apiKey)}`,
    );
    if (!res.ok) return { ok: false, message: `PageSpeed returned ${res.status}` };
    return { ok: true, message: 'PageSpeed ran on the homepage' };
  },
};

/**
 * Runs the provider's documented lightweight test call. With AI_MOCK=1 no
 * network call is made — the shape of the stored config is validated instead.
 */
export async function testProviderConnection(provider: string): Promise<ProviderTestResult> {
  const definition = getProviderDefinition(provider);
  const config = await getProviderConfig(provider);

  if (!definition.testable) {
    return { ok: false, message: 'This provider has no test endpoint.' };
  }

  const missing = missingFields(provider, config);
  if (missing.length > 0) {
    return { ok: false, message: `Missing: ${missing.join(', ')}` };
  }

  if (isAiMock()) {
    return { ok: true, message: `Mock OK — ${definition.testDescription.toLowerCase()}` };
  }

  const tester = testers[provider];
  if (!tester) return { ok: false, message: 'No test implemented for this provider.' };

  try {
    return await tester(config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message };
  }
}
