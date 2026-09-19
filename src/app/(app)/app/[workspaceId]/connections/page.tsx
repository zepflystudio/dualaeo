import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { getSetting, SETTING_KEYS } from '@/lib/settings';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import type { IntegrationKind, IntegrationStatus } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Connections' };

type ConnectionCard = {
  kind: IntegrationKind;
  name: string;
  what: string;
  why: string;
};

const CONNECTIONS: ConnectionCard[] = [
  {
    kind: 'WORDPRESS',
    name: 'WordPress',
    what: 'Publishes approved schema, FAQ blocks, llms.txt and pages to your site.',
    why: 'A small plugin with a signed key. We never ask for your admin password.',
  },
  {
    kind: 'GBP',
    name: 'Google Business Profile',
    what: 'Publishes the weekly posts we write for your listing.',
    why: 'Sign in with the Google account that manages your listing.',
  },
  {
    kind: 'GSC',
    name: 'Google Search Console',
    what: 'Reads impressions and queries so we can line them up against AI answers.',
    why: 'Read-only. We never change anything in your Search Console.',
  },
  {
    kind: 'SHOPIFY',
    name: 'Shopify',
    what: 'Publishes approved content to a Shopify storefront.',
    why: 'For home-service businesses selling products alongside their services.',
  },
];

const STATUS_LABEL: Record<IntegrationStatus, string> = {
  CONNECTED: 'Connected',
  NOT_CONNECTED: 'Not connected',
  ERROR: 'Needs attention',
};

export default async function ConnectionsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const [integrations, shopifyEnabled] = await Promise.all([
    prisma.integration.findMany({ where: { workspaceId } }),
    getSetting<boolean>(SETTING_KEYS.shopifyEnabled, false),
  ]);

  const byKind = new Map(integrations.map((integration) => [integration.kind, integration]));
  const visible = CONNECTIONS.filter(
    (connection) => connection.kind !== 'SHOPIFY' || shopifyEnabled,
  );

  return (
    <>
      <PageHeader
        title="Connections"
        description="Connect a destination and we can publish approved work for you. Everything still waits for your approval."
      />

      <div className="grid gap-6 md:grid-cols-2">
        {visible.map((connection) => {
          const integration = byKind.get(connection.kind);
          const status = integration?.status ?? 'NOT_CONNECTED';

          return (
            <Card key={connection.kind}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle className="text-lg">{connection.name}</CardTitle>
                  <Badge
                    variant={
                      status === 'CONNECTED'
                        ? 'default'
                        : status === 'ERROR'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {STATUS_LABEL[status]}
                  </Badge>
                </div>
                <CardDescription>{connection.what}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground text-sm">{connection.why}</p>
                {integration?.lastCheckedAt ? (
                  <p className="text-muted-foreground text-xs">
                    Last checked {integration.lastCheckedAt.toISOString().slice(0, 10)}
                    {integration.lastError ? ` · ${integration.lastError}` : ''}
                  </p>
                ) : null}
                <Button
                  size="sm"
                  variant={status === 'CONNECTED' ? 'outline' : 'default'}
                  render={
                    <Link href={`/app/${workspaceId}/connections/${connection.kind.toLowerCase()}`} />
                  }
                >
                  {status === 'CONNECTED' ? 'Manage' : 'Connect'}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-muted-foreground mt-8 text-sm">
        Not on WordPress or Shopify? We hand you ready-to-paste files and instructions instead —
        ask us on your next call.
      </p>
    </>
  );
}
