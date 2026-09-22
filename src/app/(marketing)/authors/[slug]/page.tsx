import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Section } from '@/components/marketing/site-chrome';
import { prisma } from '@/lib/db';
import { buildMetadata, siteInfo, absoluteUrl } from '@/lib/seo/site';
import { breadcrumbs, serializeJsonLd } from '@/lib/seo/jsonld';

export const dynamic = 'force-dynamic';

async function loadAuthor(slug: string) {
  return prisma.user.findUnique({
    where: { authorSlug: slug },
    select: {
      name: true,
      authorSlug: true,
      jobTitle: true,
      bio: true,
      linkedinUrl: true,
      authoredPages: {
        where: { status: 'PUBLISHED' },
        orderBy: { updatedAt: 'desc' },
        select: { path: true, title: true, summary: true },
      },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const author = await loadAuthor((await params).slug);
  if (!author) return { title: 'Author not found', robots: { index: false } };
  return buildMetadata({
    path: `/authors/${author.authorSlug}`,
    title: `${author.name}${author.jobTitle ? `, ${author.jobTitle}` : ''}`,
    description: (author.bio ?? `Guides and articles by ${author.name}.`).slice(0, 158),
  });
}

/** Real team members from User (E-E-A-T): bio, role, LinkedIn, and what they wrote. */
export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const author = await loadAuthor((await params).slug);
  if (!author) notFound();
  const site = await siteInfo();
  const path = `/authors/${author.authorSlug}`;
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: author.name,
    ...(author.jobTitle ? { jobTitle: author.jobTitle } : {}),
    url: absoluteUrl(site, path),
    worksFor: { '@id': `${site.origin}/#organization` },
    ...(author.linkedinUrl ? { sameAs: [author.linkedinUrl] } : {}),
  };

  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">{author.name}</h1>
        {author.jobTitle ? <p className="text-muted-foreground">{author.jobTitle}</p> : null}
        {author.bio ? <p className="leading-relaxed">{author.bio}</p> : null}
        {author.linkedinUrl ? (
          <a href={author.linkedinUrl} rel="me noopener" className="text-sm underline">
            LinkedIn
          </a>
        ) : null}
        {author.authoredPages.length ? (
          <section>
            <h2 className="mb-3 text-xl font-semibold">Written by {author.name.split(' ')[0]}</h2>
            <ul className="space-y-3">
              {author.authoredPages.map((page) => (
                <li key={page.path}>
                  <Link href={page.path} className="font-medium underline">
                    {page.title}
                  </Link>
                  {page.summary ? <p className="text-muted-foreground text-sm">{page.summary}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd([person, breadcrumbs(site, [{ name: 'Home', path: '/' }, { name: author.name, path }])]),
        }}
      />
    </Section>
  );
}
