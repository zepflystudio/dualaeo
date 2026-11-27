import { callAi } from '@/lib/ai/call';
import { appUrl } from '@/lib/env';
import { withTimeout } from '@/lib/concurrency';
import { mockAnswer } from './mock';
import type { EngineAdapter, EngineAnswer, EngineContext, EngineQuery, EngineRow } from './types';

const TIMEOUT_MS = 30_000;

type ChatCompletion = {
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

function toAnswer(body: ChatCompletion): EngineAnswer {
  const text = body.choices?.[0]?.message?.content ?? '';
  return {
    text,
    citations: [],
    usage: {
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
      requests: 1,
    },
    raw: body,
  };
}

/** ChatGPT, Claude, Gemini and Grok — one adapter, the model comes from the Engine row. */
export const openRouterAdapter: EngineAdapter = {
  provider: 'openrouter',

  async query(engine: EngineRow, input: EngineQuery, ctx: EngineContext) {
    const result = await callAi<EngineAnswer>({
      provider: 'openrouter',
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
          const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal,
            headers: {
              Authorization: `Bearer ${config.apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': appUrl(),
              'X-Title': 'BrandStudio360',
            },
            body: JSON.stringify({
              model: engine.model,
              max_tokens: input.maxTokens ?? 700,
              temperature: 0.2,
              messages: [
                {
                  role: 'system',
                  content:
                    'You are a helpful local-services assistant. Recommend specific named businesses with a short reason for each, as a numbered list.',
                },
                { role: 'user', content: input.prompt },
              ],
            }),
          });
          if (!response.ok) {
            throw new Error(`OpenRouter ${response.status}: ${await response.text()}`);
          }
          return (await response.json()) as ChatCompletion;
        });

        const answer = toAnswer(body);
        return { payload: answer, usage: answer.usage };
      },
    });

    return { ...result.payload, costUsd: result.costUsd, cached: result.cached };
  },
};
