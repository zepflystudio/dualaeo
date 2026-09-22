import { z } from 'zod';
import { callAi } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';
import { getProviderConfig } from '@/lib/settings';
import type { Citation, ScanSubject } from '@/engines/types';
import type { CallAttribution } from '@/lib/ai/call';
import type { Sentiment } from '@/generated/prisma/enums';
import { placeLabel } from '@/lib/business';

export type ParsedResult = {
  mentioned: boolean;
  /** 1-based rank in the answer's recommendation list, null when unranked. */
  position: number | null;
  sentiment: Sentiment;
  competitors: string[];
  /** True when the deterministic pass was not confident and an LLM decided. */
  usedLlm: boolean;
  /** Not confident and no LLM allowed (free check): shown as "mentioned (unclear)". */
  unclear?: boolean;
};

const NEGATIVE_MARKERS = [
  'avoid',
  'not recommended',
  "wouldn't recommend",
  'would not recommend',
  'poor reviews',
  'complaints about',
  'stay away',
];

const HEDGE_MARKERS = ['also worth', 'also consider', 'may also', 'another option', 'honourable mention', 'honorable mention'];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[‘’“”]/g, "'")
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Drops the suffixes businesses add but assistants often omit. */
function brandCore(value: string): string {
  return normalize(value)
    .replace(
      /\b(llc|inc|co|company|corp|corporation|ltd|services|service|solutions|group|and sons|the)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function bareDomain(domain: string): string {
  return domain
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
}

/** Splits an answer into its numbered / bulleted recommendation lines. */
export function listLines(text: string): { index: number; line: string }[] {
  const lines = text.split(/\r?\n/);
  const out: { index: number; line: string }[] = [];
  let rank = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^(\d+)[.)]\s+/.test(line) || /^[-*•]\s+/.test(line) || /^#{1,4}\s*\d+[.)]?\s+/.test(line)) {
      rank += 1;
      out.push({ index: rank, line: line.replace(/^(\d+[.)]|[-*•]|#{1,4})\s*/, '') });
    }
  }
  return out;
}

function nameFromLine(line: string): string {
  const bold = line.match(/\*\*(.+?)\*\*/);
  if (bold?.[1]) return bold[1].trim();
  const beforeDash = line.split(/\s+[—–-]\s+/)[0] ?? line;
  return beforeDash.replace(/[:*]/g, '').trim();
}

/** Business names other than the subject, in the order the answer ranks them. */
export function extractCompetitors(text: string, subject: ScanSubject): string[] {
  const ours = new Set(subject.brandNames.map(brandCore).filter(Boolean));
  const seen = new Set<string>();
  const out: string[] = [];

  for (const { line } of listLines(text)) {
    const name = nameFromLine(line);
    if (!name || name.length < 3 || name.length > 60) continue;
    const core = brandCore(name);
    if (!core || ours.has(core)) continue;
    if (seen.has(core)) continue;
    seen.add(core);
    out.push(name);
  }
  return out.slice(0, 10);
}

function sentimentFor(text: string, matchedLine: string | null): Sentiment {
  const haystack = (matchedLine ?? text).toLowerCase();
  if (NEGATIVE_MARKERS.some((marker) => haystack.includes(marker))) return 'NEGATIVE';
  if (HEDGE_MARKERS.some((marker) => haystack.includes(marker))) return 'NEUTRAL';
  return 'POSITIVE';
}

/**
 * Deterministic first pass: exact and suffix-tolerant matching of the brand
 * names and the domain. No AI call, no cost — the LLM only sees the answers
 * this pass cannot settle.
 */
export function parseDeterministic(input: {
  text: string;
  citations: Citation[];
  subject: ScanSubject;
}): ParsedResult & { confident: boolean } {
  const { text, citations, subject } = input;
  const normalizedText = normalize(text);
  const domain = bareDomain(subject.domain);
  const domainHit =
    normalizedText.includes(normalize(domain)) ||
    citations.some((citation) => bareDomain(citation.url).endsWith(domain));

  const cores = subject.brandNames.map(brandCore).filter(Boolean);
  const nameHit = cores.some((core) => normalizedText.includes(core));
  const mentioned = nameHit || domainHit;

  const rows = listLines(text);
  let position: number | null = null;
  let matchedLine: string | null = null;
  for (const row of rows) {
    const core = brandCore(nameFromLine(row.line));
    const lineNormalized = normalize(row.line);
    if (cores.some((c) => core === c || lineNormalized.includes(c))) {
      position = row.index;
      matchedLine = row.line;
      break;
    }
  }

  const competitors = extractCompetitors(text, subject);

  // Ambiguity: the brand is in the prose but not in the ranked list, or the
  // only signal is a citation. Those go to the cheap model.
  const confident =
    (!mentioned && rows.length > 0) || (mentioned && position !== null) || text.trim() === '';

  return {
    mentioned,
    position,
    sentiment: mentioned ? sentimentFor(text, matchedLine) : 'ABSENT',
    competitors,
    usedLlm: false,
    confident,
  };
}

const extractionSchema = z.object({
  mentioned: z.boolean(),
  position: z.number().int().min(1).max(50).nullable(),
  sentiment: z.enum(['POSITIVE', 'NEUTRAL', 'NEGATIVE', 'ABSENT']),
  competitors: z.array(z.string().min(1).max(80)).max(10),
});

function stripFences(value: string): string {
  return value
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
}

/** Cheap strict-JSON extraction for the answers the deterministic pass cannot settle. */
export async function extractWithLlm(input: {
  text: string;
  subject: ScanSubject;
  attribution: CallAttribution;
  model?: string;
}): Promise<ParsedResult | null> {
  const config = await getProviderConfig('openrouter').catch(() => ({}) as Record<string, string>);
  const model = input.model ?? config.scanModel ?? 'openai/gpt-4o-mini';
  const brand = input.subject.brandNames[0] ?? input.subject.domain;

  const prompt = [
    `Business: ${brand} (${input.subject.domain}) — ${input.subject.industry} in ${placeLabel(input.subject)}.`,
    'Read the assistant answer below and reply with JSON only, no prose:',
    '{"mentioned":bool,"position":int|null,"sentiment":"POSITIVE"|"NEUTRAL"|"NEGATIVE"|"ABSENT","competitors":[string]}',
    'position is the 1-based rank of the business in the recommendation list, null if it is not ranked.',
    'sentiment is ABSENT when the business is not mentioned at all.',
    '---',
    input.text.slice(0, 6000),
  ].join('\n');

  try {
    const result = await callAi<{ json: unknown }>({
      provider: 'openrouter',
      model,
      kind: 'PARSE',
      attribution: input.attribution,
      requiredFields: ['apiKey'],
      mock: () => {
        const deterministic = parseDeterministic({
          text: input.text,
          citations: [],
          subject: input.subject,
        });
        return {
          payload: {
            json: {
              mentioned: deterministic.mentioned,
              position: deterministic.position,
              sentiment: deterministic.sentiment,
              competitors: deterministic.competitors,
            },
          },
          usage: { inputTokens: Math.round(prompt.length / 4), outputTokens: 60 },
        };
      },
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
              max_tokens: 300,
              temperature: 0,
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

        const content = stripFences(body.choices?.[0]?.message?.content ?? '{}');
        return {
          payload: { json: JSON.parse(content) as unknown },
          usage: {
            inputTokens: body.usage?.prompt_tokens ?? 0,
            outputTokens: body.usage?.completion_tokens ?? 0,
            requests: 1,
          },
        };
      },
    });

    const parsed = extractionSchema.safeParse(result.payload.json);
    if (!parsed.success) return null;
    return { ...parsed.data, usedLlm: true };
  } catch {
    return null;
  }
}

/**
 * Full parse: deterministic first, LLM only when that pass is unsure. Falls
 * back to the deterministic answer if the model is unavailable or invalid.
 */
export async function parseAnswer(input: {
  text: string;
  citations: Citation[];
  subject: ScanSubject;
  attribution: CallAttribution;
  /** The free check never pays for parsing (spec 12.1). */
  allowLlm?: boolean;
}): Promise<ParsedResult> {
  const deterministic = parseDeterministic(input);
  if (deterministic.confident) {
    const { confident: _confident, ...rest } = deterministic;
    return rest;
  }
  if (input.allowLlm === false) {
    const { confident: _confident, ...rest } = deterministic;
    return { ...rest, unclear: true };
  }

  const llm = await extractWithLlm({
    text: input.text,
    subject: input.subject,
    attribution: input.attribution,
  });
  if (llm) return llm;

  const { confident: _confident, ...rest } = deterministic;
  return rest;
}
