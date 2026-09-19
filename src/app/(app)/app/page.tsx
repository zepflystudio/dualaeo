import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { requireUser } from '@/lib/session';
import { listAccessibleWorkspaces } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export default async function ClientDashboardPage() {
  const user = await requireUser();
  const workspaces = await listAccessibleWorkspaces({ id: user.id, role: user.role });

  return (
    <>
      <PageHeader title="Your workspaces" description="Dashboard detail arrives in phase P6." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workspaces.map((workspace) => (
          <Card key={workspace.id}>
            <CardHeader>
              <CardDescription>
                {workspace.city}, {workspace.state} · {workspace.category}
              </CardDescription>
              <p className="font-medium">{workspace.name}</p>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{workspace.domain}</CardContent>
          </Card>
        ))}
        {workspaces.length === 0 ? (
          <p className="text-muted-foreground text-sm">No workspace is linked to this account yet.</p>
        ) : null}
      </div>
    </>
  );
}
