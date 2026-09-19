import Link from 'next/link';

export default function BlogPostLayout({ children }: { children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <Link href="/blog" className="text-muted-foreground mb-8 block text-sm hover:underline">
        ← All posts
      </Link>
      {children}
      <hr className="my-12" />
      <p className="text-muted-foreground text-sm">
        Want this checked on your own site?{' '}
        <Link href="/ai-visibility-checker" className="text-primary underline">
          Run the free AI visibility check
        </Link>
        .
      </p>
    </article>
  );
}
