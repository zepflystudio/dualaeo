import Link from 'next/link';
import { Section } from '@/components/marketing/site-chrome';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { searchPages } from '@/lib/content/pages';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search', robots: { index: false, follow: true } };

/** Site search (the WebSite SearchAction target and the 404 page's search box). */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const results = q ? await searchPages(q) : [];
  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Search</h1>
        <form action="/search" method="get" className="flex gap-2" role="search">
          <label htmlFor="q" className="sr-only">
            Search the site
          </label>
          <Input id="q" name="q" defaultValue={q} placeholder="llms.txt, dentists, ChatGPT…" />
          <Button type="submit">Search</Button>
        </form>
        {q ? (
          results.length ? (
            <ul className="space-y-3">
              {results.map((result) => (
                <li key={result.path}>
                  <Link href={result.path} className="hover:border-primary block rounded-lg border p-4">
                    <span className="font-medium">{result.title}</span>
                    {result.summary ? <span className="text-muted-foreground mt-1 block text-sm">{result.summary}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nothing matched “{q}”. Try a shorter word, or run the free check.</p>
          )
        ) : null}
      </div>
    </Section>
  );
}
