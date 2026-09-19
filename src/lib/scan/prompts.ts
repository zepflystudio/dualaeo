import { z } from 'zod';
import { callAi, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';

export type PromptSubject = {
  category: string;
  city: string;
  state: string;
};

/**
 * Templates cover the buyer intents that matter most; the LLM pass adds the
 * long tail. Templates alone are enough to run a scan with no AI spend.
 */
export const PROMPT_TEMPLATES = [
  'best {category} company in {city} {state}',
  'who should I call for emergency {category} in {city}',
  'top rated {category} contractors near {city} {state}',
  'affordable {category} repair in {city}',
  '{category} company with the best reviews in {city} {state}',
  'who does same day {category} service in {city}',
  'licensed and insured {category} contractor {city} {state}',
  'how much does {category} work cost in {city}',
  'best {category} company for older homes in {city}',
  'who do people recommend for {category} in {city} {state}',
  '{category} companies that offer financing in {city}',
  'most trusted {category} contractor near me in {city} {state}',
];

export function renderTemplates(subject: PromptSubject): string[] {
  return PROMPT_TEMPLATES.map((template) =>
    template
      .replaceAll('{category}', subject.category)
      .replaceAll('{city}', subject.city)
      .replaceAll('{state}', subject.state),
  );
}

const generatedSchema = z.object({ prompts: z.array(z.string().min(8).max(160)).max(80) });

function dedupe(prompts: string[], limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const prompt of prompts) {
    const key = prompt.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(prompt.trim());
    if (out.length >= limit) break;
  }
  return out;
}

/** One cheap call for realistic long-tail buyer questions. */
export async function generateBuyerPrompts(input: {
  subject: PromptSubject;
  limit: number;
  attribution: CallAttribution;
}): Promise<string[]> {
  const templates = renderTemplates(input.subject);
  if (input.limit <= templates.length) return dedupe(templates, input.limit);

  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = config.scanModel || 'openai/gpt-4o-mini';
  const wanted = input.limit - templates.length;

  const instruction = [
    `Write ${wanted} short questions a homeowner in ${input.subject.city}, ${input.subject.state} would type into ChatGPT when hiring a ${input.subject.category} company.`,
    'Cover urgency, price, trust, financing, specific jobs and neighbourhood wording.',
    'No brand names. One question per item, under 14 words.',
    'Reply as JSON: {"prompts":["...", "..."]}',
  ].join('\n');

  try {
    const result = await callAi<{ json: unknown }>({
      provider: 'openrouter',
      model,
      kind: 'PLAN',
      attribution: input.attribution,
      requiredFields: ['apiKey'],
      mock: () => ({
        payload: { json: { prompts: mockLongTail(input.subject, wanted) } },
        usage: { inputTokens: Math.round(instruction.length / 4), outputTokens: wanted * 12 },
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
              max_tokens: 1200,
              temperature: 0.8,
              response_format: { type: 'json_object' },
              messages: [{ role: 'user', content: instruction }],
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

    const parsed = generatedSchema.safeParse(result.payload.json);
    return dedupe([...templates, ...(parsed.success ? parsed.data.prompts : [])], input.limit);
  } catch {
    // The scan is still useful on templates alone.
    return dedupe(templates, input.limit);
  }
}

const LONG_TAIL = [
  'who can replace {category} this week in {city}',
  'is {category} work covered by insurance in {state}',
  'what does a {category} inspection cost in {city}',
  'best {category} company for a small budget in {city}',
  'which {category} company has the longest warranty in {city}',
  '{category} contractor that works weekends in {city} {state}',
  'how do I find an honest {category} company in {city}',
  'who fixes {category} problems fast in {city}',
  'top {category} companies for rental properties in {city}',
  'what questions should I ask a {category} contractor in {city}',
  '{category} company with financing and no money down {city}',
  'highest rated {category} crew near downtown {city}',
  'emergency {category} help at night in {city} {state}',
  'who do realtors recommend for {category} in {city}',
  'best value {category} company in {city} {state}',
];

function mockLongTail(subject: PromptSubject, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < count; i += 1) {
    const template = LONG_TAIL[i % LONG_TAIL.length];
    const suffix = i >= LONG_TAIL.length ? ` (${Math.floor(i / LONG_TAIL.length) + 1})` : '';
    out.push(
      template
        .replaceAll('{category}', subject.category)
        .replaceAll('{city}', subject.city)
        .replaceAll('{state}', subject.state) + suffix,
    );
  }
  return out;
}

/**
 * Makes sure the workspace has at least `limit` active prompts, generating the
 * missing ones. Existing MANUAL prompts are never replaced.
 */
export async function ensureWorkspacePrompts(input: {
  workspaceId: string;
  subject: PromptSubject;
  limit: number;
}): Promise<{ id: string; text: string }[]> {
  const existing = await prisma.prompt.findMany({
    where: { workspaceId: input.workspaceId, active: true },
    orderBy: [{ source: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, text: true },
  });
  if (existing.length >= input.limit) return existing.slice(0, input.limit);

  const generated = await generateBuyerPrompts({
    subject: input.subject,
    limit: input.limit,
    attribution: { workspaceId: input.workspaceId },
  });

  const have = new Set(existing.map((prompt) => prompt.text.toLowerCase()));
  const toCreate = generated
    .filter((text) => !have.has(text.toLowerCase()))
    .slice(0, input.limit - existing.length);

  if (toCreate.length > 0) {
    await prisma.prompt.createMany({
      data: toCreate.map((text) => ({
        workspaceId: input.workspaceId,
        text,
        intent: 'hire',
        source: 'AUTO' as const,
      })),
    });
  }

  return prisma.prompt.findMany({
    where: { workspaceId: input.workspaceId, active: true },
    orderBy: [{ source: 'asc' }, { createdAt: 'asc' }],
    take: input.limit,
    select: { id: true, text: true },
  });
}
