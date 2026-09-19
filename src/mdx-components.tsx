import type { MDXComponents } from 'mdx/types';

/** Typography for MDX blog posts — Tailwind tokens only, no inline hex. */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h1: (props) => <h1 className="mb-6 text-4xl font-semibold tracking-tight" {...props} />,
    h2: (props) => <h2 className="mt-10 mb-3 text-2xl font-semibold tracking-tight" {...props} />,
    h3: (props) => <h3 className="mt-8 mb-2 text-lg font-medium" {...props} />,
    p: (props) => <p className="text-muted-foreground mt-4 leading-relaxed" {...props} />,
    ul: (props) => (
      <ul className="text-muted-foreground mt-4 list-disc space-y-2 pl-6 leading-relaxed" {...props} />
    ),
    ol: (props) => (
      <ol
        className="text-muted-foreground mt-4 list-decimal space-y-2 pl-6 leading-relaxed"
        {...props}
      />
    ),
    a: (props) => <a className="text-primary underline underline-offset-4" {...props} />,
    blockquote: (props) => (
      <blockquote className="border-primary text-muted-foreground mt-6 border-l-2 pl-4 italic" {...props} />
    ),
    code: (props) => <code className="bg-muted rounded px-1.5 py-0.5 text-sm" {...props} />,
    hr: () => <hr className="my-10" />,
    ...components,
  };
}
