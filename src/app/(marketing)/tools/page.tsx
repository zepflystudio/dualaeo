import Link from 'next/link';
import { Section } from '@/components/marketing/site-chrome';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TOOLS } from '@/lib/tools/registry';
import { PageView } from '@/components/content/page-view';
import { cmsMetadata, getVisiblePage } from '@/lib/content/core';

export async function generateMetadata() {
  return cmsMetadata('/tools', {
    title: 'Free AI visibility tools',
    description:
      'Free tools to check what AI crawlers can read on your site, draft llms.txt and schema, and see what Google AI Overviews cite.',
  });
}

export default async function ToolsIndex() {
  const page = await getVisiblePage('/tools');
  if (page) return <PageView page={page} />;
  return (
    <Section>
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Free AI visibility tools</h1>
          <p className="text-muted-foreground text-lg">No login. Each one checks a single thing and tells you what to change.</p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          {TOOLS.map((tool) => (
            <Link key={tool.key} href={tool.path}>
              <Card className="hover:border-primary h-full">
                <CardHeader>
                  <CardTitle>{tool.name}</CardTitle>
                  <CardDescription>{tool.summary}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </Section>
  );
}
