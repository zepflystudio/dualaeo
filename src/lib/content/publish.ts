import { createHmac } from 'node:crypto';
import { prisma } from '@/lib/db';
import { appUrl, requireEnv } from '@/lib/env';
import { queueIndexNow } from '@/lib/seo/indexnow';
import { CONTENT_TAG, normalizePath, pageTag } from './pages';

/**
 * Write side of the CMS: revisions, publishing, scheduled pages, cache
 * revalidation and IndexNow pings. Runs in the web app and in the worker.
 */

export function signRevalidation(body: string): string {
  return createHmac('sha256', requireEnv('AUTH_SECRET')).update(`revalidate:${body}`).digest('hex');
}

/**
 * Drops cached copies of these paths (and every hub/sitemap via the shared
 * tag). Inside Next this is revalidateTag; the worker has no Next cache, so it
 * asks the web app through a signed internal endpoint instead.
 */
export async function revalidateContent(paths: string[]): Promise<void> {
  const tags = [...new Set([CONTENT_TAG, ...paths.map((path) => pageTag(normalizePath(path)))])];
  try {
    const { revalidateTag } = await import('next/cache');
    for (const tag of tags) revalidateTag(tag);
    const { clearRoutingTable } = await import('@/lib/seo/routing');
    clearRoutingTable();
    return;
  } catch {
    // Not inside a Next request: fall through to the HTTP hop.
  }
  const body = JSON.stringify({ tags });
  await fetch(`${appUrl()}/api/internal/revalidate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-signature': signRevalidation(body) },
    body,
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}

/** Keeps every save restorable (spec 11.2). */
export async function recordRevision(pageId: string, editorId: string | null, note = ''): Promise<void> {
  const page = await prisma.contentPage.findUniqueOrThrow({ where: { id: pageId } });
  await prisma.contentRevision.create({
    data: {
      pageId,
      bodyMd: page.bodyMd,
      editorId,
      note,
      fields: {
        title: page.title,
        metaTitle: page.metaTitle,
        metaDescription: page.metaDescription,
        h1: page.h1,
        summary: page.summary,
        faq: page.faq,
        status: page.status,
      } as object,
    },
  });
}

/** Publishes now, honouring the data gate for programmatic city pages. */
export async function publishPage(pageId: string): Promise<{ status: string; path: string }> {
  const page = await prisma.contentPage.findUniqueOrThrow({ where: { id: pageId } });
  let status: 'PUBLISHED' | 'NOINDEX_DATA_PENDING' = 'PUBLISHED';
  if (page.type === 'CITY' || page.type === 'INDUSTRY_CITY') {
    const { gateStatus } = await import('@/lib/seo/data-gate');
    status = (await gateStatus(page)).passes ? 'PUBLISHED' : 'NOINDEX_DATA_PENDING';
  }
  await prisma.contentPage.update({
    where: { id: pageId },
    data: { status, indexable: status === 'PUBLISHED' ? page.indexable : false, publishedAt: page.publishedAt ?? new Date() },
  });
  await revalidateContent([page.path]);
  if (status === 'PUBLISHED' && page.indexable) await queueIndexNow([page.path]);
  return { status, path: page.path };
}

/** When a path changes, the old one redirects (spec 11.6). */
export async function movePage(pageId: string, nextPath: string): Promise<void> {
  const page = await prisma.contentPage.findUniqueOrThrow({ where: { id: pageId } });
  const to = normalizePath(nextPath);
  if (to === page.path) return;
  await prisma.$transaction([
    prisma.contentPage.update({ where: { id: pageId }, data: { path: to } }),
    prisma.redirect.upsert({
      where: { from: page.path },
      create: { from: page.path, to, code: 301 },
      update: { to, code: 301 },
    }),
    // Nothing may redirect to a path that now redirects again.
    prisma.redirect.updateMany({ where: { to: page.path }, data: { to } }),
    prisma.redirect.deleteMany({ where: { from: to } }),
  ]);
  await revalidateContent([page.path, to]);
}

/** Hourly job: SCHEDULED pages whose time has come go live. */
export async function publishScheduledPages(now: Date = new Date()): Promise<{ published: number }> {
  const due = await prisma.contentPage.findMany({
    where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
    select: { id: true },
  });
  for (const page of due) await publishPage(page.id);
  return { published: due.length };
}
