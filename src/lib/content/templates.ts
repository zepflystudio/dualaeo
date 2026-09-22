import type { ContentType } from '@/generated/prisma/enums';

/**
 * Starter outlines for the new-page wizard, taken from
 * `docs/content/PAGE_BRIEFS.md`. They are scaffolding, not copy: every section
 * still has to be written and linted before the page can go live.
 */
const TEMPLATES: Partial<Record<ContentType, string[]>> = {
  INDUSTRY: [
    'Lead: what customers in this trade now ask AI, in 25 to 70 words.',
    '[[checker]]',
    '## The questions buyers ask',
    '## Where AI gets its answers',
    '## Why a competitor gets named instead',
    '## What to fix first',
    '[[industry-stats]]',
    '## Rules for your profession',
    '## How we help',
    '[[faq]]',
    '[[related]]',
  ],
  INDUSTRY_CITY: [
    'Lead: what a business of this type in this city should check first.',
    '[[checker]]',
    '[[city-stats]]',
    '## The questions we track here',
    '## Local sources that matter',
    '## What to fix first',
    '[[faq]]',
    '[[related]]',
  ],
  CITY: [
    'Lead: what a business in this city should check first.',
    '[[checker]]',
    '[[city-stats]]',
    '## Which questions we track',
    '## Local sources',
    '## What to fix first',
    '## Industries here',
    '[[faq]]',
    '[[related]]',
  ],
  COUNTRY: [
    'Lead: how AI answers differ in this market.',
    '[[checker]]',
    '## The AI tools people use here',
    '## Sources AI leans on',
    '## Details that must match local formats',
    '[[industry-stats]]',
    '[[pricing-table]]',
    '## Email and privacy rules',
    '## City pages',
    '[[faq]]',
    '[[related]]',
  ],
  GUIDE: [
    'Lead: answer the guide’s main question in 25 to 70 words.',
    '[[checker]]',
    '## How it works',
    '## What to do, in order',
    '## How to measure it',
    '## Common mistakes',
    '[[faq]]',
    '[[related]]',
  ],
  BLOG: [
    'Lead: the finding or change this post is about.',
    '[[checker]]',
    '## What we saw',
    '## Why it matters',
    '## What to do about it',
    '[[faq]]',
    '[[related]]',
  ],
  ALTERNATIVE: [
    'Lead: an honest one-paragraph summary of who each tool suits.',
    '[[checker]]',
    '## Who they are good for',
    '## Where we differ',
    '## Comparison',
    '[VERIFY: every competitor fact | source: their site | checked: pending]',
    '## When to pick them instead',
    '[[faq]]',
    '[[related]]',
  ],
  SERVICE: [
    'Lead: what the service delivers and for whom.',
    '[[checker]]',
    '## What we do',
    '## What you receive',
    '## Who it suits',
    '[[pricing-table]]',
    '[[faq]]',
    '[[related]]',
  ],
  TOOL: [
    'Lead: what the tool checks and what you get back.',
    '## How to use it',
    '## What the result means',
    '## How to fix what it finds',
    '[[checker]]',
    '[[faq]]',
    '[[related]]',
  ],
};

export function templateFor(type: ContentType): string {
  const lines = TEMPLATES[type];
  if (!lines) return 'Lead: answer the main question in 25 to 70 words.\n\n[[checker]]\n\n## First section\n\n[[faq]]\n\n[[related]]\n';
  return lines.join('\n\n');
}
