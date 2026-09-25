import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EngineBar, ScoreDial } from '@/components/marketing/pieces';
import { ASSET_TYPE_LABEL, getDashboardOverview } from '@/lib/dashboard/queries';
import { prisma } from '@/lib/db';
import { allows, getEntitlements, limitOf, usage } from '@/lib/entitlements';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { requestRescanAction } from './actions';
import { ScoreTrend } from './score-trend';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

export default async function WorkspaceHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { notice } = await searchParams;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  const overview = await getDashboardOverview(workspaceId);
  // Before any scan has finished the cards have nothing to show, so say what is
  // happening instead of rendering empty ones.
  const pendingScan = overview.lastScanAt
    ? null
    : await prisma.scanRun.findFirst({
        where: { workspaceId, status: { in: ['QUEUED', 'RUNNING'] } },
        orderBy: { createdAt: 'desc' },
        select: { status: true },
      });
  const entitlements = await getEntitlements(workspaceId);
  const rescanLimit = limitOf(entitlements, 'on_demand_rescans');
  const rescansLeft = allows(entitlements, 'on_demand_rescans')
    ? rescanLimit === null
      ? null
      : Math.max(0, rescanLimit - (await usage(workspaceId, 'on_demand_rescans')))
    : 0;

  const deltaIcon =
    overview.delta === null || overview.delta === 0 ? (
      <ArrowRight className="size-4" />
    ) : overview.delta > 0 ? (
      <ArrowUpRight className="text-primary size-4" />
    ) : (
      <ArrowDownRight className="text-destructive size-4" />
    );

  return (
    <>
      <PageHeader
        title={workspace.name}
        description={
          overview.lastScanAt
            ? `Last checked ${overview.lastScanAt.toISOString().slice(0, 10)}`
            : 'Your first scan has not finished yet.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {rescansLeft === null || rescansLeft > 0 ? (
              <form action={requestRescanAction}>
                <input type="hidden" name="workspaceId" value={workspaceId} />
                <Button type="submit" size="sm" variant="outline">
                  Rescan now{rescansLeft === null ? '' : ` (${rescansLeft} left)`}
                </Button>
              </form>
            ) : null}
            {overview.awaitingApproval > 0 ? (
              <Button render={<Link href={`/app/${workspaceId}/approvals`} />} size="sm">
                {overview.awaitingApproval} waiting for you
              </Button>
            ) : null}
          </div>
        }
      />
      {notice ? <p className="mb-6 rounded-lg border p-3 text-sm">{notice}</p> : null}

      {pendingScan ? (
        <Card className="mb-6" data-testid="first-scan-progress">
          <CardHeader>
            <CardTitle className="text-lg">
              {pendingScan.status === 'RUNNING' ? 'Your first scan is running' : 'Your first scan is queued'}
            </CardTitle>
            <CardDescription>
              We are putting {overview.promptsTotal > 0 ? `${overview.promptsTotal} ` : ''}real buyer questions to
              each AI assistant and crawling your site. It usually takes a few minutes — this page updates by
              itself, and we email you when the fix plan is ready.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="text-muted-foreground space-y-2 text-sm">
              <li>1. Writing the questions your customers actually ask.</li>
              <li>2. Asking each assistant and recording who gets named.</li>
              <li>3. Checking whether AI crawlers can read your site.</li>
            </ol>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="shadow-sm shadow-black/5">
          <CardHeader className="pb-2">
            <CardDescription>AI visibility score</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            <ScoreDial score={overview.score} label={overview.band.label} size={150} />
            <p className="text-muted-foreground flex items-center gap-1 text-sm">
              {deltaIcon}
              {overview.delta === null
                ? 'First week of tracking'
                : overview.delta === 0
                  ? 'Unchanged from last week'
                  : `${overview.delta > 0 ? '+' : ''}${overview.delta} points from last week`}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 shadow-sm shadow-black/5">
          <CardHeader>
            <CardTitle className="text-lg">By assistant</CardTitle>
            <CardDescription>
              Named in {overview.promptsWon} of {overview.promptsTotal} buyer questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.engines.length === 0 ? (
              <p className="text-muted-foreground text-sm">No results yet.</p>
            ) : (
              overview.engines.map((engine) => (
                <EngineBar key={engine.engineKey} name={engine.displayName} score={engine.score} />
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {overview.trend.length > 1 ? (
        <Card className="mt-6 shadow-sm shadow-black/5">
          <CardHeader>
            <CardTitle className="text-lg">Score over time</CardTitle>
          </CardHeader>
          <CardContent>
            <ScoreTrend points={overview.trend} />
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">What we did this week</CardTitle>
            <CardDescription>Published after your approval.</CardDescription>
          </CardHeader>
          <CardContent>
            {overview.shippedThisWeek.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nothing published in the last seven days.
              </p>
            ) : (
              <ul className="space-y-3 text-sm">
                {overview.shippedThisWeek.map((asset) => (
                  <li key={asset.id} className="flex items-start justify-between gap-3">
                    <span>
                      <span className="font-medium">{asset.title}</span>
                      <span className="text-muted-foreground block text-xs">
                        {ASSET_TYPE_LABEL[asset.type] ?? asset.type}
                      </span>
                    </span>
                    {asset.publishedUrl ? (
                      <a
                        href={asset.publishedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary shrink-0 text-xs underline"
                      >
                        View live
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recommended instead of you</CardTitle>
            <CardDescription>
              <Link href={`/app/${workspaceId}/competitors`} className="underline">
                See why they win
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {overview.competitors.length === 0 ? (
              <p className="text-muted-foreground text-sm">No competitors recorded yet.</p>
            ) : (
              overview.competitors.map((competitor) => (
                <Badge key={competitor.name} variant="outline">
                  {competitor.name} · {competitor.mentions}×
                </Badge>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {overview.auditFindings.length > 0 ? (
        <Card className="mt-6 shadow-sm shadow-black/5">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">AI readiness score</CardTitle>
                <CardDescription>
                  What assistants can read on {workspace.domain}. Separate from your AI visibility
                  score: this one measures your site, not what the assistants answer.
                </CardDescription>
              </div>
              {overview.auditScore !== null ? (
                <Badge variant={overview.auditScore >= 70 ? 'default' : 'secondary'}>
                  {overview.auditScore}/100
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              {overview.auditFindings.slice(0, 5).map((finding) => (
                <li key={finding.title}>
                  <p className="font-medium">{finding.title}</p>
                  <p className="text-muted-foreground mt-0.5">{finding.detail}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
