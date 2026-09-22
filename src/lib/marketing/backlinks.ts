import { prisma } from '@/lib/db';
import { safeFetchText } from '@/lib/fetch/safeFetch';
import { parseHtml } from '@/lib/html';
import { siteInfo } from '@/lib/seo/site';

/**
 * Weekly backlink check (spec 14.6.4). Source URLs come from an admin, so they
 * are fetched through safeFetch, and a link only counts when it still points at
 * our domain.
 */
export async function verifyBacklinks(limit = 100): Promise<{ checked: number; live: number; lost: number }> {
  const site = await siteInfo();
  const host = site.origin.replace(/^https?:\/\//, '');
  const rows = await prisma.backlink.findMany({ orderBy: [{ lastCheckedAt: 'asc' }], take: limit });

  let live = 0;
  let lost = 0;
  for (const row of rows) {
    let found = false;
    try {
      const page = await safeFetchText(row.sourceUrl);
      const facts = parseHtml(page.body);
      found = facts.links.some((href) => {
        if (!href.includes(host)) return false;
        if (!row.targetPath || row.targetPath === '/') return true;
        return href.includes(row.targetPath);
      });
    } catch {
      found = false;
    }

    await prisma.backlink.update({
      where: { id: row.id },
      data: { status: found ? 'LIVE' : 'LOST', lastCheckedAt: new Date() },
    });
    if (found) live++;
    else lost++;
  }

  return { checked: rows.length, live, lost };
}
