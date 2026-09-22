import { prisma } from '@/lib/db';

/**
 * Numbers for `[[city-stats]]` / `[[industry-stats]]` and the data gate (spec
 * 11.4), computed only from our own scan results. Never invented.
 */

export type LocationStats = {
  results: number;
  /** Distinct businesses named across the answers. */
  businesses: number;
  /** Share of answers that name at least one business (0–1). */
  shareNamingBusiness: number;
  averageBusinessesNamed: number;
  sourceTypes: { type: string; share: number }[];
  since: Date;
  lastScanAt: Date | null;
};

const SOURCE_TYPES: { type: string; hosts: RegExp }[] = [
  {
    type: 'Review sites and directories',
    hosts: /(yelp|google|bbb|angi|homeadvisor|thumbtack|healthgrades|zocdoc|avvo|justia|martindale|tripadvisor|trustpilot|checkatrade|yell|homestars|hipages|productreview|g2|capterra|clutch|goodfirms|realself|zillow|realtor|nextdoor|superlawyers|findlaw)\./,
  },
  { type: 'Social media and forums', hosts: /(facebook|instagram|linkedin|reddit|youtube|x|twitter|tiktok|quora)\./ },
  { type: 'News and publications', hosts: /(news|times|post|journal|herald|tribune|bbc|cnn|forbes|guardian|reuters|abc|cbc|nytimes)\./ },
];

export function sourceTypeOf(url: string): string {
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Other';
  }
  return SOURCE_TYPES.find((entry) => entry.hosts.test(`${host}.`))?.type ?? 'Business websites';
}

export function summarize(rows: { competitors: unknown; citations: unknown; createdAt: Date }[], since: Date): LocationStats {
  const names = new Set<string>();
  let naming = 0;
  let namedTotal = 0;
  const sources = new Map<string, number>();
  let citationTotal = 0;
  let last: Date | null = null;

  for (const row of rows) {
    const competitors = Array.isArray(row.competitors) ? row.competitors.filter((name): name is string => typeof name === 'string') : [];
    if (competitors.length > 0) naming += 1;
    namedTotal += competitors.length;
    for (const name of competitors) names.add(name.trim().toLowerCase());

    const citations = Array.isArray(row.citations) ? (row.citations as { url?: unknown }[]) : [];
    for (const citation of citations) {
      if (typeof citation?.url !== 'string') continue;
      const type = sourceTypeOf(citation.url);
      sources.set(type, (sources.get(type) ?? 0) + 1);
      citationTotal += 1;
    }
    if (!last || row.createdAt > last) last = row.createdAt;
  }

  return {
    results: rows.length,
    businesses: names.size,
    shareNamingBusiness: rows.length ? naming / rows.length : 0,
    averageBusinessesNamed: rows.length ? namedTotal / rows.length : 0,
    sourceTypes: [...sources.entries()]
      .map(([type, count]) => ({ type, share: citationTotal ? count / citationTotal : 0 }))
      .sort((a, b) => b.share - a.share),
    since,
    lastScanAt: last,
  };
}

/** Results for a market (and optionally a city and an industry) over the last `days`. */
export async function locationStats(input: {
  marketCode: string;
  city?: string | null;
  industryId?: string | null;
  days?: number;
  now?: Date;
}): Promise<LocationStats> {
  const now = input.now ?? new Date();
  const since = new Date(now.getTime() - (input.days ?? 60) * 24 * 60 * 60 * 1000);
  const rows = await prisma.scanResult.findMany({
    where: {
      createdAt: { gte: since },
      scanRun: {
        marketCode: input.marketCode.toUpperCase(),
        ...(input.city ? { city: { equals: input.city, mode: 'insensitive' } } : {}),
        ...(input.industryId ? { industryId: input.industryId } : {}),
      },
    },
    select: { competitors: true, citations: true, createdAt: true },
    take: 5000,
  });
  return summarize(rows, since);
}

/** The whole-network view for `[[report:index]]`: per industry, share of answers naming a business. */
export async function visibilityIndex(days = 90): Promise<{ industry: string; results: number; averageBusinessesNamed: number; topSource: string | null }[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const industries = await prisma.industry.findMany({ where: { active: true }, select: { id: true, name: true } });
  const out: { industry: string; results: number; averageBusinessesNamed: number; topSource: string | null }[] = [];
  for (const industry of industries) {
    const rows = await prisma.scanResult.findMany({
      where: { createdAt: { gte: since }, scanRun: { industryId: industry.id } },
      select: { competitors: true, citations: true, createdAt: true },
      take: 3000,
    });
    if (rows.length < 20) continue;
    const stats = summarize(rows, since);
    out.push({
      industry: industry.name,
      results: stats.results,
      averageBusinessesNamed: Math.round(stats.averageBusinessesNamed * 10) / 10,
      topSource: stats.sourceTypes[0]?.type ?? null,
    });
  }
  return out.sort((a, b) => b.results - a.results);
}
