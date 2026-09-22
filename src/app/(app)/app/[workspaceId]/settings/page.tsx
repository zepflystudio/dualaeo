import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { BrandNamesForm, InviteMemberForm, RemoveMemberButton } from './settings-forms';
import { locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const ctx = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const memberships = await prisma.membership.findMany({
    where: { workspaceId },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    include: { user: { select: { email: true, name: true, lastLoginAt: true } } },
  });

  const canManage = ctx.isStaff || ctx.access === 'OWNER';

  return (
    <>
      <PageHeader title="Settings" description={`${ctx.workspace.name} · ${ctx.workspace.domain}`} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">People</CardTitle>
            <CardDescription>Everyone who can sign in to this workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ul className="space-y-3">
              {memberships.map((membership) => (
                <li key={membership.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <span className="font-medium">
                      {membership.user.name || membership.user.email}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {membership.user.email}
                      {membership.user.lastLoginAt
                        ? ` · last seen ${membership.user.lastLoginAt.toISOString().slice(0, 10)}`
                        : ' · never signed in'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge variant={membership.role === 'OWNER' ? 'default' : 'secondary'}>
                      {membership.role.toLowerCase()}
                    </Badge>
                    {canManage ? <RemoveMemberButton membershipId={membership.id} /> : null}
                  </span>
                </li>
              ))}
            </ul>

            {canManage ? <InviteMemberForm workspaceId={workspaceId} /> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Business names</CardTitle>
            <CardDescription>What counts as a mention of you.</CardDescription>
          </CardHeader>
          <CardContent>
            <BrandNamesForm workspaceId={workspaceId} brandNames={ctx.workspace.brandNames} />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Business details</CardTitle>
          <CardDescription>
            These drive the questions we ask. Email us to change them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Website</dt>
              <dd className="font-medium">{ctx.workspace.domain}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Location</dt>
              <dd className="font-medium">
                {locationLine(ctx.workspace)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Industry</dt>
              <dd className="font-medium">{ctx.workspace.industry?.name ?? 'Not set'}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
