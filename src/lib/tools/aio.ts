import { createHash } from 'node:crypto';
import { getAdapter } from '@/engines';
import { normalizePrompt } from '@/lib/ai/cache';
import { countryLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { ToolInputError } from './checks';

/**
 * AI Overview checker (spec 12.2): one keyword + country → does Google show
 * an AI Overview, and which sites it cites. About $0.002 through DataForSEO,
 * metered through callAi as kind TOOL and capped by the TOOLS_DAILY spend cap.
 * Answers are cached for 7 days per keyword + country, so repeats cost $0.
 */
export async function checkAiOverview(input: { keyword: string; country: string }) {
  const keyword = input.keyword.replace(/\s+/g, ' ').trim();
  if (keyword.length < 3 || keyword.length > 120) throw new ToolInputError('Enter a search between 3 and 120 characters.');
  const country = input.country.toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw new ToolInputError('Pick a country.');

  const engine = await prisma.engine.findFirst({ where: { provider: 'dataforseo', enabled: true } });
  if (!engine) throw new ToolInputError('The AI Overview checker is not available right now.');

  const cacheKey = createHash('sha256')
    .update(['tool-aio', normalizePrompt(keyword), country].join('|'))
    .digest('hex');

  const answer = await getAdapter(engine.provider).query(
    engine,
    { prompt: keyword, locale: `en-${country}` },
    {
      // The query carries no business: a neutral subject keeps mock answers brand-free.
      subject: {
        name: '',
        domain: '',
        industry: '',
        country,
        region: null,
        city: null,
        language: 'en',
        isLocal: false,
        brandNames: [],
        competitors: [],
      },
      attribution: { jobId: `tool:aio:${cacheKey.slice(0, 12)}` },
      costKind: 'TOOL',
      cacheKey,
      cacheTtlSeconds: 7 * 24 * 60 * 60,
      mode: 'live',
    },
  );

  const cited = [
    ...new Map(
      answer.citations
        .map((citation) => {
          try {
            return [new URL(citation.url).hostname.replace(/^www\./, ''), citation] as const;
          } catch {
            return null;
          }
        })
        .filter((entry): entry is readonly [string, (typeof answer.citations)[number]] => entry !== null),
    ).entries(),
  ].map(([host, citation]) => ({ host, url: citation.url, title: citation.title }));

  return {
    keyword,
    country,
    countryName: countryLabel(country),
    hasOverview: answer.text.trim().length > 0,
    excerpt: answer.text.slice(0, 600),
    cited,
    cached: answer.cached,
    costUsd: answer.costUsd,
  };
}
