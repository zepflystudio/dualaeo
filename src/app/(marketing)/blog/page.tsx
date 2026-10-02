import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckBand } from '@/components/marketing/check-band';
import { Section } from '@/components/marketing/site-chrome';
import { BLOG_POSTS } from '@/content/blog';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';

export async function generateMetadata() {
  return cmsMetadata('/blog', {
    title: 'Blog',
    description:
      'Practical writing about AI visibility for local home-service businesses — what we find in audits and what actually fixes it.',
  });
}

export default async function BlogIndexPage() {
  const posts = [...BLOG_POSTS].sort((a, b) => b.date.localeCompare(a.date));
  const page = await getVisiblePage('/blog');
  const grid = (
    <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {posts.map((post) => (
        <Card key={post.slug} className="flex flex-col">
          <CardHeader>
            <Badge variant="secondary" className="mb-2 w-fit">
              {post.tag}
            </Badge>
            <CardTitle className="text-lg leading-snug">
              <Link href={`/blog/${post.slug}`} className="hover:underline">
                {post.title}
              </Link>
            </CardTitle>
            <CardDescription>{post.description}</CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground mt-auto text-xs">
            <time dateTime={post.date}>{post.date}</time> · {post.readingMinutes} min read
          </CardContent>
        </Card>
      ))}
    </div>
  );
  // The CMS hub supplies the intro; the MDX posts still list below it.
  if (page) return <PageView page={page} afterLead={grid} />;

  return (
    <>
      <Section>
        <div className="max-w-2xl">
          <h1 className="balance text-4xl font-semibold tracking-tight">Blog</h1>
          <p className="text-muted-foreground mt-4 text-lg">
            What we keep finding in audits, and what actually moves the number.
          </p>
        </div>

        {grid}
      </Section>

      <Section className="!pt-0">
        <CheckBand />
      </Section>
    </>
  );
}
