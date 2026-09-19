import type { MetadataRoute } from 'next';
import { BLOG_POSTS } from '@/content/blog';
import { ALTERNATIVES, VERTICALS } from '@/content/marketing';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/ai-visibility-checker`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/pricing`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/how-it-works`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/blog`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/about`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${base}/contact`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];

  const verticals: MetadataRoute.Sitemap = VERTICALS.map((vertical) => ({
    url: `${base}/${vertical.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  const alternatives: MetadataRoute.Sitemap = ALTERNATIVES.map((alternative) => ({
    url: `${base}/alternatives/${alternative.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  const posts: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: `${base}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: 'yearly',
    priority: 0.5,
  }));

  // Only profiles whose owner opted in are listed.
  let profiles: MetadataRoute.Sitemap = [];
  try {
    const rows = await prisma.publicProfile.findMany({
      where: { indexable: true },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });
    profiles = rows.map((row) => ({
      url: `${base}/b/${row.slug}`,
      lastModified: row.updatedAt,
      changeFrequency: 'monthly',
      priority: 0.3,
    }));
  } catch {
    // A sitemap must still build if the database is unreachable.
  }

  return [...staticPages, ...verticals, ...alternatives, ...posts, ...profiles];
}
