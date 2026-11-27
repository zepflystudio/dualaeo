import Link from 'next/link';
import { getPost } from '@/content/blog';
import { article, serializeJsonLd } from '@/lib/seo/jsonld';
import { siteInfo } from '@/lib/seo/site';

/** Nothing publishes anonymously; a post with no named writer is the desk's. */
export const EDITORIAL_TEAM = 'BrandStudio360 Editorial Team';

function isoDay(value: Date | string): string {
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function longDay(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : value;
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Which dates the byline shows. A second date is worth the space only when the
 * piece actually moved on, so an article published and last touched on the same
 * day shows one.
 */
export function bylineDates(
  publishedAt?: Date | string | null,
  updatedAt?: Date | string | null,
): { published: Date | string | null; updated: Date | string | null } {
  const published = publishedAt ?? null;
  const updated = updatedAt && (!published || isoDay(updatedAt) !== isoDay(published)) ? updatedAt : null;
  return { published, updated };
}

/**
 * The line under an article's H1: who wrote it and when. Readers and
 * assistants both use it to judge whether the page is still current.
 */
export function Byline({
  author,
  authorPath,
  publishedAt,
  updatedAt,
}: {
  author?: string | null;
  authorPath?: string | null;
  publishedAt?: Date | string | null;
  updatedAt?: Date | string | null;
}) {
  const name = author?.trim() || EDITORIAL_TEAM;
  const { published, updated } = bylineDates(publishedAt, updatedAt);

  return (
    <p className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span>
        {/* A hard space: "By" and the name must never end up glued together. */}
        By&nbsp;
        {authorPath ? (
          <Link href={authorPath} className="underline">
            {name}
          </Link>
        ) : (
          <span className="text-foreground font-medium">{name}</span>
        )}
      </span>
      {published ? (
        <>
          <span aria-hidden>·</span>
          <span>
            Published <time dateTime={isoDay(published)}>{longDay(published)}</time>
          </span>
        </>
      ) : null}
      {updated ? (
        <>
          <span aria-hidden>·</span>
          <span>
            Updated <time dateTime={isoDay(updated)}>{longDay(updated)}</time>
          </span>
        </>
      ) : null}
    </p>
  );
}

/**
 * The same line for an MDX post, filled from the blog index — and the Article
 * schema for it, which these hand-written posts have no CMS row to supply.
 */
export async function PostByline({ slug }: { slug: string }) {
  const post = getPost(slug);
  if (!post) return null;
  const site = await siteInfo();
  const schema = article(site, {
    headline: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
    datePublished: new Date(`${post.date}T00:00:00Z`),
    dateModified: new Date(`${post.updated ?? post.date}T00:00:00Z`),
    author: post.author ? { name: post.author, path: null } : null,
  });

  return (
    <>
      <Byline author={post.author} publishedAt={post.date} updatedAt={post.updated} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([schema]) }} />
    </>
  );
}
