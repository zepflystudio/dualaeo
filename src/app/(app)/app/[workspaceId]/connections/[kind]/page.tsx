import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { CopyButton } from '@/components/tools/copy-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { listGbpLocations } from '@/lib/integrations/gbp';
import { fetchTopQueries } from '@/lib/integrations/gsc';
import { snippetTag } from '@/lib/publishers/snippet';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import {
  DisconnectButton,
  GbpLocationPicker,
  VerifySnippetButton,
  WebflowForm,
  WixForm,
  WordPressForm,
} from '../connection-forms';
import type { IntegrationKind } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

const KINDS = ['wordpress', 'shopify', 'webflow', 'wix', 'snippet', 'gbp', 'gsc', 'gmail', 'outlook'] as const;
type KindSlug = (typeof KINDS)[number];

const TITLES: Record<KindSlug, string> = {
  wordpress: 'WordPress',
  shopify: 'Shopify',
  webflow: 'Webflow',
  wix: 'Wix',
  snippet: 'Any website (script tag)',
  gbp: 'Google Business Profile',
  gsc: 'Google Search Console',
  gmail: 'Gmail',
  outlook: 'Outlook',
};

function toKind(slug: KindSlug): IntegrationKind {
  return slug.toUpperCase() as IntegrationKind;
}

