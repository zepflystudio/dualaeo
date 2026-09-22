import { TabIntro } from '@/components/layout/admin-nav';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Technical audit' };

const TONE = { CRITICAL: 'destructive', HIGH: 'destructive', MEDIUM: 'secondary', LOW: 'outline' } as const;

export default async function AuditPage() {
  await requireRole(['SUPER_ADMIN']);
  const [issues, resolved, psi] = await Promise.all([
    prisma.seoIssue.findMany({ where: { resolvedAt: null }, orderBy: [{ severity: 'asc' }, { lastSeen: 'desc' }], take: 300 }),
    prisma.seoIssue.count({ where: { resolvedAt: { not: null } } }),
    prisma.psiResult.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);

  const bySeverity = (severity: string) => issues.filter((issue) => issue.severity === severity).length;

  async function runAudit() {
    'use server';
    await runGrowthJobAction({ queue: 'seo-audit' });
  }
  async function runPsi() {
    'use server';
    await runGrowthJobAction({ queue: 'pagespeed' });
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        The nightly crawl of our own sitemap. Fix critical and high issues first; the rest can wait for a batch.
      </TabIntro>

      <StatGrid>
        <StatCard label="Critical" value={String(bySeverity('CRITICAL'))} tone={bySeverity('CRITICAL') ? 'bad' : 'good'} />
        <StatCard label="High" value={String(bySeverity('HIGH'))} />
        <StatCard label="Medium + low" value={String(bySeverity('MEDIUM') + bySeverity('LOW'))} />
        <StatCard label="Resolved" value={String(resolved)} tone="good" />
      </StatGrid>

      <div className="my-6 flex flex-wrap gap-2">
        <form action={runAudit}>
          <Button type="submit" size="sm" variant="outline">
            Run audit now
          </Button>
        </form>
        <form action={runPsi}>
          <Button type="submit" size="sm" variant="outline">
            Run PageSpeed
          </Button>
        </form>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Severity</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>URL</TableHead>
                <TableHead>Hint</TableHead>
                <TableHead>First seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {issues.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground py-6 text-center text-sm">
                    No open issues. Run the audit to refresh.
                  </TableCell>
                </TableRow>
              ) : (
                issues.map((issue) => (
                  <TableRow key={issue.id}>
                    <TableCell>
                      <Badge variant={TONE[issue.severity]}>{issue.severity}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{issue.type}</TableCell>
                    <TableCell className="max-w-[280px] truncate text-xs">{issue.url}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{issue.hint}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{issue.firstSeen.toISOString().slice(0, 10)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {psi.length ? (
        <Card className="mt-6">
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>URL</TableHead>
                  <TableHead>Strategy</TableHead>
                  <TableHead className="text-right">Performance</TableHead>
                  <TableHead className="text-right">LCP</TableHead>
                  <TableHead className="text-right">CLS</TableHead>
                  <TableHead>Run</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {psi.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-[240px] truncate text-xs">{row.url}</TableCell>
                    <TableCell className="text-xs">{row.strategy}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.performance}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.lcpMs ? `${Math.round(row.lcpMs)} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.cls?.toFixed(2) ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{row.createdAt.toISOString().slice(0, 10)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
