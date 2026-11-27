import { callAi, ProviderNotConfigured, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { isAiMock } from '@/lib/env';
import { getProviderConfig, type ProviderConfig } from '@/lib/settings';
import type { CostKind } from '@/generated/prisma/enums';

/**
 * Plain-text generation through the one metered door (`lib/ai/call.ts`).
 *
 * Two tiers (spec 20): `long` writing goes to Claude first, `short` tasks to
 * ChatGPT first; each is the other's fallback and OpenRouter is the last one.
 * A provider without a key is skipped, so the order adapts to what the admin
 * has configured in /admin/integrations.
 */
export type TextTask = 'long' | 'short';

export type TextProvider = 'anthropic' | 'openai' | 'openrouter';

const ROUTES: Record<TextTask, TextProvider[]> = {
  long: ['anthropic', 'openai', 'openrouter'],
  short: ['openai', 'anthropic', 'openrouter'],
};

const DEFAULT_MODELS: Record<TextProvider, Record<TextTask, string>> = {
  anthropic: { long: 'claude-sonnet-5-5', short: 'claude-haiku-5-5' },
  openai: { long: 'gpt-5', short: 'gpt-5-mini' },
  openrouter: { long: 'anthropic/claude-sonnet-5-5', short: 'openai/gpt-5-mini' },
};

/** The order to try providers in, given which ones have a key. Pure, for tests. */
export function providerOrder(task: TextTask, configured: Record<TextProvider, boolean>): TextProvider[] {
  return ROUTES[task].filter((provider) => configured[provider]);
}

export function modelFor(provider: TextProvider, task: TextTask, config: ProviderConfig): string {
  if (provider === 'openrouter') return config.contentModel || DEFAULT_MODELS.openrouter[task];
  // A model set in the admin applies to long-form; short tasks keep the cheaper default unless one is set.
  if (task === 'long') return config.model || DEFAULT_MODELS[provider].long;
  return config.shortModel || DEFAULT_MODELS[provider].short;
}

type RawResult = { text: string; inputTokens: number; outputTokens: number };

async function callAnthropic(config: ProviderConfig, model: string, input: GenerateTextInput): Promise<RawResult> {
  const body = await withTimeout(input.timeoutMs ?? 120_000, async (signal) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: input.maxTokens ?? 4000,
        system: input.system,
        messages: [{ role: 'user', content: input.prompt }],
      }),
    });
    if (!response.ok) throw new Error(`Anthropic ${response.status}`);
    return (await response.json()) as {
      content?: { type: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
  });
  return {
    text: (body.content ?? []).filter((part) => part.type === 'text').map((part) => part.text ?? '').join(''),
    inputTokens: body.usage?.input_tokens ?? 0,
    outputTokens: body.usage?.output_tokens ?? 0,
  };
}

async function callOpenAiCompatible(
  url: string,
  config: ProviderConfig,
  model: string,
  input: GenerateTextInput,
): Promise<RawResult> {
  const body = await withTimeout(input.timeoutMs ?? 120_000, async (signal) => {
    const response = await fetch(url, {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        max_completion_tokens: input.maxTokens ?? 4000,
        ...(input.json ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: input.system },
          { role: 'user', content: input.prompt },
        ],
      }),
    });
    if (!response.ok) throw new Error(`${new URL(url).hostname} ${response.status}`);
    return (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
  });
  return {
    text: body.choices?.[0]?.message?.content ?? '',
    inputTokens: body.usage?.prompt_tokens ?? 0,
    outputTokens: body.usage?.completion_tokens ?? 0,
  };
}

function transport(provider: TextProvider) {
  if (provider === 'anthropic') return callAnthropic;
  if (provider === 'openai') {
    return (config: ProviderConfig, model: string, input: GenerateTextInput) =>
      callOpenAiCompatible('https://api.openai.com/v1/chat/completions', config, model, input);
  }
  return (config: ProviderConfig, model: string, input: GenerateTextInput) =>
    callOpenAiCompatible('https://openrouter.ai/api/v1/chat/completions', config, model, input);
}

export type GenerateTextInput = {
  system: string;
  prompt: string;
  kind: CostKind;
  attribution?: CallAttribution;
  /** Deterministic text returned when AI_MOCK=1. */
  mock: string;
  maxTokens?: number;
  /** Forces an OpenRouter model id (legacy callers). */
  model?: string;
  task?: TextTask;
  /** Ask for a JSON object (OpenAI-compatible providers honour it; Claude is told in the prompt). */
  json?: boolean;
  timeoutMs?: number;
};

export type GenerateTextResult = { text: string; costUsd: number; mocked: boolean; provider: TextProvider; model: string };

export async function generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
  const task = input.task ?? 'long';
  const configs = Object.fromEntries(
    await Promise.all(
      (['anthropic', 'openai', 'openrouter'] as const).map(async (provider) => [
        provider,
        await getProviderConfig(provider).catch(() => ({}) as ProviderConfig),
      ]),
    ),
  ) as Record<TextProvider, ProviderConfig>;

  // A legacy caller that names an OpenRouter model keeps getting OpenRouter.
  let order: TextProvider[] = input.model
    ? ['openrouter']
    : providerOrder(task, {
        anthropic: Boolean(configs.anthropic.apiKey),
        openai: Boolean(configs.openai.apiKey),
        openrouter: Boolean(configs.openrouter.apiKey),
      });
  // In mock mode nothing is called, so the first route stands in for all of them.
  if (isAiMock() && order.length === 0) order = [ROUTES[task][0]];
  if (order.length === 0) throw new ProviderNotConfigured('anthropic, openai or openrouter');

  let lastError: unknown;
  for (const provider of order) {
    const model = input.model ?? modelFor(provider, task, configs[provider]);
    try {
      const result = await callAi<{ text: string }>({
        provider,
        model,
        kind: input.kind,
        attribution: input.attribution,
        requiredFields: ['apiKey'],
        mock: () => ({
          payload: { text: input.mock },
          usage: {
            inputTokens: Math.round((input.system.length + input.prompt.length) / 4),
            outputTokens: Math.round(input.mock.length / 4),
          },
        }),
        execute: async (config) => {
          const raw = await transport(provider)(config, model, input);
          if (!raw.text.trim()) throw new Error(`${provider} returned an empty answer`);
          return {
            payload: { text: raw.text },
            usage: { inputTokens: raw.inputTokens, outputTokens: raw.outputTokens, requests: 1 },
          };
        },
      });
      return { text: result.payload.text, costUsd: result.costUsd, mocked: result.mocked, provider, model };
    } catch (error) {
      // Spend caps are a decision, not an outage: never route around them.
      if (error instanceof Error && error.name === 'SpendCapExceeded') throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Every AI provider failed.');
}

/** Pulls the first JSON object out of a model answer (models sometimes wrap it in prose or fences). */
export function parseJsonObject<T>(text: string): T | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
