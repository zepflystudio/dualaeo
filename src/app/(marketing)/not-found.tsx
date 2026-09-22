import Link from 'next/link';
import { Section } from '@/components/marketing/site-chrome';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Custom 404 with search and the free check (spec 11.6). */
export default function NotFound() {
  return (
    <Section>
      <div className="mx-auto max-w-xl space-y-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">We could not find that page</h1>
        <p className="text-muted-foreground">It may have moved. Search for it, or see what AI assistants say about your business.</p>
        <form action="/search" method="get" className="flex gap-2" role="search">
          <label htmlFor="not-found-q" className="sr-only">
            Search the site
          </label>
          <Input id="not-found-q" name="q" placeholder="Search guides and tools" />
          <Button type="submit">Search</Button>
        </form>
        <Button render={<Link href="/ai-visibility-checker" />} size="lg">
          Run the free check
        </Button>
      </div>
    </Section>
  );
}
