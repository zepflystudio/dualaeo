import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { lintMarkdown, toLintDocument } from '@/lib/content/lint';
import { segmentEntries, SEGMENTS, sitemapIndexXml, sitemapFileXml } from '@/lib/seo/sitemap';
import { llmsTxt } from '@/lib/seo/llms';

/**
 * Spec 15.2: the public surface has to stay consistent with the database —
 * every indexable page in the sitemap, no noindex page in it, and the fields
 * each page needs to render a title, description, H1, canonical and JSON-LD.
 */

describe('sitemap surface', () => {
  it('lists every published indexable page and nothing that is noindex', async () => {
    const entries = (await Promise.all(Object.keys(SEGMENTS).map((segment) => segmentEntries(segment)))).flat();
    const paths = new Set(entries.map((entry) => entry.loc.replace(/^https?:\/\/[^/]+/, '') || '/'));

    const [indexable, hidden] = await Promise.all([
      prisma.contentPage.findMany({ where: { status: 'PUBLISHED', indexable: true }, select: { path: true, type: true } }),
      prisma.contentPage.findMany({
        where: { OR: [{ indexable: false }, { status: { in: ['DRAFT', 'NEEDS_REVIEW', 'ARCHIVED', 'NOINDEX_DATA_PENDING'] } }] },
        select: { path: true },
      }),
    ]);

    const covered = indexable.filter((page) => SEGMENTS[segmentFor(page.type)] !== undefined);
    for (const page of covered) {
      expect(paths.has(page.path), `${page.path} missing from the sitemap`).toBe(true);
    }
    for (const page of hidden) {
      expect(paths.has(page.path), `${page.path} must not be in the sitemap`).toBe(false);
    }
  });

  it('builds a valid index and segment files', async () => {
    const index = await sitemapIndexXml();
    expect(index.startsWith('<?xml')).toBe(true);
    expect(index).toContain('<sitemapindex');

    const first = Object.keys(SEGMENTS)[0];
    const file = await sitemapFileXml(`${first}.xml`);
    expect(file === null || file.includes('<urlset')).toBe(true);
    expect(await sitemapFileXml('not-a-segment.xml')).toBeNull();
  });

  it('gives llms.txt the published pages and nothing else', async () => {
    const text = await llmsTxt(false);
    expect(text.startsWith('# ')).toBe(true);
    const hidden = await prisma.contentPage.findFirst({ where: { status: 'NEEDS_REVIEW' }, select: { path: true } });
    if (hidden) expect(text.includes(`${hidden.path})`)).toBe(false);
  });
});

function segmentFor(type: string): string {
  for (const [segment, types] of Object.entries(SEGMENTS)) {
    if ((types as string[]).includes(type)) return segment;
  }
  return 'core';
}

describe('page fields needed to render a complete page', () => {
  it('every published page has a title, description and H1', async () => {
    const pages = await prisma.contentPage.findMany({
      where: { status: 'PUBLISHED' },
      select: { path: true, title: true, metaTitle: true, metaDescription: true, h1: true, type: true },
    });
    expect(pages.length).toBeGreaterThan(0);

    for (const page of pages) {
      expect(page.title.trim(), `${page.path} title`).not.toBe('');
      expect((page.metaTitle || page.title).length, `${page.path} meta title`).toBeLessThanOrEqual(70);
      expect((page.metaDescription || '').length, `${page.path} meta description`).toBeGreaterThan(50);
      expect((page.h1 || page.title).trim(), `${page.path} h1`).not.toBe('');
    }
  });

  it('page bodies never contain a second H1', async () => {
    const pages = await prisma.contentPage.findMany({ where: { status: 'PUBLISHED' }, select: { path: true, bodyMd: true } });
    for (const page of pages) {
      expect(/^#\s/m.test(page.bodyMd), `${page.path} has an H1 in the body`).toBe(false);
    }
  });
});

describe('content lint wrapper', () => {
  it('runs the same script the content gate runs', async () => {
    const good = toLintDocument(
      {
        type: 'HUB',
        slug: 'unit-hub',
        path: '/unit-hub',
        status: 'DRAFT',
        metaTitle: 'A hub page for the unit test suite',
        metaDescription: 'A short hub introduction used by the unit tests to prove that the lint wrapper runs exactly the same script as the content gate does.',
        h1: 'Unit hub',
        primaryKeyword: 'unit hub',
      },
      Array.from({ length: 12 }, (_, index) => `Sentence ${index + 1} about what this hub collects and why a reader would open it.`).join(' '),
    );
    const report = await lintMarkdown(good);
    expect(report.ran).toBe(true);
    expect(report.words).toBeGreaterThan(150);
    expect(report.errors).toEqual([]);
  });

  it('reports the errors the gate would report', async () => {
    const bad = toLintDocument(
      { type: 'GUIDE', slug: 'x', path: '/guides/x', status: 'DRAFT', metaTitle: 'Too short', metaDescription: 'Short.', h1: 'X', primaryKeyword: 'x' },
      'Leverage our cutting-edge platform to unlock the power of AI.',
    );
    const report = await lintMarkdown(bad);
    expect(report.ran).toBe(true);
    expect(report.pass).toBe(false);
    const rules = report.errors.map((error) => error.rule);
    expect(rules).toContain('length');
    expect(rules).toContain('phrase');
  });
});
