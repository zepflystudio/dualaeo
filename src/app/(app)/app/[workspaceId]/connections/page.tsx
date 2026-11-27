import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import type { IntegrationKind, IntegrationStatus } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Connections' };

type ConnectionCard = { kind: IntegrationKind; name: string; what: string; platform?: string };

const GROUPS: { title: string; description: string; cards: ConnectionCard[] }[] = [
  {
    title: 'Your website',
    description: 'Connect the one your site runs on. Autopilot publishes articles and fixes to it by itself.',
    cards: [
      { kind: 'WORDPRESS', platform: 'wordpress', name: 'WordPress', what: 'Install one plugin. Posts, FAQs, schema, meta, alt text, links, redirects and robots rules, all automatic.' },
      { kind: 'SHOPIFY', platform: 'shopify', name: 'Shopify', what: 'Install the app. Product and collection SEO, blog articles, FAQ pages, schema, alt text and redirects.' },
      { kind: 'WEBFLOW', platform: 'webflow', name: 'Webflow', what: 'Paste a site token. Blog CMS items, page titles and descriptions, alt text, and schema through the tag.' },
      { kind: 'WIX', platform: 'wix', name: 'Wix', what: 'Paste an API key. Blog posts publish automatically; schema and titles go through the tag.' },
      { kind: 'SNIPPET', platform: 'custom', name: 'Any other site', what: 'One script tag, or a Cloudflare worker. Schema, FAQ markup, titles, descriptions, alt text and redirects.' },
    ],
  },
  {
    title: 'Google',
    description: 'Your listing and your search data.',
    cards: [
      { kind: 'GBP', name: 'Google Business Profile', what: 'Weekly posts and replies to new reviews, published automatically.' },
      { kind: 'GSC', name: 'Google Search Console', what: 'Read-only. Feeds the content plan with the queries you are close to winning.' },
    ],
  },
  {
    title: 'Outreach mailbox',
    description: 'Link outreach goes out from your own address, never ours. Connect one.',
    cards: [
      { kind: 'GMAIL', name: 'Gmail / Google Workspace', what: 'One-to-one emails within a daily limit; a reply stops the sequence.' },
      { kind: 'OUTLOOK', name: 'Outlook / Microsoft 365', what: 'One-to-one emails within a daily limit; a reply stops the sequence.' },
    ],
  },
];

const STATUS_LABEL: Record<IntegrationStatus, string> = {
  CONNECTED: 'Connected',
  NOT_CONNECTED: 'Not connected',
  ERROR: 'Needs attention',
};

export default async function ConnectionsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  const integrations = await prisma.integration.findMany({ where: { workspaceId } });
  const byKind = new Map(integrations.map((integration) => [integration.kind, integration]));

  return (
    <>
      <PageHeader
        title="Connections"
        description="Connect once. Autopilot does the rest: it writes, checks and publishes by itself, and logs every change in the activity feed."
      />

      <div className="space-y-10">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h2 className="text-lg font-semibold">{group.title}</h2>
            <p className="text-muted-foreground mb-4 text-sm">{group.description}</p>
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {group.cards.map((connection) => {
                const integration = byKind.get(connection.kind);
                const status = integration?.status ?? 'NOT_CONNECTED';
                const detected = connection.platform && workspace.platform === connection.platform && status !== 'CONNECTED';
                return (
                  <Card key={connection.kind} className={detected ? 'border-primary ring-primary/20 ring-2' : undefined}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle className="text-base">{connection.name}</CardTitle>
                        <Badge variant={status === 'CONNECTED' ? 'default' : status === 'ERROR' ? 'destructive' : 'secondary'}>
                          {detected ? 'Your site runs on this' : STATUS_LABEL[status]}
                        </Badge>
                      </div>
                      <CardDescription>{connection.what}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {integration?.lastCheckedAt ? (
                        <p className="text-muted-foreground text-xs">
                          Last checked {integration.lastCheckedAt.toISOString().slice(0, 10)}
                          {integration.lastError ? ` · ${integration.lastError}` : ''}
                        </p>
                      ) : null}
                      <Button
                        size="sm"
                        variant={status === 'CONNECTED' ? 'outline' : 'default'}
                        render={<Link href={`/app/${workspaceId}/connections/${connection.kind.toLowerCase()}`} />}
                      >
                        {status === 'CONNECTED' ? 'Manage' : 'Connect'}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
