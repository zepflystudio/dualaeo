import { z } from 'zod';
import { callAi, type CallAttribution } from '@/lib/ai/call';
import { countryName, placeLabel, type BusinessSubject } from '@/lib/business';
import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { getProviderConfig } from '@/lib/settings';

export type PromptSubject = Pick<
  BusinessSubject,
  'industry' | 'country' | 'region' | 'city' | 'isLocal' | 'language'
>;

/**
 * Used only when an industry has no templates of its own yet. The real ones
 * live on `Industry.promptTemplates` and are edited in Super Admin.
 */
export const DEFAULT_TEMPLATES = [
  'best {industry} in {place}',
  'top rated {industry} in {place}',
  '{industry} with the best reviews in {place}',
  'affordable {industry} in {place}',
  'who do people recommend for {industry} in {place}',
  'how do I choose a {industry} in {place}',
  'most trusted {industry} in {place}',
  'what does a good {industry} cost in {place}',
];

/** An industry's templates, or the defaults when it has none. */
export function templatesFor(industry: { promptTemplates: unknown } | null | undefined): string[] {
  const raw = industry?.promptTemplates;
  const templates = Array.isArray(raw) ? raw.filter((t): t is string => typeof t === 'string' && t.trim() !== '') : [];
  return templates.length > 0 ? templates : DEFAULT_TEMPLATES;
}

/**
 * Templates cover the buyer intents that matter most; the LLM pass adds the
 * long tail. Templates alone are enough to run a scan with no AI spend. The
 * city only appears for local businesses; everyone else is asked about by country.
 */
export function renderTemplates(templates: string[], subject: PromptSubject): string[] {
  const place = placeLabel(subject);
  return templates.map((template) =>
    template
      .replaceAll('{industry}', subject.industry)
      .replaceAll('{place}', place)
      .replaceAll('{city}', subject.isLocal && subject.city ? subject.city : place)
      .replaceAll('{region}', subject.region ?? '')
      .replaceAll('{country}', countryName(subject.country))
      .replace(/\s+/g, ' ')
      .trim(),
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
  templates: string[];
  limit: number;
  attribution: CallAttribution;
}): Promise<string[]> {
  const templates = renderTemplates(input.templates, input.subject);
  if (input.limit <= templates.length) return dedupe(templates, input.limit);

  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = config.scanModel || 'openai/gpt-4o-mini';
  const wanted = input.limit - templates.length;

  const instruction = [
    `Write ${wanted} short questions a buyer in ${placeLabel(input.subject)} would type into ChatGPT when choosing a ${input.subject.industry}.`,
    'Cover urgency, price, trust, comparisons, specific needs and local wording where it fits.',
    `Write in the language with code "${input.subject.language}".`,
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
  'which {industry} can start this week in {place}',
  'what does a {industry} usually cost in {place}',
  'best {industry} for a small budget in {place}',
  'which {industry} has the best guarantee in {place}',
  '{industry} that works weekends in {place}',
  'how do I find an honest {industry} in {place}',
  'which {industry} responds fastest in {place}',
  'top {industry} for small businesses in {place}',
  'what questions should I ask a {industry} in {place}',
  '{industry} with flexible payment options in {place}',
  'highest rated {industry} near me in {place}',
  'who is the most experienced {industry} in {place}',
  'which {industry} do professionals recommend in {place}',
  'best value {industry} in {place}',
  'is it worth paying more for a top {industry} in {place}',
];

function mockLongTail(subject: PromptSubject, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < count; i += 1) {
    const template = LONG_TAIL[i % LONG_TAIL.length];
    const suffix = i >= LONG_TAIL.length ? ` (${Math.floor(i / LONG_TAIL.length) + 1})` : '';
    out.push(renderTemplates([template], subject)[0] + suffix);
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
  templates: string[];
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
    templates: input.templates,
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
