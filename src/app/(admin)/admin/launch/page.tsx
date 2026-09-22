import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { prisma } from '@/lib/db';
import { ensureManualLaunchItems, launchReport } from '@/lib/growth/launch';
import { currentPeriods } from '@/lib/growth/period';
import { requireRole } from '@/lib/session';
import { seedGrowthAction, toggleChecklistAction } from '../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Launch' };

const TONE: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  ok: { label: 'Ready', variant: 'default' },
  warn: { label: 'Check', variant: 'secondary' },
  fail: { label: 'Blocked', variant: 'destructive' },
  manual: { label: 'Manual', variant: 'outline' },
};

export default async function LaunchPage() {
  await requireRole(['SUPER_ADMIN']);
  await ensureManualLaunchItems();

  const [report, launchTemplates, { keys }] = await Promise.all([
    launchReport(),
    prisma.checklistTemplate.findMany({ where: { frequency: 'LAUNCH', active: true }, orderBy: { order: 'asc' } }),
    currentPeriods(),
  ]);
  const runs = await prisma.checklistRun.findMany({
    where: { templateId: { in: launchTemplates.map((template) => template.id) }, periodKey: keys.LAUNCH },
  });

  const groups = [...new Set(report.items.map((item) => item.group))];

  async function tick(formData: FormData) {
    'use server';
    await toggleChecklistAction({ templateId: String(formData.get('templateId')), done: formData.get('done') === '1' });
  }

  async function seed() {
    'use server';
    await seedGrowthAction();
  }

  return (
    <>
      <PageHeader
        title="Launch"
        description="Go-live readiness. Automatic where we can check it, manual where only you can."
        actions={
          <form action={seed}>
            <Button type="submit" variant="outline" size="sm">
              Re-seed playbooks
            </Button>
          </form>
        }
      />
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Work through the blocked items first; a blocked item usually means the product cannot take money or be found.
      </TabIntro>

      <Card className="mb-8">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Readiness</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <Progress value={report.readiness} className="h-2 flex-1" />
            <span className="text-2xl font-semibold tabular-nums">{report.readiness}%</span>
          </div>
          <p className="text-muted-foreground mt-2 text-xs">
            Automatic checks only. Manual ticks below are tracked separately so nothing is assumed.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-6">
        {groups.map((group) => (
          <Card key={group}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{group}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {report.items
                .filter((item) => item.group === group)
                .map((item) => (
                  <div key={item.key} className="flex flex-wrap items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                    <div>
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-muted-foreground text-xs">{item.detail}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={TONE[item.status].variant}>{TONE[item.status].label}</Badge>
                      {item.href ? (
                        <Button size="sm" variant="ghost" render={<Link href={item.href} />}>Open</Button>
                      ) : null}
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>
        ))}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">One-time launch checklist</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {launchTemplates.length === 0 ? (
              <p className="text-muted-foreground text-sm">Seed the playbooks to load the launch checklist.</p>
            ) : (
              launchTemplates.map((template) => {
                const done = runs.find((run) => run.templateId === template.id)?.done ?? false;
                return (
                  <form key={template.id} action={tick} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                    <div>
                      <p className="text-sm font-medium">{template.title}</p>
                      <p className="text-muted-foreground text-xs">{template.detail}</p>
                    </div>
                    <input type="hidden" name="templateId" value={template.id} />
                    <input type="hidden" name="done" value={done ? '0' : '1'} />
                    <Button type="submit" size="sm" variant={done ? 'default' : 'outline'}>
                      {done ? 'Done' : 'Mark done'}
                    </Button>
                  </form>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
