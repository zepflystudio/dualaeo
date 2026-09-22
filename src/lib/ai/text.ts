import { callAi, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { getProviderConfig } from '@/lib/settings';
import type { CostKind } from '@/generated/prisma/enums';

/**
 * Plain-text generation through the one metered door (`lib/ai/call.ts`).
 * Used by briefs, drafts and directory descriptions in the growth tabs.
 */
export async function generateText(input: {
  system: string;
  prompt: string;
  kind: CostKind;
  attribution?: CallAttribution;
  mock: string;
  maxTokens?: number;
  model?: string;
}): Promise<{ text: string; costUsd: number; mocked: boolean }> {
  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = input.model || config.contentModel || 'anthropic/claude-3.5-sonnet';

  const result = await callAi<{ text: string }>({
    provider: 'openrouter',
    model,
    kind: input.kind,
    attribution: input.attribution,
    requiredFields: ['apiKey'],
    mock: () => ({
      payload: { text: input.mock },
      usage: { inputTokens: Math.round((input.system.length + input.prompt.length) / 4), outputTokens: Math.round(input.mock.length / 4) },
    }),
    execute: async (providerConfig) => {
      const body = await withTimeout(60_000, async (signal) => {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal,
          headers: {
            Authorization: `Bearer ${providerConfig.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            max_tokens: input.maxTokens ?? 4000,
            messages: [
              { role: 'system', content: input.system },
              { role: 'user', content: input.prompt },
            ],
          }),
        });
        if (!response.ok) throw new Error(`OpenRouter ${response.status}`);
        return (await response.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
      });
      return {
        payload: { text: body.choices?.[0]?.message?.content ?? '' },
        usage: {
          inputTokens: body.usage?.prompt_tokens ?? 0,
          outputTokens: body.usage?.completion_tokens ?? 0,
          requests: 1,
        },
      };
    },
  });

  return { text: result.payload.text, costUsd: result.costUsd, mocked: result.mocked };
}
