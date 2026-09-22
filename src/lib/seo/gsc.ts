import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';

/**
 * Search Console (spec 14.4.8). Reads the site's performance rows with the
 * OAuth refresh token stored in /admin/integrations and keeps `GscStat` in
 * sync. Everything else in the SEO tab degrades gracefully when it is off.
 */

export type GscRow = { key: string; clicks: number; impressions: number; ctr: number; position: number };

async function accessToken(): Promise<string | null> {
  const google = await getProviderConfig('google').catch(() => ({}) as Record<string, string>);
  const gsc = await getProviderConfig('gsc').catch(() => ({}) as Record<string, string>);
  const refreshToken = gsc.refreshToken || google.refreshToken;
  if (!refreshToken || !google.clientId || !google.clientSecret) return null;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: google.clientId,
      client_secret: google.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { access_token?: string };
  return body.access_token ?? null;
}

export async function gscSiteUrl(): Promise<string | null> {
  const config = await getProviderConfig('gsc').catch(() => ({}) as Record<string, string>);
  return config.siteUrl || null;
}

async function query(input: { dimension: 'page' | 'query' | 'date'; start: string; end: string; limit?: number }): Promise<GscRow[]> {
  const siteUrl = await gscSiteUrl();
  const token = await accessToken();
  if (!siteUrl || !token) return [];

  const response = await fetch(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        startDate: input.start,
        endDate: input.end,
        dimensions: [input.dimension],
        rowLimit: input.limit ?? 500,
      }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) return [];
  const body = (await response.json()) as {
    rows?: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[];
  };
  return (body.rows ?? []).map((row) => ({
    key: row.keys?.[0] ?? '',
    clicks: row.clicks ?? 0,
    impressions: row.impressions ?? 0,
    ctr: row.ctr ?? 0,
    position: row.position ?? 0,
  }));
}

/** Daily sync of the last 28 days for pages, queries and the daily totals. */
export async function syncGsc(now: Date = new Date()): Promise<{ rows: number; connected: boolean }> {
  if (isAiMock()) return { rows: 0, connected: false };
  const siteUrl = await gscSiteUrl();
  if (!siteUrl) return { rows: 0, connected: false };

  const end = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
  const start = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  let rows = 0;

  for (const dimension of ['page', 'query', 'date'] as const) {
    const result = await query({ dimension, start, end });
    for (const row of result) {
      const date = dimension === 'date' ? new Date(`${row.key}T00:00:00Z`) : new Date(`${end}T00:00:00Z`);
      const kind = dimension === 'date' ? 'total' : dimension;
      const key = dimension === 'date' ? 'all' : row.key;
      if (!key) continue;
      await prisma.gscStat.upsert({
        where: { date_kind_key: { date, kind, key } },
        create: { date, kind, key, clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position },
        update: { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position },
      });
      rows++;
    }
  }
  return { rows, connected: true };
}

export async function gscSummary(days = 28): Promise<{
  connected: boolean;
  totals: { clicks: number; impressions: number; ctr: number; position: number };
  trend: { date: string; clicks: number; impressions: number }[];
  topQueries: GscRow[];
  topPages: GscRow[];
}> {
  const since = new Date(Date.now() - days * 86_400_000);
  const [totals, queries, pages] = await Promise.all([
    prisma.gscStat.findMany({ where: { kind: 'total', date: { gte: since } }, orderBy: { date: 'asc' } }),
    prisma.gscStat.findMany({ where: { kind: 'query', date: { gte: since } }, orderBy: { clicks: 'desc' }, take: 25 }),
    prisma.gscStat.findMany({ where: { kind: 'page', date: { gte: since } }, orderBy: { clicks: 'desc' }, take: 25 }),
  ]);

  const clicks = totals.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = totals.reduce((sum, row) => sum + row.impressions, 0);
  return {
    connected: totals.length > 0 || queries.length > 0,
    totals: {
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : 0,
      position: totals.length ? totals.reduce((sum, row) => sum + row.position, 0) / totals.length : 0,
    },
    trend: totals.map((row) => ({ date: row.date.toISOString().slice(0, 10), clicks: row.clicks, impressions: row.impressions })),
    topQueries: queries.map((row) => ({ key: row.key, clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position })),
    topPages: pages.map((row) => ({ key: row.key, clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position })),
  };
}
