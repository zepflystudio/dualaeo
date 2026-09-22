import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { faqOf } from '@/lib/content/pages';
import { renderMarkdown } from '@/lib/content/markdown';
import { serializeJsonLd } from '@/lib/seo/jsonld';
import { canPublish } from '@/lib/seo/brief';
import { requireRole } from '@/lib/session';
import { publishPageAction, restoreRevisionAction, savePageAction } from '../content-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit page' };

const SHORTCODES = ['[[checker]]', '[[pricing-table]]', '[[faq]]', '[[related]]', '[[industry-stats]]', '[[city-stats]]', '[[cta:audit]]', '[[cta:starter]]'];

export default async function EditContentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { id } = await params;

  const [page, authors] = await Promise.all([
    prisma.contentPage.findUnique({
      where: { id },
      include: {
        revisions: { orderBy: { createdAt: 'desc' }, take: 10, include: { editor: { select: { name: true, email: true } } } },
        author: { select: { id: true, name: true } },
      },
    }),
    prisma.user.findMany({ where: { role: { in: ['SUPER_ADMIN', 'TEAM'] } }, select: { id: true, name: true, email: true } }),
  ]);
  if (!page) notFound();

  const faq = faqOf(page.faq);
  const lint = (page.lintReport ?? {}) as { errors?: { rule: string; msg: string }[]; warns?: { rule: string; msg: string }[] };
  const gate = canPublish(page);

  async function save(formData: FormData) {
    'use server';
    const raw = Object.fromEntries(formData);
    await savePageAction({
      ...raw,
      id,
      humanReviewed: formData.get('humanReviewed') === 'on',
      indexable: formData.get('indexable') === 'on',
    });
  }
  async function publish() {
    'use server';
    await publishPageAction({ id });
  }
  async function restore(formData: FormData) {
    'use server';
    await restoreRevisionAction({ revisionId: String(formData.get('revisionId')) });
  }

  return (
    <>
      <PageHeader
        title={page.title}
        description={`${page.path} · ${page.type}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={page.status === 'PUBLISHED' ? 'default' : 'secondary'}>{page.status}</Badge>
            <Button size="sm" variant="outline" render={<Link href={page.path} />}>View</Button>
            <form action={publish}>
              <Button type="submit" size="sm" disabled={!gate.ok}>
                Publish
              </Button>
            </form>
          </div>
        }
      />
      {!gate.ok ? <p className="text-destructive mb-4 text-sm">{gate.reason}</p> : null}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <form action={save} className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Body</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea name="bodyMd" rows={26} defaultValue={page.bodyMd} className="font-mono text-xs" />
              <p className="text-muted-foreground text-xs">Shortcodes: {SHORTCODES.join('  ')}</p>
              <div>
                <Label htmlFor="faq">FAQ (one per line: question | answer)</Label>
                <Textarea
                  id="faq"
                  name="faq"
                  rows={6}
                  className="font-mono text-xs"
                  defaultValue={faq.map((item) => `${item.q} | ${item.a}`).join('\n')}
                />
              </div>
              <div>
                <Label htmlFor="note">Revision note</Label>
                <Input id="note" name="note" placeholder="What changed?" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">SEO fields</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" name="title" defaultValue={page.title} required />
              </div>
              <div>
                <Label htmlFor="path">Path</Label>
                <Input id="path" name="path" defaultValue={page.path} required />
              </div>
              <div>
                <Label htmlFor="type">Type</Label>
                <NativeSelect id="type" name="type" defaultValue={page.type}>
                  {['HOME', 'CORE', 'SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT', 'HUB', 'LEGAL'].map(
                    (type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ),
                  )}
                </NativeSelect>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="metaTitle">Meta title (max 60)</Label>
                <Input id="metaTitle" name="metaTitle" defaultValue={page.metaTitle} maxLength={60} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="metaDescription">Meta description (120–158)</Label>
                <Textarea id="metaDescription" name="metaDescription" rows={2} defaultValue={page.metaDescription} />
              </div>
              <div>
                <Label htmlFor="h1">H1</Label>
                <Input id="h1" name="h1" defaultValue={page.h1} />
              </div>
              <div>
                <Label htmlFor="primaryKeyword">Primary keyword</Label>
                <Input id="primaryKeyword" name="primaryKeyword" defaultValue={page.primaryKeyword} />
              </div>
              <div>
                <Label htmlFor="secondaryKeywords">Secondary keywords (comma separated)</Label>
                <Input id="secondaryKeywords" name="secondaryKeywords" defaultValue={page.secondaryKeywords.join(', ')} />
              </div>
              <div>
                <Label htmlFor="schemaTypes">Schema types</Label>
                <Input id="schemaTypes" name="schemaTypes" defaultValue={page.schemaTypes.join(', ')} />
              </div>
              <div>
                <Label htmlFor="summary">Summary</Label>
                <Input id="summary" name="summary" defaultValue={page.summary} />
              </div>
              <div>
                <Label htmlFor="intent">Intent</Label>
                <Input id="intent" name="intent" defaultValue={page.intent} />
              </div>
              <div>
                <Label htmlFor="canonical">Canonical</Label>
                <Input id="canonical" name="canonical" defaultValue={page.canonical ?? ''} />
              </div>
              <div>
                <Label htmlFor="authorId">Author</Label>
                <NativeSelect id="authorId" name="authorId" defaultValue={page.authorId ?? ''}>
                  <option value="">None</option>
                  {authors.map((author) => (
                    <option key={author.id} value={author.id}>
                      {author.name || author.email}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="scheduledAt">Schedule publish</Label>
                <Input
                  id="scheduledAt"
                  name="scheduledAt"
                  type="datetime-local"
                  defaultValue={page.scheduledAt ? page.scheduledAt.toISOString().slice(0, 16) : ''}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="humanReviewed" defaultChecked={page.humanReviewed} /> Human reviewed
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="indexable" defaultChecked={page.indexable} /> Indexable
              </label>
            </CardContent>
          </Card>

          <Button type="submit">Save and lint</Button>
        </form>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Lint report {page.lintScore !== null ? `· ${page.lintScore}/100` : ''}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {(lint.errors ?? []).map((finding, index) => (
                <p key={`e${index}`} className="text-destructive">
                  ✖ [{finding.rule}] {finding.msg}
                </p>
              ))}
              {(lint.warns ?? []).map((finding, index) => (
                <p key={`w${index}`} className="text-muted-foreground">
                  · [{finding.rule}] {finding.msg}
                </p>
              ))}
              {!lint.errors?.length && !lint.warns?.length ? <p className="text-muted-foreground">No findings.</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Preview</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="prose prose-sm max-h-[420px] max-w-none overflow-auto" dangerouslySetInnerHTML={{ __html: renderMarkdown(page.bodyMd.slice(0, 20_000)) }} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">JSON-LD</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted max-h-48 overflow-auto rounded-md p-3 text-[11px]">
                {serializeJsonLd([{ '@context': 'https://schema.org', '@type': page.schemaTypes[0] ?? 'WebPage', name: page.title }])}
              </pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Revisions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {page.revisions.map((revision) => (
                <form key={revision.id} action={restore} className="flex items-center justify-between gap-2">
                  <span>
                    {revision.createdAt.toISOString().slice(0, 16).replace('T', ' ')} · {revision.editor?.name || revision.editor?.email || 'system'}
                    <span className="text-muted-foreground block">{revision.note}</span>
                  </span>
                  <input type="hidden" name="revisionId" value={revision.id} />
                  <Button type="submit" size="sm" variant="ghost">
                    Restore
                  </Button>
                </form>
              ))}
              {page.revisions.length === 0 ? <p className="text-muted-foreground">No revisions yet.</p> : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
