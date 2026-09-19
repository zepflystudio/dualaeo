import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { listGbpLocations } from '@/lib/integrations/gbp';
import { fetchTopQueries } from '@/lib/integrations/gsc';
import { requireUser } from '@/lib/session';
import { getSetting, SETTING_KEYS } from '@/lib/settings';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { DisconnectButton, GbpLocationPicker, WordPressForm } from '../connection-forms';
import type { IntegrationKind } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

const KINDS = ['wordpress', 'gbp', 'gsc', 'shopify'] as const;
type KindSlug = (typeof KINDS)[number];

const TITLES: Record<KindSlug, string> = {
  wordpress: 'WordPress',
  gbp: 'Google Business Profile',
  gsc: 'Google Search Console',
  shopify: 'Shopify',
};

function toKind(slug: KindSlug): IntegrationKind {
  return slug.toUpperCase() as IntegrationKind;
}

export default async function ConnectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string; kind: string }>;
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const user = await requireUser();
  const { workspaceId, kind: kindParam } = await params;
  const { connected, error } = await searchParams;

  if (!KINDS.includes(kindParam as KindSlug)) notFound();
  const slug = kindParam as KindSlug;
  const kind = toKind(slug);

  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const shopifyEnabled = await getSetting<boolean>(SETTING_KEYS.shopifyEnabled, false);
  if (slug === 'shopify' && !shopifyEnabled) notFound();

  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId, kind } },
  });
  const meta = (integration?.meta ?? {}) as Record<string, unknown>;
  const isConnected = integration?.status === 'CONNECTED';
  const isMock = meta.mock === true || meta.simulated === true;

  const locations = slug === 'gbp' && isConnected ? await listGbpLocations(workspaceId) : [];
  const queries = slug === 'gsc' && isConnected ? await fetchTopQueries({ workspaceId }) : [];

  return (
    <>
      <PageHeader
        title={TITLES[slug]}
        description={workspace.domain}
        actions={
          <>
            <Badge variant={isConnected ? 'default' : 'secondary'}>
              {isConnected ? 'Connected' : 'Not connected'}
            </Badge>
            <Button
              size="sm"
              variant="ghost"
              render={<Link href={`/app/${workspaceId}/connections`} />}
            >
              All connections
            </Button>
          </>
        }
      />

      {connected ? (
        <div className="bg-muted/50 mb-6 rounded-lg border p-4 text-sm">
          {connected === 'mock'
            ? 'Connected a simulated account — everything downstream works, but nothing reaches Google until real OAuth credentials are added in /admin/integrations.'
            : 'Connected.'}
        </div>
      ) : null}
      {error ? (
        <div className="border-destructive/40 bg-destructive/10 mb-6 rounded-lg border p-4 text-sm">
          Google returned an error: {error}
        </div>
      ) : null}

      {slug === 'wordpress' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">1. Install the plugin</CardTitle>
              <CardDescription>Two minutes, and no password changes hands.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <ol className="text-muted-foreground list-decimal space-y-2 pl-5">
                <li>Download the plugin and upload it under Plugins → Add New → Upload.</li>
                <li>Activate it, then open Settings → AEO Platform.</li>
                <li>Copy the Site URL and Connection key shown there.</li>
                <li>Paste both into the form beside this and press Connect.</li>
              </ol>
              <Button size="sm" variant="outline" render={<a href="/api/plugin/download" download />}>
                Download the plugin (.zip)
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">2. Paste the key</CardTitle>
              <CardDescription>
                We test the connection straight away and tell you what we see.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <WordPressForm
                workspaceId={workspaceId}
                siteUrl={typeof meta.siteUrl === 'string' ? meta.siteUrl : `https://${workspace.domain}`}
              />
              {integration?.lastError ? (
                <p className="text-destructive text-sm">{integration.lastError}</p>
              ) : null}
              {isConnected ? (
                <div className="border-t pt-4">
                  <DisconnectButton workspaceId={workspaceId} kind="WORDPRESS" />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {slug === 'gbp' || slug === 'gsc' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {isConnected ? 'Connected' : `Connect ${TITLES[slug]}`}
            </CardTitle>
            <CardDescription>
              {slug === 'gbp'
                ? 'Lets us publish the weekly posts you approve to your listing.'
                : 'Read-only. We compare your search queries against what AI assistants say.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {isMock ? (
              <p className="bg-muted/50 rounded-lg border p-3 text-sm">
                This is a simulated connection{isAiMock() ? ' (AI_MOCK is on)' : ''}. Add real Google
                OAuth credentials in /admin/integrations to connect the live account.
              </p>
            ) : null}

            {!isConnected ? (
              <Button
                render={
                  <a href={`/api/integrations/google/start?workspaceId=${workspaceId}&kind=${kind}`} />
                }
              >
                Connect with Google
              </Button>
            ) : (
              <div className="space-y-6">
                {slug === 'gbp' ? (
                  <GbpLocationPicker
                    workspaceId={workspaceId}
                    locations={locations}
                    current={typeof meta.locationName === 'string' ? meta.locationName : null}
                  />
                ) : null}

                {slug === 'gsc' && queries.length > 0 ? (
                  <div>
                    <p className="mb-2 text-sm font-medium">Your top search queries</p>
                    <ul className="text-muted-foreground space-y-1 text-sm">
                      {queries.map((row) => (
                        <li key={row.query} className="flex justify-between gap-4">
                          <span>{row.query}</span>
                          <span className="tabular-nums">
                            {row.clicks} clicks · pos {row.position}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="border-t pt-4">
                  <DisconnectButton workspaceId={workspaceId} kind={kind as 'GSC' | 'GBP'} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {slug === 'shopify' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Shopify</CardTitle>
            <CardDescription>
              Available to workspaces selling products alongside their services.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              Shopify publishing is behind a feature flag while we finish the app review. Ask us to
              turn it on for your store and we will walk you through it.
            </p>
            <Button size="sm" variant="outline" render={<Link href="/contact" />}>
              Ask about Shopify
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
