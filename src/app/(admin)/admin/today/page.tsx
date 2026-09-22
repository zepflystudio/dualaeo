import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buildToday } from '@/lib/growth/today';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Today' };

export default async function TodayPage() {
  await requireRole(['SUPER_ADMIN']);
  const today = await buildToday();

  return (
    <>
      <PageHeader
        title="Today"
        description={`Everything waiting for a decision · ${today.dateKey}`}
        actions={<Badge variant={today.openCount ? 'default' : 'secondary'}>{today.openCount} open</Badge>}
      />
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Work top to bottom. Each row links to the page where the action happens.
      </TabIntro>

      <StatGrid>
        {today.kpis.map((kpi) => (
          <StatCard key={kpi.label} label={kpi.label} value={kpi.value} />
        ))}
      </StatGrid>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {today.sections.map((section) => (
          <Card key={section.key}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {section.title}
                <span className="text-muted-foreground ml-2 text-sm font-normal">{section.rows.length}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {section.rows.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nothing waiting.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {section.rows.map((row, index) => (
                    <li key={`${row.label}-${index}`} className="flex items-start justify-between gap-3">
                      <span>
                        <Link href={row.href} className="font-medium underline-offset-4 hover:underline">
                          {row.label}
                        </Link>
                        {row.detail ? <span className="text-muted-foreground block text-xs">{row.detail}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
