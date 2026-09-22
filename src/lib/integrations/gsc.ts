import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { getFreshAccessToken, getGoogleTokens } from './google';

export type SearchQueryRow = {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
};

/**
 * Top search queries for the workspace's domain. Read-only — we never write
 * anything back to Search Console.
 */
export async function fetchTopQueries(input: {
  workspaceId: string;
  days?: number;
  limit?: number;
}): Promise<SearchQueryRow[]> {
  const tokens = await getGoogleTokens(input.workspaceId, 'GSC');
  if (!tokens) return [];

  const workspace = await prisma.workspace.findUnique({
    where: { id: input.workspaceId },
    select: { domain: true, city: true, country: true, industry: { select: { name: true } } },
  });
  if (!workspace) return [];

  if (tokens.mock) {
    // Deterministic stand-in so the UI is exercisable without a real property.
    const industry = (workspace.industry?.name ?? 'business').toLowerCase();
    const place = workspace.city ?? workspace.country;
    return [
      { query: `${industry} ${place}`, clicks: 84, impressions: 1920, position: 4.2 },
      { query: `${industry} near me`, clicks: 51, impressions: 1440, position: 6.8 },
      { query: `${industry} cost ${place}`, clicks: 33, impressions: 980, position: 8.1 },
      { query: `best ${industry}`, clicks: 21, impressions: 760, position: 11.4 },
    ].slice(0, input.limit ?? 10);
  }

  const accessToken = await getFreshAccessToken(input.workspaceId, 'GSC');
  if (!accessToken) return [];

  const end = new Date();
  const start = new Date(end.getTime() - (input.days ?? 28) * 24 * 60 * 60 * 1000);

  try {
    return await withTimeout(20_000, async (signal) => {
      const response = await fetch(
        `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(`sc-domain:${workspace.domain}`)}/searchAnalytics/query`,
        {
          method: 'POST',
          signal,
          headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            startDate: start.toISOString().slice(0, 10),
            endDate: end.toISOString().slice(0, 10),
            dimensions: ['query'],
            rowLimit: input.limit ?? 10,
          }),
        },
      );
      if (!response.ok) return [];

      const body = (await response.json()) as {
        rows?: { keys?: string[]; clicks?: number; impressions?: number; position?: number }[];
      };

      return (body.rows ?? []).map((row) => ({
        query: row.keys?.[0] ?? '',
        clicks: row.clicks ?? 0,
        impressions: row.impressions ?? 0,
        position: Math.round((row.position ?? 0) * 10) / 10,
      }));
    });
  } catch {
    return [];
  }
}
