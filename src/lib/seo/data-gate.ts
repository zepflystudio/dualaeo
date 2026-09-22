import { prisma } from '@/lib/db';
import { queueIndexNow } from './indexnow';
import { locationStats, type LocationStats } from './stats';

/**
 * Doorway-page protection (spec 11.4): a CITY or INDUSTRY_CITY page is only
 * indexable once real scan data exists for it.
 */
export const DATA_GATE = { minResults: 20, days: 60, minBusinesses: 5 } as const;

export function passesDataGate(stats: Pick<LocationStats, 'results' | 'businesses'>): boolean {
  return stats.results >= DATA_GATE.minResults && stats.businesses >= DATA_GATE.minBusinesses;
}

/** Market code for a page: its own, or the country page it hangs under. */
function scopeOf(page: { marketCode: string | null; city: string | null; industryId: string | null; type: string }) {
  return { marketCode: page.marketCode ?? 'US', city: page.city, industryId: page.type === 'INDUSTRY_CITY' ? page.industryId : null };
}

export async function gateStatus(page: { marketCode: string | null; city: string | null; industryId: string | null; type: string }) {
  const stats = await locationStats({ ...scopeOf(page), days: DATA_GATE.days });
  return { stats, passes: passesDataGate(stats) };
}

/** Daily job: pending pages whose data has arrived go live and are pinged to IndexNow. */
export async function runDataGate(now: Date = new Date()): Promise<{ checked: number; published: string[] }> {
  const pending = await prisma.contentPage.findMany({
    where: { type: { in: ['CITY', 'INDUSTRY_CITY'] }, status: 'NOINDEX_DATA_PENDING' },
    select: { id: true, path: true, marketCode: true, city: true, industryId: true, type: true },
  });
  const published: string[] = [];
  for (const page of pending) {
    const { passes } = await gateStatus(page);
    if (!passes) continue;
    await prisma.contentPage.update({
      where: { id: page.id },
      data: { status: 'PUBLISHED', indexable: true, publishedAt: now },
    });
    published.push(page.path);
  }
  if (published.length) {
    const { revalidateContent } = await import('@/lib/content/publish');
    await revalidateContent(published);
    await queueIndexNow(published);
  }
  return { checked: pending.length, published };
}