function Notice({ tone, children }: { tone: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div
      className={`mb-6 rounded-lg border p-4 text-sm ${tone === 'ok' ? 'bg-muted/50' : 'border-destructive/40 bg-destructive/10'}`}
    >
      {children}
    </div>
  );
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

  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId, kind } },
  });
  const meta = (integration?.meta ?? {}) as Record<string, unknown>;
  const isConnected = integration?.status === 'CONNECTED';
  const isMock = meta.mock === true || meta.simulated === true;

  const locations = slug === 'gbp' && isConnected ? await listGbpLocations(workspaceId) : [];
  const queries = slug === 'gsc' && isConnected ? await fetchTopQueries({ workspaceId }) : [];
  const tag = slug === 'snippet' || slug === 'wix' ? await snippetTag(workspaceId) : '';
  const google = slug === 'gbp' || slug === 'gsc' || slug === 'gmail';

  return (
    <>
      <PageHeader
        title={TITLES[slug]}
        description={workspace.domain}
        actions={
          <>
            <Badge variant={isConnected ? 'default' : 'secondary'}>{isConnected ? 'Connected' : 'Not connected'}</Badge>
            <Button size="sm" variant="ghost" render={<Link href={`/app/${workspaceId}/connections`} />}>
              All connections
            </Button>
          </>
        }
      />

      {connected ? (
        <Notice tone="ok">
          {connected === 'mock'
            ? 'Connected a simulated account. Everything downstream works, but nothing reaches the real service until its credentials are added in /admin/integrations.'
            : 'Connected. Autopilot has started on this site; the first results appear in the activity feed.'}
        </Notice>
      ) : null}
      {error ? <Notice tone="error">The connection did not complete: {error}</Notice> : null}
      {integration?.lastError && !isConnected ? <Notice tone="error">{integration.lastError}</Notice> : null}

      {slug === 'wordpress' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Install once, then it runs itself</CardTitle>
              <CardDescription>This download is made for {workspace.domain} and connects on activation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <ol className="text-muted-foreground list-decimal space-y-2 pl-5">
                <li>Download the plugin below.</li>
                <li>In WordPress: Plugins → Add New → Upload Plugin, choose the file, Install, Activate.</li>
                <li>That is all. The plugin connects itself and this page turns green.</li>
              </ol>
              <Button size="sm" render={<a href={`/api/plugin/download?workspace=${workspaceId}`} download />}>
                Download your plugin (.zip)
              </Button>
              <p className="text-muted-foreground text-xs">
                After that, blog posts, FAQ blocks, schema, titles and descriptions, image alt text, internal links,
                redirects and AI-crawler rules publish automatically. It never receives your WordPress password.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Or connect by hand</CardTitle>
              <CardDescription>For a plugin installed from a generic download: paste its key from Settings → BrandStudio360.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <WordPressForm workspaceId={workspaceId} siteUrl={typeof meta.siteUrl === 'string' ? meta.siteUrl : `https://${workspace.domain}`} />
              {isConnected ? (
                <div className="border-t pt-4">
                  <DisconnectButton workspaceId={workspaceId} kind="WORDPRESS" />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {slug === 'shopify' ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">{isConnected ? `Connected to ${String(meta.shop ?? 'your store')}` : 'Install the BrandStudio360 app'}</CardTitle>
            <CardDescription>
              Product and collection titles and descriptions, blog articles, FAQ pages, schema, image alt text, redirects
              and llms.txt, all automatic.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!isConnected ? (
              <form action="/api/integrations/shopify/start" method="get" className="flex flex-col gap-2 sm:flex-row">
                <input type="hidden" name="workspace" value={workspaceId} />
                <label htmlFor="shop" className="sr-only">
                  Store address
                </label>
                <input
                  id="shop"
                  name="shop"
                  required
                  placeholder="yourstore.myshopify.com"
                  className="border-input bg-background h-11 flex-1 rounded-lg border px-3"
                />
                <Button type="submit">Install on Shopify</Button>
              </form>
            ) : (
              <>
                <p className="text-muted-foreground">
                  One click left: switch on the <strong>BrandStudio360 SEO</strong> app embed in your theme editor (Online
                  Store → Themes → Customize → App embeds), so schema prints on every page.
                </p>
                <Button size="sm" variant="outline" render={<a href={`https://${String(meta.shop)}/admin/themes/current/editor?context=apps`} target="_blank" rel="noreferrer" />}>
                  Open the theme editor
                </Button>
                <div className="border-t pt-4">
                  <DisconnectButton workspaceId={workspaceId} kind="SHOPIFY" />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      {slug === 'webflow' ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">{isConnected ? `Connected to ${String(meta.siteName ?? 'your site')}` : 'Connect your Webflow site'}</CardTitle>
            <CardDescription>
              Blog posts go live as CMS items, page titles and descriptions are kept up to date, and our tag is added as
              site custom code for schema, FAQ markup and redirects.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isConnected ? (
              <>
                <p className="text-muted-foreground text-sm">
                  {meta.collectionSlug ? `Articles publish to the "${String(meta.collectionSlug)}" collection.` : 'No blog collection was found; add one and reconnect to enable articles.'}
                </p>
                <DisconnectButton workspaceId={workspaceId} kind="WEBFLOW" />
              </>
            ) : (
              <WebflowForm workspaceId={workspaceId} />
            )}
          </CardContent>
        </Card>
      ) : null}

      {slug === 'wix' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{isConnected ? 'Wix connected' : '1. Connect Wix'}</CardTitle>
              <CardDescription>Blog posts are written and published to your Wix blog automatically.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isConnected ? <DisconnectButton workspaceId={workspaceId} kind="WIX" /> : <WixForm workspaceId={workspaceId} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">2. Paste the tag once</CardTitle>
              <CardDescription>Wix keeps schema and page titles out of its API, so the tag carries them.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">Wix → Settings → Custom code → Add custom code, paste this, apply to all pages, load in the head.</p>
              <pre className="bg-muted overflow-x-auto rounded-lg border p-3 text-xs">{tag}</pre>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={tag} label="Copy the tag" />
                <VerifySnippetButton workspaceId={workspaceId} />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {slug === 'snippet' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add one line to your site</CardTitle>
              <CardDescription>
                For any site: hand-coded, Squarespace, Framer, a site builder, or a framework app. Paste it before the closing
                &lt;/head&gt; tag.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <pre className="bg-muted overflow-x-auto rounded-lg border p-3 text-xs">{tag}</pre>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={tag} label="Copy the tag" />
                <VerifySnippetButton workspaceId={workspaceId} />
              </div>
              <p className="text-muted-foreground text-xs">
                It adds schema, FAQ markup, titles, descriptions, alt text and redirects that autopilot publishes. To show an
                FAQ block on a page, add an empty element with <code>data-brandstudio-faq</code> where it should appear.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Behind Cloudflare? Use the edge worker</CardTitle>
              <CardDescription>The same changes, applied on the server, so every crawler sees them, plus a real /llms.txt.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <ol className="text-muted-foreground list-decimal space-y-2 pl-5">
                <li>Cloudflare → Workers &amp; Pages → Create → Worker, paste the downloaded file, Deploy.</li>
                <li>Add a route for your domain (yourdomain.com/*) pointing at the worker.</li>
              </ol>
              <Button size="sm" variant="outline" render={<a href={`/api/snippet/worker?workspace=${workspaceId}`} download />}>
                Download the worker
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {google ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">{isConnected ? 'Connected' : `Connect ${TITLES[slug]}`}</CardTitle>
            <CardDescription>
              {slug === 'gbp'
                ? 'Weekly posts and replies to new reviews are published to your listing automatically.'
                : slug === 'gmail'
                  ? 'Link outreach is sent from this mailbox, one email at a time, within a daily limit. Replies stop the sequence.'
                  : 'Read-only. We use your search queries to plan content and to find pages close to the top.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {isMock ? (
              <p className="bg-muted/50 rounded-lg border p-3 text-sm">
                This is a simulated connection{isAiMock() ? ' (AI_MOCK is on)' : ''}. Add real Google OAuth credentials in
                /admin/integrations to connect the live account.
              </p>
            ) : null}
            {!isConnected ? (
              <Button render={<a href={`/api/integrations/google/start?workspaceId=${workspaceId}&kind=${kind}`} />}>Connect with Google</Button>
            ) : (
              <div className="space-y-6">
                {slug === 'gbp' ? (
                  <GbpLocationPicker workspaceId={workspaceId} locations={locations} current={typeof meta.locationName === 'string' ? meta.locationName : null} />
                ) : null}
                {slug === 'gmail' && typeof meta.email === 'string' ? <p className="text-sm">Sending as {meta.email}</p> : null}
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
                  <DisconnectButton workspaceId={workspaceId} kind={kind as 'GSC' | 'GBP' | 'GMAIL'} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {slug === 'outlook' ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">{isConnected ? `Sending as ${String(meta.email ?? 'your mailbox')}` : 'Connect Outlook'}</CardTitle>
            <CardDescription>
              Link outreach is sent from this Microsoft 365 or Outlook.com mailbox, one email at a time, within a daily
              limit. Replies stop the sequence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isConnected ? (
              <DisconnectButton workspaceId={workspaceId} kind="OUTLOOK" />
            ) : (
              <Button render={<a href={`/api/integrations/microsoft/start?workspace=${workspaceId}`} />}>Connect with Microsoft</Button>
            )}
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
