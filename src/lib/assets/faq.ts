import { z } from 'zod';
import { callAi, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { getProviderConfig } from '@/lib/settings';
import type { Subject } from './generate';

export type Faq = { question: string; answer: string };

const faqSchema = z.object({
  faqs: z
    .array(z.object({ question: z.string().min(5).max(200), answer: z.string().min(20).max(1200) }))
    .min(1)
    .max(12),
});

function mockFaqs(subject: Subject, prompts: string[]) {
  return prompts.slice(0, 6).map((prompt) => ({
    question: prompt.endsWith('?') ? prompt : `${prompt}?`,
    answer: `${subject.name} handles this across ${subject.city}, ${subject.state}. Most ${subject.category} jobs are scoped the same day and quoted in writing before any work starts, with licensed crews and a written warranty. Call us and we will tell you honestly whether the job is worth doing now or can wait.`,
  }));
}

/**
 * FAQ content for the questions the business is losing, written by the content
 * model. Falls back to a deterministic draft if the model is unavailable, so a
 * scan never ends with nothing to review.
 */
export async function generateFaqsForWorkspace(input: {
  subject: Subject;
  lostPrompts: string[];
  attribution?: CallAttribution;
}): Promise<{ faqs: Faq[]; costUsd: number }> {
  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = config.contentModel || 'anthropic/claude-3.5-sonnet';
  const prompt = [
    `You write for ${input.subject.name}, a ${input.subject.category} company in ${input.subject.city}, ${input.subject.state}.`,
    'AI assistants are not recommending them for these buyer questions:',
    ...input.lostPrompts.slice(0, 8).map((question) => `- ${question}`),
    '',
    'Write up to 6 FAQ entries that answer those questions directly. Lead with the answer in the first 40–60 words.',
    'No hype, no superlatives, no claims about rankings. Mention the city naturally.',
    'Reply as JSON: {"faqs":[{"question":"...","answer":"..."}]}',
  ].join('\n');

  try {
    const result = await callAi<{ json: unknown }>({
      provider: 'openrouter',
      model,
      kind: 'CONTENT',
      attribution: input.attribution ?? { workspaceId: input.subject.workspaceId },
      requiredFields: ['apiKey'],
      mock: () => ({
        payload: { json: { faqs: mockFaqs(input.subject, input.lostPrompts) } },
        usage: { inputTokens: Math.round(prompt.length / 4), outputTokens: 700 },
      }),
      execute: async (providerConfig) => {
        const body = await withTimeout(30_000, async (signal) => {
          const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal,
            headers: {
              Authorization: `Bearer ${providerConfig.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              max_tokens: 2000,
              temperature: 0.4,
              response_format: { type: 'json_object' },
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (!response.ok) throw new Error(`OpenRouter ${response.status}`);
          return (await response.json()) as {
            choices?: { message?: { content?: string } }[];
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
        });
        return {
          payload: { json: JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as unknown },
          usage: {
            inputTokens: body.usage?.prompt_tokens ?? 0,
            outputTokens: body.usage?.completion_tokens ?? 0,
            requests: 1,
          },
        };
      },
    });

    const parsed = faqSchema.safeParse(result.payload.json);
    return {
      faqs: parsed.success ? parsed.data.faqs : mockFaqs(input.subject, input.lostPrompts),
      costUsd: result.costUsd,
    };
  } catch {
    return { faqs: mockFaqs(input.subject, input.lostPrompts), costUsd: 0 };
  }
}

