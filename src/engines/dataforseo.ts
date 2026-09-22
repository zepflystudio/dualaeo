import { callAi } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { mockAnswer } from './mock';
import type { Citation, EngineAdapter, EngineAnswer, EngineContext, EngineQuery, EngineRow } from './types';
import { countryLabel } from '@/lib/business';

const TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 5_000;
const POLL_ATTEMPTS = 24;

type SerpItem = {
  type?: string;
  text?: string;
  title?: string;
  url?: string;
  domain?: string;
  items?: SerpItem[];
  references?: SerpItem[];
  asynchronous_ai_overview?: boolean;
};

type SerpResponse = {
  tasks?: {
    id?: string;
    status_code?: number;
    status_message?: string;
    result?: { items?: SerpItem[] }[];
  }[];
};

function auth(config: Record<string, string>): string {
  return Buffer.from(`${config.login}:${config.password}`).toString('base64');
}

/** Walks the AI Overview block, collecting its prose and its reference links. */
function flatten(items: SerpItem[] | undefined, out: { text: string[]; citations: Citation[] }) {
  for (const item of items ?? []) {
    if (item.text) out.text.push(item.text);
    if (item.url) out.citations.push({ url: item.url, title: item.title ?? item.domain ?? item.url });
    flatten(item.items, out);
    flatten(item.references, out);
  }
}

function toAnswer(body: SerpResponse): EngineAnswer {
  const items = body.tasks?.[0]?.result?.[0]?.items ?? [];
  const overview = items.find((item) => item.type === 'ai_overview') ?? { items };
  const collected = { text: [] as string[], citations: [] as Citation[] };
  flatten(overview.items ?? items, collected);

  return {
    text: collected.text.join('\n\n'),
    citations: collected.citations,
    // DataForSEO bills per request, not per token.
    usage: { inputTokens: 0, outputTokens: 0, requests: 1 },
    raw: body,
  };
}

async function post(
  path: string,
  config: Record<string, string>,
  payload: unknown,
): Promise<SerpResponse> {
  return withTimeout(TIMEOUT_MS, async (signal) => {
    const response = await fetch(`https://api.dataforseo.com/v3${path}`, {
      method: 'POST',
      signal,
      headers: { Authorization: `Basic ${auth(config)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`DataForSEO ${response.status}: ${await response.text()}`);
    return (await response.json()) as SerpResponse;
  });
}

async function get(path: string, config: Record<string, string>): Promise<SerpResponse> {
  return withTimeout(TIMEOUT_MS, async (signal) => {
    const response = await fetch(`https://api.dataforseo.com/v3${path}`, {
      signal,
      headers: { Authorization: `Basic ${auth(config)}` },
    });
    if (!response.ok) throw new Error(`DataForSEO ${response.status}: ${await response.text()}`);
    return (await response.json()) as SerpResponse;
  });
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Google AI Overviews. `live` mode answers in one call (used by the free check);
 * `standard` mode posts a task and polls, which is much cheaper for weekly jobs.
 */
export const dataForSeoAdapter: EngineAdapter = {
  provider: 'dataforseo',

  async query(engine: EngineRow, input: EngineQuery, ctx: EngineContext) {
    const result = await callAi<EngineAnswer>({
      provider: 'dataforseo',
      model: engine.model,
      kind: ctx.costKind,
      attribution: ctx.attribution,
      cacheKey: ctx.cacheKey,
      cacheTtlSeconds: ctx.cacheTtlSeconds,
      requiredFields: ['login', 'password'],
      mock: () => {
        const answer = mockAnswer(engine, input, ctx.subject);
        return { payload: answer, usage: answer.usage };
      },
      execute: async (config) => {
        const mode = ctx.mode ?? (config.mode === 'standard' ? 'standard' : 'live');
        const task = {
          keyword: input.prompt,
          // Country-level location: DataForSEO city names need an exact lookup we do not do.
          location_name: countryLabel(ctx.subject.country),
          language_code: input.locale.split('-')[0] || 'en',
          device: 'desktop',
          load_async_ai_overview: true,
        };

        if (mode === 'live') {
          const body = await post('/serp/google/organic/live/advanced', config, [task]);
          const answer = toAnswer(body);
          return { payload: answer, usage: answer.usage };
        }

        const queued = await post('/serp/google/organic/task_post', config, [task]);
        const taskId = queued.tasks?.[0]?.id;
        if (!taskId) throw new Error('DataForSEO did not return a task id.');

        for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
          await sleep(POLL_INTERVAL_MS);
          const body = await get(`/serp/google/organic/task_get/advanced/${taskId}`, config);
          const status = body.tasks?.[0]?.status_code;
          if (status === 20000) {
            const answer = toAnswer(body);
            return { payload: answer, usage: answer.usage };
          }
          if (status && status >= 40000) {
            throw new Error(`DataForSEO task failed: ${body.tasks?.[0]?.status_message}`);
          }
        }
        throw new Error('DataForSEO task did not complete in time.');
      },
    });

    return { ...result.payload, costUsd: result.costUsd, cached: result.cached };
  },
};
