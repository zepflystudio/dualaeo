import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { computeSeoScore } from '@/lib/seo/score';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction } from '../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SEO score' };

export default async function SeoScorePage() {
  await requireRole(['SUPER_ADMIN']);
  const [score, counts] = await Promise.all([
    computeSeoScore(),
    Promise.all([
      prisma.contentPage.count({ where: { status: 'PUBLISHED' } }),
      prisma.seoIssue.count({ where: { resolvedAt: null } }),
      prisma.keyword.count(),
      prisma.contentCalendarItem.count({ where: { status: { not: 'PUBLISHED' } } }),
    ]),
  ]);

  async function runJob(formData: FormData) {
    'use server';
    await runGrowthJobAction({ queue: String(formData.get('queue')) });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        The score is built from our own data. Do the first to-do, then move on.
      </TabIntro>

      <StatGrid>
        <StatCard label="SEO score" value={`${score.total}/100`} tone={score.total >= 80 ? 'good' : score.total >= 50 ? 'default' : 'bad'} />
        <StatCard label="Published pages" value={String(counts[0])} />
        <StatCard label="Open issues" value={String(counts[1])} tone={counts[1] ? 'bad' : 'good'} />
        <StatCard label="Calendar items open" value={String(counts[3])} hint={`${counts[2]} keywords tracked`} />
      </StatGrid>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {score.components.map((component) => (
              <div key={component.key}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span>
                    {component.label} <span className="text-muted-foreground">({component.weight})</span>
                  </span>
                  <span className="tabular-nums">{Math.round(component.score * component.weight)}</span>
                </div>
                <Progress value={component.score * 100} className="h-1.5" />
                <p className="text-muted-foreground mt-1 text-xs">{component.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Do this today</CardTitle>
          </CardHeader>
          <CardContent>
            {score.todos.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing urgent. Keep publishing.</p>
            ) : (
              <ol className="space-y-2 text-sm">
                {score.todos.map((todo, index) => (
                  <li key={todo.label} className="flex items-start gap-2">
                    <span className="text-muted-foreground tabular-nums">{index + 1}.</span>
                    <Link href={todo.href} className="underline-offset-4 hover:underline">
                      {todo.label}
                    </Link>
                  </li>
                ))}
              </ol>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              {[
                ['seo-audit', 'Run technical audit'],
                ['gsc-sync', 'Sync Search Console'],
                ['seo-opportunities', 'Find opportunities'],
                ['pagespeed', 'Run PageSpeed'],
              ].map(([queue, label]) => (
                <form key={queue} action={runJob}>
                  <input type="hidden" name="queue" value={queue} />
                  <Button type="submit" size="sm" variant="outline">
                    {label}
                  </Button>
                </form>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
