import { z } from 'zod';
import type { CallAttribution } from '@/lib/ai/call';
import { generateText, parseJsonObject } from '@/lib/ai/text';
import { placeLabel } from '@/lib/business';
import type { Subject } from '@/lib/assets/generate';
import type { AssetType } from '@/generated/prisma/enums';
import { factsBlock, type BrandFacts } from './facts';
import type { GateIssue } from './quality';

/**
 * Autopilot drafts. Each one is written to publish as-is: grounded in the
 * client's own brand facts, no reviewer placeholders, house writing rules in
 * the system prompt. The quality gate still checks every one before it ships.
 */
export const HOUSE_RULES = [
  'Write in plain US English, as a small expert team talking to a busy, skeptical buyer.',
  'Answer first: the opening sentences answer the question directly in 25-70 words.',
  'Only state facts about the business that appear in FACTS. Never invent prices, numbers, years, awards, reviews, guarantees or locations.',
  'Never promise rankings or results. No hype, no exclamation marks, no emojis.',
  'Avoid: delve, leverage, harness, empower, seamless, robust, cutting-edge, game-changer, transformative, comprehensive, crucial, pivotal, unlock, elevate.',
  'Vary sentence length. Paragraphs of 1-4 sentences. Sentence-case headings.',
].join('\n');

export type Faq = { question: string; answer: string };

const faqSchema = z.object({
  faqs: z
    .array(z.object({ question: z.string().min(5).max(200), answer: z.string().min(20).max(1200) }))
    .min(1)
    .max(12),
});

function asQuestion(prompt: string): string {
  const trimmed = prompt.trim().replace(/\s+/g, ' ');
  const capital = `${trimmed[0]?.toUpperCase() ?? ''}${trimmed.slice(1)}`;
  return capital.endsWith('?') ? capital : `${capital}?`;
}

function services(facts: BrandFacts, subject: Subject): string {
  return facts.services.slice(0, 3).join(', ') || `${subject.industry} services`;
}

function contactLine(facts: BrandFacts, subject: Subject): string {
  if (facts.contact.phone) return `call ${facts.contact.phone} or use the form at ${facts.contact.contactUrl ?? `https://${subject.domain}/contact`}`;
  return `use the contact form at ${facts.contact.contactUrl ?? `https://${subject.domain}/contact`}`;
}

/** Mock drafts are deterministic but complete, so the whole autopilot chain runs with AI_MOCK=1. */
export function mockFaqs(subject: Subject, facts: BrandFacts, prompts: string[]): Faq[] {
  return prompts.slice(0, 6).map((prompt) => ({
    question: asQuestion(prompt),
    answer: `${subject.name} offers ${services(facts, subject)} for customers in ${placeLabel(subject)}. The quickest way to get a straight answer for your situation is to ${contactLine(facts, subject)}, describe what you need, and ask what the next step looks like.`,
  }));
}

export function mockPage(subject: Subject, facts: BrandFacts, prompts: string[]): string {
  const place = placeLabel(subject);
  return [
    `# ${subject.industry[0]?.toUpperCase() ?? ''}${subject.industry.slice(1)} in ${place}`,
    '',
    `${subject.name} provides ${services(facts, subject)} for customers in ${place}. This page answers the questions people ask most often before they choose a provider, so you can decide quickly whether we are the right fit.`,
    '',
    '## What people ask before they choose',
    ...prompts.slice(0, 5).map((prompt) => `- ${asQuestion(prompt)}`),
    '',
    '## How we work',
    `${facts.summary} We keep the process simple: you tell us what you need, we explain the options that fit, and you decide.`,
    '',
    subject.isLocal ? '## Where we work' : '## Who we work with',
    subject.isLocal ? `We serve ${place} and the surrounding area.` : `We work with customers across ${place}.`,
    '',
    '## How to get started',
    `To talk about your project, ${contactLine(facts, subject)}.`,
  ].join('\n');
}

export function mockGbpPost(subject: Subject, facts: BrandFacts, topic: string): string {
  return [
    `${asQuestion(topic)} Here is the short version from ${subject.name}.`,
    '',
    `We provide ${services(facts, subject)} across ${placeLabel(subject)}. If you are comparing options, ask each provider what is included, how long it takes and what happens next.`,
    '',
    `To ask us directly, ${contactLine(facts, subject)}.`,
  ].join('\n');
}

function system(task: string): string {
  return `${task}\n\nHouse rules:\n${HOUSE_RULES}`;
}

