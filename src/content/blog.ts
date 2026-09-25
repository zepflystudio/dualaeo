/** Blog index. Each entry has a matching `blog/<slug>/page.mdx`. */
export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  date: string;
  readingMinutes: number;
  tag: string;
  /** Optional: the desk is credited when nobody is named. */
  author?: string;
  /** Optional: only set once a post has been revised. */
  updated?: string;
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'what-is-answer-engine-optimization',
    title: 'What answer engine optimisation actually is',
    description:
      'AEO is not SEO with a new name. Here is what changes when the answer is one paragraph naming three businesses instead of ten blue links.',
    date: '2026-09-02',
    readingMinutes: 6,
    tag: 'Fundamentals',
  },
  {
    slug: 'robots-txt-is-blocking-your-ai-visibility',
    title: 'Your robots.txt is probably blocking ChatGPT',
    description:
      'The single most common finding in our audits, why it happens by accident, and the four lines that fix it.',
    date: '2026-09-09',
    readingMinutes: 5,
    tag: 'Technical',
  },
  {
    slug: 'llms-txt-for-local-businesses',
    title: 'llms.txt for a local business, with a worked example',
    description:
      'What to put in an llms.txt when you are a roofing company rather than a software project.',
    date: '2026-09-16',
    readingMinutes: 7,
    tag: 'Technical',
  },
];

export function getPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
