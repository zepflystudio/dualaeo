import { prisma } from '@/lib/db';
import { passesDataGate } from './data-gate';
import { locationStats } from './stats';
import type { ContentType } from '@/generated/prisma/enums';

/**
 * Weekly job (spec 14.4.6): adds IDEA items to the content calendar, each with
 * the reason it was suggested. Nothing is published automatically.
 */

export type Opportunity = {
  title: string;
  path: string;
  type: ContentType;
  primaryKeyword: string;
  reason: string;
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export async function findOpportunities(now: Date = new Date()): Promise<Opportunity[]> {
  const out: Opportunity[] = [];
  const pages = await prisma.contentPage.findMany({ select: { path: true, primaryKeyword: true } });
  const paths = new Set(pages.map((page) => page.path));
  const keywords = new Set(pages.map((page) => page.primaryKeyword.toLowerCase()).filter(Boolean));

  // 1. GSC queries with impressions but a weak position and no page of their own.
  const since = new Date(now.getTime() - 28 * 86_400_000);
  const gsc = await prisma.gscStat.findMany({
    where: { kind: 'query', date: { gte: since }, impressions: { gte: 20 } },
    orderBy: { impressions: 'desc' },
    take: 100,
  });
  for (const row of gsc) {
    if (row.position < 8 || row.position > 30) continue;
    if (keywords.has(row.key.toLowerCase())) continue;
    out.push({
      title: row.key.replace(/^\w/, (char) => char.toUpperCase()),
      path: `/guides/${slugify(row.key)}`,
      type: 'GUIDE',
      primaryKeyword: row.key,
      reason: `Search Console: position ${row.position.toFixed(1)} with ${row.impressions} impressions and no dedicated page`,
    });
  }

  // 2. High-priority keywords with no target page.
  const priority = await prisma.keyword.findMany({ where: { priority: { in: ['High', 'HIGH'] }, targetPageId: null }, take: 50 });
  for (const keyword of priority) {
    if (keywords.has(keyword.term.toLowerCase())) continue;
    out.push({
      title: keyword.term.replace(/^\w/, (char) => char.toUpperCase()),
      path: keyword.targetPath || `/guides/${slugify(keyword.term)}`,
      type: 'GUIDE',
      primaryKeyword: keyword.term,
      reason: 'High-priority keyword with no page',
    });
  }

  // 3. Industry × city pairs whose data gate now passes.
  const industries = await prisma.industry.findMany({ where: { isLocal: true, active: true }, take: 12, select: { id: true, slug: true, name: true } });
  const cities = await prisma.marketCity.findMany({
    where: { market: { enabled: true } },
    take: 12,
    select: { name: true, slug: true, marketCode: true, market: { select: { slug: true } } },
  });
  for (const industry of industries) {
    for (const city of cities) {
      const path = `/ai-seo-for/${industry.slug}/${city.slug}`;
      if (paths.has(path)) continue;
      const stats = await locationStats({ marketCode: city.marketCode, city: city.name, industryId: industry.id, days: 60 });
      if (!passesDataGate(stats)) continue;
      out.push({
        title: `AI SEO for ${industry.name.toLowerCase()} in ${city.name}`,
        path,
        type: 'INDUSTRY_CITY',
        primaryKeyword: `ai seo for ${industry.slug.replace(/-/g, ' ')} ${city.name.toLowerCase()}`,
        reason: `Data gate passed: ${stats.results} results, ${stats.businesses} businesses named`,
      });
    }
  }

  // 4. Phase-2 markets with no country page yet.
  const markets = await prisma.market.findMany({ where: { phase: 'PHASE_2' }, select: { name: true, slug: true, code: true } });
  for (const market of markets) {
    const path = `/ai-seo/${market.slug}`;
    if (paths.has(path)) continue;
    out.push({
      title: `AI SEO in ${market.name}`,
      path,
      type: 'COUNTRY',
      primaryKeyword: `ai seo ${market.name.toLowerCase()}`,
      reason: 'Phase-2 market with no country page',
    });
  }

  return out.slice(0, 20);
}

/** Adds the opportunities as IDEA calendar items, skipping ones already queued. */
export async function queueOpportunities(now: Date = new Date()): Promise<{ added: number }> {
  const opportunities = await findOpportunities(now);
  let added = 0;
  for (const opportunity of opportunities) {
    const existing = await prisma.contentCalendarItem.findFirst({ where: { path: opportunity.path } });
    if (existing) continue;
    await prisma.contentCalendarItem.create({
      data: {
        type: opportunity.type,
        slug: opportunity.path.split('/').filter(Boolean).pop() ?? '',
        path: opportunity.path,
        title: opportunity.title,
        primaryKeyword: opportunity.primaryKeyword,
        angle: `Opportunity: ${opportunity.reason}`,
        status: 'IDEA',
        dueDate: new Date(now.getTime() + 14 * 86_400_000),
      },
    });
    added++;
  }
  return { added };
}
