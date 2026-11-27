import Link from 'next/link';
import { CheckCircle2, Circle } from 'lucide-react';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { CONNECT_PATH, detectPlatform, type DetectedPlatform } from '@/lib/autopilot/detect';
import { readAutopilotSettings } from '@/lib/autopilot/settings';
import { SITE_PLATFORMS } from '@/lib/publishers';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { AutopilotSettingsForm, RunAutopilotButton } from '../connections/connection-forms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Autopilot' };

const PLATFORM_LABEL: Record<DetectedPlatform, string> = {
  wordpress: 'WordPress',
  shopify: 'Shopify',
  webflow: 'Webflow',
  wix: 'Wix',
  squarespace: 'Squarespace',
  custom: 'a custom site',
};

function dateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default async function AutopilotPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  // The first visit works out what the site runs on, so setup can point at the right connection.
  let platform = (workspace.platform as DetectedPlatform | null) ?? null;
  if (!platform) {
    platform = await detectPlatform(workspace.domain).catch(() => 'custom' as const);
    await prisma.workspace.update({ where: { id: workspaceId }, data: { platform } });
  }

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [integrations, events, upcoming, published, held, pagesWithIssues, pagesChecked, linksWon, contacted] = await Promise.all([
    prisma.integration.findMany({ where: { workspaceId, status: 'CONNECTED' }, select: { kind: true } }),
    prisma.autopilotEvent.findMany({ where: { workspaceId }, orderBy: { createdAt: 'desc' }, take: 40 }),
    prisma.contentPlanItem.findMany({
      where: { workspaceId, status: { in: ['PLANNED', 'WRITING'] }, scheduledFor: { not: null } },
      orderBy: { scheduledFor: 'asc' },
      take: 8,
    }),
    prisma.asset.count({ where: { workspaceId, status: 'PUBLISHED', publishedAt: { gte: since } } }),
    prisma.asset.count({ where: { workspaceId, status: 'CHANGES_REQUESTED', createdBy: 'autopilot', updatedAt: { gte: since } } }),
    prisma.sitePage.count({ where: { workspaceId, NOT: { issues: { equals: [] } } } }),
    prisma.sitePage.count({ where: { workspaceId } }),
    prisma.linkProspect.count({ where: { workspaceId, status: 'WON' } }),
    prisma.linkProspect.count({ where: { workspaceId, status: { in: ['CONTACTED', 'REPLIED', 'WON', 'LOST'] } } }),
  ]);

  const kinds = new Set(integrations.map((row) => row.kind));
  const siteConnected = SITE_PLATFORMS.some((kind) => kinds.has(kind));
  const settings = readAutopilotSettings(workspace.autopilotSettings);
  const on = workspace.autopilotMode === 'AUTOPILOT';

  const steps = [
    { done: siteConnected, label: `Connect your website (${PLATFORM_LABEL[platform]})`, href: `/app/${workspaceId}/connections/${CONNECT_PATH[platform]}`, why: 'Lets autopilot publish articles and fixes.' },
    { done: kinds.has('GSC'), label: 'Connect Google Search Console', href: `/app/${workspaceId}/connections/gsc`, why: 'Finds the searches you are close to winning.' },
    ...(workspace.isLocalBusiness
      ? [{ done: kinds.has('GBP'), label: 'Connect Google Business Profile', href: `/app/${workspaceId}/connections/gbp`, why: 'Weekly posts and review replies.' }]
      : []),
    { done: kinds.has('GMAIL') || kinds.has('OUTLOOK'), label: 'Connect your mailbox for outreach', href: `/app/${workspaceId}/connections/gmail`, why: 'Link requests go out from your own address.' },
  ];

  const tiles = [
    { value: published, label: 'changes published, last 30 days' },
    { value: upcoming.length, label: 'articles on the calendar' },
    { value: pagesChecked ? `${pagesWithIssues}/${pagesChecked}` : '—', label: 'pages with something to fix' },
    { value: contacted ? `${linksWon}/${contacted}` : '—', label: 'links won from outreach' },
  ];

  return (
    <>
      <PageHeader
        title="Autopilot"
        description={`AEO, GEO and SEO for ${workspace.domain}, running by itself. Every change passes an automated quality check first.`}
        actions={
          <>
            <Badge variant={on ? 'default' : 'secondary'}>{on ? 'Autopilot on' : 'Review first'}</Badge>
            <RunAutopilotButton workspaceId={workspaceId} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Setup</CardTitle>
            <CardDescription>Your site runs on {PLATFORM_LABEL[platform]}. Each connection switches on more of the work.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {steps.map((step) => (
                <li key={step.label} className="flex items-start gap-3">
                  {step.done ? <CheckCircle2 className="text-primary mt-0.5 size-5 shrink-0" aria-hidden /> : <Circle className="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    {step.done ? (
                      <span className="text-sm font-medium">{step.label}</span>
                    ) : (
                      <Link href={step.href} className="text-primary text-sm font-medium underline-offset-4 hover:underline">
                        {step.label}
                      </Link>
                    )}
                    <p className="text-muted-foreground text-xs">{step.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-4">
          {tiles.map((tile) => (
            <Card key={tile.label}>
              <CardContent className="pt-6">
                <p className="font-heading text-3xl font-bold tracking-tight">{tile.value}</p>
                <p className="text-muted-foreground mt-1 text-sm">{tile.label}</p>
              </CardContent>
            </Card>
          ))}
          {held > 0 ? (
            <p className="text-muted-foreground col-span-2 text-sm">
              {held} draft{held === 1 ? ' was' : 's were'} held back by the quality check this month.{' '}
              <Link href={`/app/${workspaceId}/approvals`} className="text-primary underline-offset-4 hover:underline">
                See why
              </Link>
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Activity</CardTitle>
            <CardDescription>Everything autopilot did, newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing yet. Connect your website and autopilot starts within minutes.</p>
            ) : (
              <ol className="space-y-3">
                {events.map((event) => (
                  <li key={event.id} className="flex gap-3 text-sm">
                    <time className="text-muted-foreground w-16 shrink-0 tabular-nums" dateTime={event.createdAt.toISOString()}>
                      {dateLabel(event.createdAt)}
                    </time>
                    <span>{event.title}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Content calendar</CardTitle>
            <CardDescription>Articles written and published on these dates, {settings.blogPostsPerMonth} a month.</CardDescription>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="text-muted-foreground text-sm">The calendar fills after the first plan runs.</p>
            ) : (
              <ul className="space-y-3">
                {upcoming.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.question ?? item.keyword}</span>
                      <span className="text-muted-foreground text-xs">{item.source.replace('_', ' ')}</span>
                    </span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">{item.scheduledFor ? dateLabel(item.scheduledFor) : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Settings</CardTitle>
          <CardDescription>How much autopilot does, and how fast.</CardDescription>
        </CardHeader>
        <CardContent>
          <AutopilotSettingsForm
            workspaceId={workspaceId}
            values={{
              mode: workspace.autopilotMode,
              blogPostsPerMonth: settings.blogPostsPerMonth,
              outreachPerDay: settings.outreachPerDay,
              refreshAfterDays: settings.refreshAfterDays,
              reviewReplies: settings.reviewReplies,
              technicalFixes: settings.technicalFixes,
              outreach: settings.outreach,
              senderName: settings.senderName,
            }}
          />
          <div className="mt-6 border-t pt-4">
            <Button size="sm" variant="ghost" render={<Link href={`/app/${workspaceId}/connections`} />}>
              Manage connections
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
