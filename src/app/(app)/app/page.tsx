import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/session';
import { listAccessibleWorkspaces } from '@/lib/workspace';
import { locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';

/** One workspace goes straight in; several show a picker. */
export default async function AppHomePage() {
  const user = await requireUser();
  const workspaces = await listAccessibleWorkspaces({ id: user.id, role: user.role });

  if (workspaces.length === 1) redirect(`/app/${workspaces[0].id}`);

  if (workspaces.length === 0) {
    return (
      <>
        <PageHeader title="Welcome" description="No workspace is linked to this account yet." />
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="text-muted-foreground text-sm">
              If you just paid, give us a minute — the workspace appears as soon as the payment
              settles. Otherwise, start with a free check.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button render={<Link href="/ai-visibility-checker" />}>Run a free check</Button>
              <Button render={<Link href="/pricing" />} variant="outline">
                See plans
              </Button>
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Your workspaces" description="Pick the business you want to look at." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workspaces.map((workspace) => (
          <Card key={workspace.id}>
            <CardHeader>
              <CardDescription>
                {locationLine(workspace)}
                {workspace.industry ? ` · ${workspace.industry.name}` : ''}
              </CardDescription>
              <Link href={`/app/${workspace.id}`} className="font-medium hover:underline">
                {workspace.name}
              </Link>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{workspace.domain}</CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
