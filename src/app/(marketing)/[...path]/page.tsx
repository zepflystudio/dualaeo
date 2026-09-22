import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Section } from '@/components/marketing/site-chrome';
import { HUBS, PageView } from '@/components/content/page-view';
import { getPageAnyStatus, getVisiblePage, listPublished, normalizePath, type LoadedPage } from '@/lib/content/pages';
import { buildMetadata } from '@/lib/seo/site';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

/** Staff can open drafts and pages under review (noindex, with a banner). */
async function resolvePage(path: string): Promise<{ page: LoadedPage; preview: boolean } | null> {
  const visible = await getVisiblePage(path);
  if (visible) return { page: visible, preview: false };
  const user = await getSessionUser().catch(() => null);
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'TEAM')) return null;
  const any = await getPageAnyStatus(path);
  return any ? { page: any, preview: true } : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const path = normalizePath((await params).path.join('/'));
  const resolved = await resolvePage(path);
  if (!resolved) {
    const hub = HUBS[path];
    return hub ? buildMetadata({ path, title: hub.name, description: `${hub.name}: every page in this section.` }) : { title: 'Not found', robots: { index: false } };
  }
  const { page, preview } = resolved;
  // Filter and query-string variants never compete with the clean URL (spec 11.6).
  const hasQuery = Object.values(await searchParams).some(Boolean);
  return buildMetadata({
    path: page.path,
    title: page.metaTitle || page.title,
    description: page.metaDescription || page.summary,
    label: page.type === 'GUIDE' ? 'Guide' : undefined,
    indexable: !preview && !hasQuery && page.indexable && page.status === 'PUBLISHED',
    canonical: page.canonical,
    ogImage: page.ogImage,
    type: page.type === 'GUIDE' || page.type === 'BLOG' ? 'article' : 'website',
  });
}

export default async function CmsPage({ params, searchParams }: Props) {
  const path = normalizePath((await params).path.join('/'));
  const resolved = await resolvePage(path);

  if (!resolved) {
    // A section hub works before its intro copy is written.
    const hub = HUBS[path];
    if (!hub) notFound();
    const items = await listPublished(hub.types);
    return (
      <Section>
        <div className="mx-auto max-w-3xl space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{hub.name}</h1>
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.path}>
                <Link href={item.path} className="hover:border-primary block h-full rounded-lg border p-4">
                  <span className="font-medium">{item.title}</span>
                  {item.summary ? <span className="text-muted-foreground mt-1 block text-sm">{item.summary}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    );
  }

  return (
    <>
      {resolved.preview ? (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Preview · status {resolved.page.status.toLowerCase().replace(/_/g, ' ')} · not visible to visitors
        </div>
      ) : null}
      <PageView page={resolved.page} params={await searchParams} />
    </>
  );
}