export async function writeFaqs(input: {
  subject: Subject;
  facts: BrandFacts;
  lostPrompts: string[];
  attribution?: CallAttribution;
}): Promise<{ faqs: Faq[]; costUsd: number }> {
  const fallback = mockFaqs(input.subject, input.facts, input.lostPrompts);
  try {
    const result = await generateText({
      task: 'short',
      json: true,
      kind: 'CONTENT',
      attribution: input.attribution ?? { workspaceId: input.subject.workspaceId },
      maxTokens: 2500,
      system: system('You write FAQ answers for a business website, optimised to be quoted by AI assistants.'),
      prompt: [
        `FACTS:\n${factsBlock(input.facts)}`,
        '',
        'AI assistants are not recommending this business for these buyer questions:',
        ...input.lostPrompts.slice(0, 8).map((question) => `- ${question}`),
        '',
        'Write up to 6 FAQ entries answering them. Each answer leads with the direct answer in 40-60 words.',
        'Reply as JSON: {"faqs":[{"question":"...","answer":"..."}]}',
      ].join('\n'),
      mock: JSON.stringify({ faqs: fallback }),
    });
    const parsed = faqSchema.safeParse(parseJsonObject(result.text));
    return { faqs: parsed.success ? parsed.data.faqs : fallback, costUsd: result.costUsd };
  } catch {
    return { faqs: fallback, costUsd: 0 };
  }
}

export async function writePage(input: {
  subject: Subject;
  facts: BrandFacts;
  lostPrompts: string[];
  attribution?: CallAttribution;
}): Promise<{ content: string; costUsd: number }> {
  const mock = mockPage(input.subject, input.facts, input.lostPrompts);
  const result = await generateText({
    task: 'long',
    kind: 'CONTENT',
    attribution: input.attribution ?? { workspaceId: input.subject.workspaceId },
    maxTokens: 4000,
    system: system('You write answer-first service pages for business websites, in Markdown.'),
    prompt: [
      `FACTS:\n${factsBlock(input.facts)}`,
      '',
      `Write a page for ${input.subject.name} about ${input.subject.industry} in ${placeLabel(input.subject)} that answers these buyer questions:`,
      ...input.lostPrompts.slice(0, 8).map((question) => `- ${question}`),
      '',
      'Format: one "# " H1, then the answer-first paragraph, then "## " sections. 600-1200 words.',
      'Link only to pages listed in FACTS. End with how to get in touch. Return Markdown only.',
    ].join('\n'),
    mock,
  }).catch(() => ({ text: mock, costUsd: 0 }));
  return { content: result.text.trim() || mock, costUsd: result.costUsd };
}

export async function writeGbpPost(input: {
  subject: Subject;
  facts: BrandFacts;
  topic: string;
  attribution?: CallAttribution;
}): Promise<{ content: string; costUsd: number }> {
  const mock = mockGbpPost(input.subject, input.facts, input.topic);
  const result = await generateText({
    task: 'short',
    kind: 'CONTENT',
    attribution: input.attribution ?? { workspaceId: input.subject.workspaceId },
    maxTokens: 600,
    system: system('You write Google Business Profile posts: 80-250 words, plain text, no hashtags.'),
    prompt: `FACTS:\n${factsBlock(input.facts)}\n\nWrite one post that helps someone asking: "${input.topic}". End with how to get in touch.`,
    mock,
  }).catch(() => ({ text: mock, costUsd: 0 }));
  return { content: result.text.trim() || mock, costUsd: result.costUsd };
}

/** One automatic rewrite with the gate's feedback. Structured types are not rewritten by a model. */
export async function reviseDraft(input: {
  type: AssetType;
  content: string;
  issues: GateIssue[];
  subject: Subject;
  facts: BrandFacts;
  attribution?: CallAttribution;
}): Promise<{ content: string; costUsd: number } | null> {
  if (input.type === 'SCHEMA' || input.type === 'LLMS_TXT') return null;
  const problems = input.issues.filter((issue) => issue.severity === 'error').map((issue) => `- ${issue.message}`);

  // FAQ blocks keep their JSON-LD; only the HTML part is rewritten, then the schema is rebuilt by the caller.
  const result = await generateText({
    task: input.type === 'PAGE' ? 'long' : 'short',
    kind: 'CONTENT',
    attribution: input.attribution ?? { workspaceId: input.subject.workspaceId },
    maxTokens: 4000,
    system: system('You fix drafts that failed an automated quality check. Keep the format; change only what the problems require.'),
    prompt: [
      `FACTS:\n${factsBlock(input.facts)}`,
      '',
      'PROBLEMS:',
      ...problems,
      '',
      'DRAFT:',
      input.content,
      '',
      'Return the corrected draft only, in the same format. Remove any claim the facts do not support.',
    ].join('\n'),
    // The mock rewrite drops whatever the deterministic rules flagged most often: placeholders.
    mock: input.content.replace(/\[(?:reviewer|verify|todo|insert|add|placeholder|client)[^\]]*\]/gi, '').trim(),
  }).catch(() => null);
  if (!result?.text.trim()) return null;
  return { content: result.text.trim(), costUsd: result.costUsd };
}
