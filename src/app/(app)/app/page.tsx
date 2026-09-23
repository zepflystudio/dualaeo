import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { AccountFrame } from '@/components/layout/account-frame';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/session';
import { listAccessibleWorkspaces } from '@/lib/workspace';
import { locationLine } from '@/lib/business';
import { prisma } from '@/lib/db';
import { UrlCheckForm } from '@/components/marketing/url-check-form';

export const dynamic = 'force-dynamic';

/** One workspace goes straight in; several show a picker. */
export default async function AppHomePage() {
  const user = await requireUser();
  const workspaces = await listAccessibleWorkspaces({ id: user.id, role: user.role });

  if (workspaces.length === 1) redirect(`/app/${workspaces[0].id}`);

  if (workspaces.length === 0) {
    // Someone who signed up from a tool or a free check has no workspace yet.
    // Show them the check they already ran, and one box to start a new one.
    const leads = await prisma.lead.findMany({
      where: { email: user.email },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: { id: true, businessName: true, domain: true, createdAt: true },
    });

    return (
      <AccountFrame>
        <PageHeader
          title={`Welcome, ${user.name || user.email.split('@')[0]}`}
          description="Run a check on your site to open your dashboard."
        />

        {leads.length > 0 ? (
          <Card className="mb-6 shadow-sm shadow-black/5">
            <CardHeader>
              <CardTitle className="text-lg">Your reports</CardTitle>
              <CardDescription>The checks you have already run.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {leads.map((lead) => (
                  <li key={lead.id}>
                    <Link
                      href={`/check/${lead.id}`}
                      className="hover:border-primary flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors"
                    >
                      <span>
                        <span className="font-medium">{lead.businessName || lead.domain}</span>
                        <span className="text-muted-foreground block text-xs">
                          {lead.domain} · {lead.createdAt.toISOString().slice(0, 10)}
                        </span>
                      </span>
                      <ArrowRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        <Card className="shadow-sm shadow-black/5">
          <CardHeader>
            <CardTitle className="text-lg">Check a site</CardTitle>
            <CardDescription>
              About a minute. If you just paid, the workspace appears as soon as the payment settles.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <UrlCheckForm returnTo="/ai-visibility-checker" />
            <Button render={<Link href="/pricing" />} variant="ghost" size="sm">
              See the plans
            </Button>
          </CardContent>
        </Card>
      </AccountFrame>
    );
  }

  return (
    <AccountFrame>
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
    </AccountFrame>
  );
}
