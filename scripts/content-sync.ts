import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { disconnectPrisma, prisma } from '../src/lib/db';
import { asMaps, asString, asStringArray, parseFrontmatter } from '../src/lib/content/frontmatter';
import { normalizePath } from '../src/lib/content/pages';
import type { ContentStatus, ContentType } from '../src/generated/prisma/enums';

/**
 * `pnpm content:sync [--force]` — upserts content/<type>/<slug>.md into
 * ContentPage (spec 11.2). It creates new pages and updates pages nobody has
 * edited in admin; `--force` overwrites. After launch the DB is the source of
 * truth. Every update keeps a revision; lint results are stored on the page.
 */

// The repo root locally, /app in the image (both run from there).
const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');
const force = process.argv.includes('--force');

const TYPES: ContentType[] = ['HOME', 'CORE', 'SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT', 'HUB', 'LEGAL'];
const STATUSES: ContentStatus[] = ['DRAFT', 'NEEDS_REVIEW', 'SCHEDULED', 'PUBLISHED', 'NOINDEX_DATA_PENDING', 'ARCHIVED'];

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

type LintResult = { file: string; pass: boolean; score: number; errors: unknown[]; warns: unknown[] };

function lintAll(): Map<string, LintResult> {
  let output = '';
  try {
    output = execFileSync(process.execPath, [path.join(ROOT, 'scripts/content-lint.mjs'), CONTENT, '--json'], { encoding: 'utf8' });
  } catch (error) {
    // Exit code 1 means some file failed; the JSON is still on stdout.
    output = (error as { stdout?: string }).stdout ?? '';
  }
  const map = new Map<string, LintResult>();
  try {
    const parsed = JSON.parse(output) as { results: LintResult[] };
    for (const result of parsed.results) map.set(path.resolve(ROOT, result.file), result);
  } catch {
    // No lint data; pages still sync.
  }
  return map;
}

/** First paragraph of the body, trimmed to a one-line summary. */
function summaryOf(body: string): string {
  const first = body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith('#') && !block.startsWith('[[') && !block.startsWith('-'));
  const plain = (first ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ');
  if (plain.length <= 160) return plain;
  return `${plain.slice(0, 157).replace(/\s+\S*$/, '')}…`;
}

async function main() {
  const files = walk(CONTENT);
  if (files.length === 0) {
    console.log('No content files found in content/.');
    return;
  }
  const lint = lintAll();
  const [industries, site] = await Promise.all([
    prisma.industry.findMany({ select: { id: true, slug: true } }),
    prisma.siteSetting.findUnique({ where: { id: 'default' } }),
  ]);
  const industryBySlug = new Map(industries.map((row) => [row.slug, row.id]));
  const counts = { created: 0, updated: 0, skipped: 0, unchanged: 0 };
  const skipped: string[] = [];
  const problems: string[] = [];
  const touched: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const hash = createHash('sha256').update(source).digest('hex');
    const { data, body } = parseFrontmatter(source);
    const type = asString(data.type).toUpperCase() as ContentType;
    const slug = asString(data.slug);
    const pagePath = normalizePath(asString(data.path));
    if (!TYPES.includes(type) || !slug || !asString(data.path)) {
      problems.push(`${path.relative(ROOT, file)}: missing or invalid type/slug/path`);
      continue;
    }

    let status = (asString(data.status).toUpperCase() || 'DRAFT') as ContentStatus;
    if (!STATUSES.includes(status)) status = 'DRAFT';
    const humanReviewed = data.humanReviewed === true;
    // Competitor facts need an admin's confirmation before they go live (spec 11.9).
    if (type === 'ALTERNATIVE' && !humanReviewed && status === 'PUBLISHED') status = 'NEEDS_REVIEW';

    const industrySlug = asString(data.industry);
    const authorSlug = asString(data.author);
    const author = authorSlug ? await prisma.user.findUnique({ where: { authorSlug }, select: { id: true } }) : null;
    const result = lint.get(path.resolve(file));

    const fields = {
      type,
      slug,
      title: asString(data.title) || asString(data.h1) || slug,
      metaTitle: asString(data.metaTitle),
      metaDescription: asString(data.metaDescription),
      h1: asString(data.h1),
      summary: asString(data.summary) || summaryOf(body),
      primaryKeyword: asString(data.primaryKeyword),
      secondaryKeywords: asStringArray(data.secondaryKeywords),
      intent: asString(data.intent),
      bodyMd: body.trim(),
      faq: asMaps(data.faq).map((item) => ({ q: item.q ?? '', a: item.a ?? '' })).filter((item) => item.q && item.a),
      schemaTypes: asStringArray(data.schemaTypes),
      industryId: industrySlug ? (industryBySlug.get(industrySlug) ?? null) : null,
      marketCode: asString(data.market).toUpperCase() || null,
      city: asString(data.city) || null,
      humanReviewed,
      sources: asMaps(data.sources).map((item) => ({ title: item.title ?? '', url: item.url ?? '' })),
      internalLinks: asStringArray(data.related),
      canonical: asString(data.canonical) || null,
      authorId: author?.id ?? (type === 'GUIDE' || type === 'BLOG' ? (site?.defaultAuthorId ?? null) : null),
      lintScore: result?.score ?? null,
      lintReport: result ? ({ pass: result.pass, errors: result.errors, warns: result.warns } as object) : undefined,
      sourceHash: hash,
    };
    if (industrySlug && !fields.industryId) problems.push(`${path.relative(ROOT, file)}: unknown industry "${industrySlug}"`);

    const existing = await prisma.contentPage.findUnique({ where: { path: pagePath } });
    if (existing && existing.sourceHash === hash && !force) {
      counts.unchanged += 1;
      continue;
    }
    if (existing && existing.editedInAdmin && !force) {
      counts.skipped += 1;
      skipped.push(pagePath);
      continue;
    }

    // Programmatic city pages go live only past the data gate (spec 11.4).
    if (status === 'PUBLISHED' && (type === 'CITY' || type === 'INDUSTRY_CITY')) {
      const { gateStatus } = await import('../src/lib/seo/data-gate');
      const { passes } = await gateStatus({ marketCode: fields.marketCode, city: fields.city, industryId: fields.industryId, type });
      if (!passes) status = 'NOINDEX_DATA_PENDING';
    }
    const publishedAt = status === 'PUBLISHED' ? (existing?.publishedAt ?? new Date()) : (existing?.publishedAt ?? null);
    const indexable = status === 'PUBLISHED' && data.indexable !== false;

    if (existing) {
      await prisma.contentRevision.create({
        data: { pageId: existing.id, bodyMd: existing.bodyMd, note: 'Before content:sync', fields: { title: existing.title, status: existing.status } },
      });
      await prisma.contentPage.update({ where: { id: existing.id }, data: { ...fields, status, indexable, publishedAt, editedInAdmin: false } });
      counts.updated += 1;
    } else {
      await prisma.contentPage.create({ data: { ...fields, path: pagePath, status, indexable, publishedAt } });
      counts.created += 1;
    }
    touched.push(pagePath);
  }

  if (touched.length) {
    const { revalidateContent } = await import('../src/lib/content/publish');
    await revalidateContent(touched);
  }
  console.table(counts);
  // A skipped page is one somebody edited in /admin: the file will never win
  // it back without --force, so name it rather than hide it in a count.
  if (skipped.length) console.warn(`! edited in admin, not overwritten: ${skipped.join(', ')} (use --force to replace)`);
  for (const problem of problems) console.warn(`! ${problem}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
