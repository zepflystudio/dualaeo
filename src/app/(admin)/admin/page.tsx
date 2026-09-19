import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AdminHomePage() {
  await requireRole(['SUPER_ADMIN']);

  const [workspaces, users, plans, engines] = await Promise.all([
    prisma.workspace.count(),
    prisma.user.count(),
    prisma.plan.count({ where: { active: true } }),
    prisma.engine.count({ where: { enabled: true } }),
  ]);

  const stats = [
    { label: 'Workspaces', value: workspaces },
    { label: 'Users', value: users },
    { label: 'Active plans', value: plans },
    { label: 'Enabled engines', value: engines },
  ];

  return (
    <>
      <PageHeader title="Super admin" description="Platform health at a glance." />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="pb-2">
              <CardDescription>{stat.label}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tabular-nums">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Next step</CardTitle>
          <CardDescription>
            Connect the providers this platform runs on. Until then everything stays in mock mode.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/admin/integrations" className="text-primary text-sm underline">
            Open integrations →
          </Link>
        </CardContent>
      </Card>
    </>
  );
}
