import { callAi, type CallAttribution } from '@/lib/ai/call';
import { withTimeout } from '@/lib/concurrency';

/**
 * DataForSEO research for autopilot (spec 20, A5/A7): organic results, keyword
 * ideas and competitor backlink gaps. Metered through `callAi` like every
 * provider call; deterministic fixtures under AI_MOCK=1.
 */
export type OrganicResult = { url: string; domain: string; title: string; description: string };
export type KeywordIdea = { keyword: string; searchVolume: number | null; competition: number | null };
export type GapDomain = { domain: string; linksToCompetitors: number; rank: number | null };

const LOCATION: Record<string, number> = { US: 2840, GB: 2826, CA: 2124, AU: 2036, IN: 2356, NZ: 2554, IE: 2372 };

async function dataForSeo<T>(path: string, payload: unknown, config: Record<string, string>): Promise<T> {
  return withTimeout(60_000, async (signal) => {
    const response = await fetch(`https://api.dataforseo.com/v3${path}`, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.login}:${config.password}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`DataForSEO ${response.status}`);
    return (await response.json()) as T;
  });
}

type TaskResponse<R> = { tasks?: { status_code?: number; status_message?: string; result?: R[] | null }[] };

function firstResult<R>(body: TaskResponse<R>): R | null {
  const task = body.tasks?.[0];
  if (task && task.status_code && task.status_code >= 40000) throw new Error(`DataForSEO: ${task.status_message ?? task.status_code}`);
  return task?.result?.[0] ?? null;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export async function organicResults(input: {
  query: string;
  country: string;
  language?: string;
  depth?: number;
  attribution?: CallAttribution;
}): Promise<OrganicResult[]> {
  const result = await callAi<OrganicResult[]>({
    provider: 'dataforseo',
    model: 'serp-organic',
    kind: 'PLAN',
    attribution: input.attribution,
    requiredFields: ['login', 'password'],
    cacheKey: `serp:${input.country}:${input.query.toLowerCase()}`,
    cacheTtlSeconds: 7 * 24 * 60 * 60,
    mock: () => ({
      payload: [1, 2, 3, 4, 5].map((index) => ({
        url: `https://local-guide-${index}.example/resources`,
        domain: `local-guide-${index}.example`,
        title: `Useful local links ${index}`,
        description: `A page that lists businesses and resources (${input.query}).`,
      })),
      usage: { requests: 1 },
    }),
    execute: async (config) => {
      const body = await dataForSeo<TaskResponse<{ items?: { type: string; url?: string; title?: string; description?: string }[] }>>(
        '/serp/google/organic/live/regular',
        [{ keyword: input.query, location_code: LOCATION[input.country] ?? 2840, language_code: input.language ?? 'en', depth: input.depth ?? 30 }],
        config,
      );
      const items = firstResult(body)?.items ?? [];
      return {
        payload: items
          .filter((item) => item.type === 'organic' && item.url)
          .map((item) => ({ url: item.url as string, domain: domainOf(item.url as string), title: item.title ?? '', description: item.description ?? '' })),
        usage: { requests: 1 },
      };
    },
  });
  return result.payload;
}

export async function keywordIdeas(input: {
  seeds: string[];
  country: string;
  language?: string;
  limit?: number;
  attribution?: CallAttribution;
}): Promise<KeywordIdea[]> {
  const seeds = input.seeds.filter(Boolean).slice(0, 5);
  if (seeds.length === 0) return [];
  const result = await callAi<KeywordIdea[]>({
    provider: 'dataforseo',
    model: 'keyword-ideas',
    kind: 'PLAN',
    attribution: input.attribution,
    requiredFields: ['login', 'password'],
    cacheKey: `kw-ideas:${input.country}:${seeds.join('|').toLowerCase()}`,
    cacheTtlSeconds: 30 * 24 * 60 * 60,
    mock: () => ({
      payload: seeds.flatMap((seed) => [
        { keyword: `how much does ${seed} cost`, searchVolume: 320, competition: 0.3 },
        { keyword: `${seed} checklist`, searchVolume: 140, competition: 0.2 },
        { keyword: `best ${seed} tips`, searchVolume: 90, competition: 0.25 },
      ]),
      usage: { requests: 1 },
    }),
    execute: async (config) => {
      const body = await dataForSeo<TaskResponse<{ items?: { keyword: string; keyword_info?: { search_volume?: number; competition?: number } }[] }>>(
        '/dataforseo_labs/google/keyword_ideas/live',
        [{ keywords: seeds, location_code: LOCATION[input.country] ?? 2840, language_code: input.language ?? 'en', limit: input.limit ?? 60 }],
        config,
      );
      const items = firstResult(body)?.items ?? [];
      return {
        payload: items.map((item) => ({
          keyword: item.keyword,
          searchVolume: item.keyword_info?.search_volume ?? null,
          competition: item.keyword_info?.competition ?? null,
        })),
        usage: { requests: 1 },
      };
    },
  });
  return result.payload;
}

/** Domains that link to at least one competitor and not to the client. */
export async function backlinkGap(input: {
  target: string;
  competitors: string[];
  limit?: number;
  attribution?: CallAttribution;
}): Promise<GapDomain[]> {
  const competitors = input.competitors.map(domainOf).filter((domain) => domain && domain !== domainOf(input.target)).slice(0, 5);
  if (competitors.length === 0) return [];
  const result = await callAi<GapDomain[]>({
    provider: 'dataforseo',
    model: 'backlinks-domain-intersection',
    kind: 'PLAN',
    attribution: input.attribution,
    requiredFields: ['login', 'password'],
    cacheKey: `gap:${domainOf(input.target)}:${competitors.join('|')}`,
    cacheTtlSeconds: 14 * 24 * 60 * 60,
    mock: () => ({
      payload: [1, 2, 3].map((index) => ({ domain: `industry-directory-${index}.example`, linksToCompetitors: 4 - index, rank: 300 - index * 40 })),
      usage: { requests: 1 },
    }),
    execute: async (config) => {
      const targets = Object.fromEntries(competitors.map((domain, index) => [String(index + 1), domain]));
      const body = await dataForSeo<TaskResponse<{ items?: { domain_intersection?: Record<string, { domain?: string; rank?: number }> }[] }>>(
        '/backlinks/domain_intersection/live',
        [{ targets, exclude_targets: [domainOf(input.target)], limit: input.limit ?? 50, include_subdomains: true }],
        config,
      );
      const items = firstResult(body)?.items ?? [];
      return {
        payload: items
          .map((item) => {
            const hits = Object.values(item.domain_intersection ?? {});
            return { domain: hits[0]?.domain ?? '', linksToCompetitors: hits.length, rank: hits[0]?.rank ?? null };
          })
          .filter((row) => row.domain),
        usage: { requests: 1 },
      };
    },
  });
  return result.payload;
}
