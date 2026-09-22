import { prisma } from '@/lib/db';

/**
 * SEO score 0–100 with the weights from spec 14.4, plus the "do this today"
 * list built from the weakest components. Everything comes from our own data,
 * so the score works before GSC is connected (indexation scores as unknown).
 */

export type ScoreComponent = {
  key: string;
  label: string;
  weight: number;
  score: number; // 0–1
  detail: string;
};

export type SeoTodo = { label: string; href: string };

export type SeoScore = {
  total: number;
  components: ScoreComponent[];
  todos: SeoTodo[];
};

const SEVERITY_WEIGHT = { CRITICAL: 8, HIGH: 4, MEDIUM: 2, LOW: 1 } as const;

export async function computeSeoScore(now: Date = new Date()): Promise<SeoScore> {
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);

  const [issues, publishedPages, publishedThisMonth, calendarDue, lintRows, orphanIssues, psi, gscPages, indexablePages] =
    await Promise.all([
      prisma.seoIssue.findMany({ where: { resolvedAt: null }, select: { severity: true, type: true, url: true } }),
      prisma.contentPage.count({ where: { status: 'PUBLISHED' } }),
      prisma.contentPage.count({ where: { status: 'PUBLISHED', publishedAt: { gte: monthAgo } } }),
      prisma.contentCalendarItem.count({ where: { dueDate: { gte: monthAgo, lte: now } } }),
      prisma.contentPage.findMany({
        where: { status: { in: ['PUBLISHED', 'NOINDEX_DATA_PENDING'] } },
        select: { lintScore: true, humanReviewed: true },
      }),
      prisma.seoIssue.count({ where: { resolvedAt: null, type: 'orphan' } }),
      prisma.psiResult.findMany({ where: { createdAt: { gte: monthAgo } }, select: { performance: true, strategy: true } }),
      prisma.gscStat.findMany({ where: { kind: 'page', date: { gte: monthAgo } }, select: { key: true } }),
      prisma.contentPage.count({ where: { status: 'PUBLISHED', indexable: true } }),
    ]);

  const penalty = issues.reduce((sum, issue) => sum + SEVERITY_WEIGHT[issue.severity], 0);
  const technical = Math.max(0, 1 - penalty / Math.max(20, publishedPages));

  const plan = Math.max(1, calendarDue);
  const velocity = Math.min(1, publishedThisMonth / plan);

  const indexedPaths = new Set(gscPages.map((row) => row.key.replace(/^https?:\/\/[^/]+/, '')));
  const indexation = gscPages.length === 0 ? 0.5 : Math.min(1, indexedPaths.size / Math.max(1, indexablePages));

  const mobile = psi.filter((row) => row.strategy === 'mobile');
  const performance = mobile.length === 0 ? 0.5 : Math.min(1, mobile.reduce((sum, row) => sum + row.performance, 0) / mobile.length / 90);

  const scored = lintRows.filter((row) => typeof row.lintScore === 'number');
  const averageLint = scored.length ? scored.reduce((sum, row) => sum + (row.lintScore ?? 0), 0) / scored.length : 0;
  const reviewedShare = lintRows.length ? lintRows.filter((row) => row.humanReviewed).length / lintRows.length : 0;
  const quality = Math.min(1, (averageLint / 100) * 0.7 + reviewedShare * 0.3);

  const linking = publishedPages ? Math.max(0, 1 - orphanIssues / publishedPages) : 0.5;

  const components: ScoreComponent[] = [
    { key: 'technical', label: 'Technical health', weight: 30, score: technical, detail: `${issues.length} open issues` },
    { key: 'velocity', label: 'Content velocity', weight: 20, score: velocity, detail: `${publishedThisMonth} published in 30 days` },
    {
      key: 'indexation',
      label: 'Indexation',
      weight: 15,
      score: indexation,
      detail: gscPages.length === 0 ? 'Search Console not connected' : `${indexedPaths.size}/${indexablePages} pages seen in GSC`,
    },
    {
      key: 'performance',
      label: 'Performance',
      weight: 15,
      score: performance,
      detail: mobile.length === 0 ? 'No PageSpeed runs yet' : `mobile average ${Math.round(mobile.reduce((sum, row) => sum + row.performance, 0) / mobile.length)}`,
    },
    { key: 'quality', label: 'Content quality', weight: 10, score: quality, detail: `lint ${Math.round(averageLint)}, ${Math.round(reviewedShare * 100)}% human reviewed` },
    { key: 'linking', label: 'Internal linking', weight: 10, score: linking, detail: `${orphanIssues} orphan pages` },
  ];

  const total = Math.round(components.reduce((sum, component) => sum + component.weight * component.score, 0));

  const todos: SeoTodo[] = [];
  const critical = issues.filter((issue) => issue.severity === 'CRITICAL' || issue.severity === 'HIGH');
  if (critical.length) todos.push({ label: `Fix ${critical.length} high-severity technical issues`, href: '/admin/seo/audit' });
  if (publishedThisMonth < 2) todos.push({ label: `Publish 2 pages this week (${publishedThisMonth} in 30 days)`, href: '/admin/seo/calendar' });
  if (orphanIssues) todos.push({ label: `Add internal links to ${orphanIssues} orphan pages`, href: '/admin/seo/pages' });
  if (gscPages.length === 0) todos.push({ label: 'Connect Search Console to measure indexation', href: '/admin/integrations' });
  else if (indexation < 0.8) todos.push({ label: 'Request indexing for pages missing from Search Console', href: '/admin/seo/gsc' });
  if (mobile.length === 0) todos.push({ label: 'Run PageSpeed on the key templates', href: '/admin/seo/audit' });
  if (averageLint && averageLint < 90) todos.push({ label: 'Rewrite the lowest-scoring pages', href: '/admin/seo/pages' });
  if (reviewedShare < 1) todos.push({ label: 'Human-review the remaining pages', href: '/admin/content' });

  return { total, components, todos: todos.slice(0, 5) };
}
