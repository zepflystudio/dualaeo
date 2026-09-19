import { callAi } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { mockAnswer } from './mock';
import type { Citation, EngineAdapter, EngineAnswer, EngineContext, EngineQuery, EngineRow } from './types';

const TIMEOUT_MS = 30_000;

type SonarResponse = {
  choices?: { message?: { content?: string } }[];
  citations?: string[];
  search_results?: { url?: string; title?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

function citationsFrom(body: SonarResponse): Citation[] {
  if (body.search_results?.length) {
    return body.search_results
      .filter((result): result is { url: string; title?: string } => Boolean(result.url))
      .map((result) => ({ url: result.url, title: result.title ?? result.url }));
  }
  return (body.citations ?? []).map((url) => ({ url, title: url }));
}

/** Perplexity Sonar — the one engine that reliably returns its sources. */
export const perplexityAdapter: EngineAdapter = {
  provider: 'perplexity',

  async query(engine: EngineRow, input: EngineQuery, ctx: EngineContext) {
    const result = await callAi<EngineAnswer>({
      provider: 'perplexity',
      model: engine.model,
      kind: ctx.costKind,
      attribution: ctx.attribution,
      cacheKey: ctx.cacheKey,
      cacheTtlSeconds: ctx.cacheTtlSeconds,
      requiredFields: ['apiKey'],
      mock: () => {
        const answer = mockAnswer(engine, input, ctx.subject);
        return { payload: answer, usage: answer.usage };
      },
      execute: async (config) => {
        const body = await withTimeout(TIMEOUT_MS, async (signal) => {
          const response = await fetch('https://api.perplexity.ai/chat/completions', {
            method: 'POST',
            signal,
            headers: {
              Authorization: `Bearer ${config.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: config.model || engine.model || 'sonar',
              max_tokens: input.maxTokens ?? 700,
              temperature: 0.2,
              web_search_options: { search_context_size: config.searchContext || 'low' },
              messages: [{ role: 'user', content: input.prompt }],
            }),
          });
          if (!response.ok) {
            throw new Error(`Perplexity ${response.status}: ${await response.text()}`);
          }
          return (await response.json()) as SonarResponse;
        });

        const answer: EngineAnswer = {
          text: body.choices?.[0]?.message?.content ?? '',
          citations: citationsFrom(body),
          usage: {
            inputTokens: body.usage?.prompt_tokens ?? 0,
            outputTokens: body.usage?.completion_tokens ?? 0,
            requests: 1,
          },
          raw: body,
        };
        return { payload: answer, usage: answer.usage };
      },
    });

    return { ...result.payload, costUsd: result.costUsd, cached: result.cached };
  },
};
