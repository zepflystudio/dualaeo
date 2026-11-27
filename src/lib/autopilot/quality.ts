import { generateText, parseJsonObject } from '@/lib/ai/text';
import { getSetting } from '@/lib/settings';
import type { AssetType } from '@/generated/prisma/enums';
import { factsBlock, type BrandFacts } from './facts';

/**
 * The automated quality gate that replaces the human review step (spec 20).
 * Deterministic rules run first and cost nothing; the AI judge only runs when
 * they pass, and checks that every claim is grounded in the brand facts.
 */
export type GateIssue = { code: string; message: string; severity: 'error' | 'warn' };

export type GateResult = {
  pass: boolean;
  issues: GateIssue[];
  checkedAt: string;
  judged: boolean;
};

export type GateContext = {
  brandName: string;
  domain: string;
  facts: BrandFacts;
  /** Contents already published for this workspace, for the duplicate check. */
  published: string[];
  bannedPhrases?: string[];
};

const PLACEHOLDER = /\[(?:reviewer|verify|todo|insert|add|placeholder|client)[^\]]*\]|lorem ipsum|\bTODO\b|\bTBD\b/i;
const RANKING_PROMISE =
  /\bguarantee(?:d|s)?\b|#\s?1\s+(?:on|in)\s+(?:chatgpt|google|ai|perplexity|gemini)|\brank(?:ed)?\s+(?:you\s+)?(?:number one|first|#1)\b/i;

/** Text types read by people; structured types (schema, llms.txt) skip the prose rules. */
const PROSE: AssetType[] = ['FAQ', 'PAGE', 'GBP_POST', 'META', 'BLOG_POST', 'REVIEW_REPLY'];

/** Types stored as JSON (spec 20, A6); validated field by field instead of as prose. */
const STRUCTURED: AssetType[] = ['PAGE_META', 'ALT_TEXT', 'REDIRECT', 'INTERNAL_LINKS'];

const LENGTH: Partial<Record<AssetType, { min: number; max: number }>> = {
  META: { min: 50, max: 320 },
  GBP_POST: { min: 80, max: 1500 },
  PAGE: { min: 600, max: 40_000 },
  FAQ: { min: 200, max: 20_000 },
  LLMS_TXT: { min: 80, max: 20_000 },
  BLOG_POST: { min: 1500, max: 60_000 },
  REVIEW_REPLY: { min: 40, max: 1500 },
};

/** Field-level rules for the JSON asset types. Pure. */
export function structuredChecks(type: AssetType, content: string, context: GateContext): GateIssue[] {
  const issues: GateIssue[] = [];
  const fail = (code: string, message: string) => issues.push({ code, message, severity: 'error' });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(content) as Record<string, unknown>;
  } catch {
    return [{ code: 'json_parse', message: 'The change is not valid JSON.', severity: 'error' }];
  }
  const host = context.domain.replace(/^www\./, '');
  const onSite = (value: unknown) => {
    if (typeof value !== 'string') return false;
    if (value.startsWith('/')) return true;
    try {
      return new URL(value).hostname.replace(/^www\./, '').endsWith(host);
    } catch {
      return false;
    }
  };
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const proseProblems = (value: string) => {
    if (RANKING_PROMISE.test(value)) fail('ranking_promise', 'Promises a ranking or guarantees a result.');
    if (PLACEHOLDER.test(value)) fail('placeholder', 'Contains a placeholder.');
    for (const phrase of context.bannedPhrases ?? []) {
      if (new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').test(value)) {
        fail('banned_phrase', `Uses the banned phrase "${phrase}".`);
        break;
      }
    }
  };

  if (type === 'PAGE_META') {
    if (!onSite(body.url)) fail('foreign_url', 'The page is not on the client site.');
    const title = text(body.title);
    const description = text(body.description);
    if (!title && !description) fail('empty', 'Neither a title nor a description.');
    if (title && (title.length < 15 || title.length > 65)) fail('title_length', `Title is ${title.length} characters; 15-65 expected.`);
    if (description && (description.length < 70 || description.length > 170)) fail('description_length', `Description is ${description.length} characters; 70-170 expected.`);
    proseProblems(`${title} ${description}`);
  }
  if (type === 'ALT_TEXT') {
    const items = Array.isArray(body.items) ? (body.items as { alt?: unknown; imageUrl?: unknown }[]) : [];
    if (items.length === 0) fail('empty', 'No images to describe.');
    for (const item of items) {
      const alt = text(item.alt);
      if (!alt || alt.length > 125) fail('alt_length', 'Alt text must be 1-125 characters.');
      if (/^(image|photo|picture) of/i.test(alt)) fail('alt_style', 'Alt text should not start with "image of".');
    }
    proseProblems(items.map((item) => text(item.alt)).join(' '));
  }
  if (type === 'REDIRECT') {
    if (!onSite(body.from) || !onSite(body.to)) fail('foreign_url', 'Redirects stay on the client site.');
    if (text(body.from) && text(body.from) === text(body.to)) fail('loop', 'A redirect cannot point at itself.');
  }
  if (type === 'INTERNAL_LINKS') {
    const links = Array.isArray(body.links) ? (body.links as { href?: unknown; anchor?: unknown }[]) : [];
    if (!onSite(body.url)) fail('foreign_url', 'The page is not on the client site.');
    if (links.length === 0 || links.length > 5) fail('link_count', 'Between one and five links per page.');
    for (const link of links) {
      if (!onSite(link.href)) fail('foreign_link', 'Internal links point at the client site only.');
      const anchor = text(link.anchor);
      if (anchor.length < 3 || anchor.split(/\s+/).length > 8) fail('anchor', 'Anchors are 3 characters to 8 words.');
    }
  }
  return issues;
}

/** The [error] section of the banned-phrase list (same file the content linter uses). */
export function parseBannedPhrases(text: string): string[] {
  const phrases: string[] = [];
  let section = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = /^\[(\w+)\]$/.exec(line);
    if (header) {
      section = header[1].toLowerCase();
      continue;
    }
    if (section === 'error') phrases.push(line.toLowerCase());
  }
  return phrases;
}

export async function loadBannedPhrases(): Promise<string[]> {
  const text = await getSetting<string>('banned_phrases', '').catch(() => '');
  return parseBannedPhrases(typeof text === 'string' ? text : '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function plainText(content: string): string {
  return content
    .replace(/<!-- JSON-LD -->[\s\S]*$/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 5-word shingles, Jaccard similarity. Cheap and good enough to catch near-copies. */
export function similarity(a: string, b: string): number {
  const shingles = (text: string) => {
    const words = plainText(text).toLowerCase().split(/\W+/).filter(Boolean);
    const set = new Set<string>();
    for (let index = 0; index + 5 <= words.length; index++) set.add(words.slice(index, index + 5).join(' '));
    return set;
  };
  const left = shingles(a);
  const right = shingles(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const shingle of left) if (right.has(shingle)) shared++;
  return shared / (left.size + right.size - shared);
}

function jsonLdBlocks(type: AssetType, content: string): string[] {
  if (type === 'SCHEMA') return [content];
  if (type === 'FAQ' || type === 'PAGE') {
    const marker = content.split('<!-- JSON-LD -->');
    return marker.length > 1 ? [marker[1].trim()] : [];
  }
  return [];
}

/** Every rule that needs no model. Pure, so it is unit-tested directly. */
export function deterministicChecks(type: AssetType, content: string, context: GateContext): GateIssue[] {
  if (STRUCTURED.includes(type)) return structuredChecks(type, content, context);

  const issues: GateIssue[] = [];
  const text = plainText(content);

  if (!content.trim()) issues.push({ code: 'empty', message: 'The draft is empty.', severity: 'error' });

  if (PLACEHOLDER.test(content)) {
    issues.push({ code: 'placeholder', message: 'The draft still contains a placeholder or reviewer note.', severity: 'error' });
  }

  const bounds = LENGTH[type];
  if (bounds && content.trim()) {
    const length = type === 'LLMS_TXT' ? content.length : text.length;
    if (length < bounds.min) issues.push({ code: 'too_short', message: `Only ${length} characters; at least ${bounds.min} expected.`, severity: 'error' });
    if (length > bounds.max) issues.push({ code: 'too_long', message: `${length} characters; at most ${bounds.max}.`, severity: 'error' });
  }

  if (PROSE.includes(type)) {
    if (RANKING_PROMISE.test(text)) {
      issues.push({ code: 'ranking_promise', message: 'Promises a ranking or guarantees a result.', severity: 'error' });
    }
    const lower = text.toLowerCase();
    for (const phrase of context.bannedPhrases ?? []) {
      if (new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').test(lower)) {
        issues.push({ code: 'banned_phrase', message: `Uses the banned phrase "${phrase}".`, severity: 'error' });
        break;
      }
    }
    if (/!/.test(text.replace(/<!--[\s\S]*?-->/g, ''))) {
      issues.push({ code: 'exclamation', message: 'Exclamation marks read as hype.', severity: 'warn' });
    }
  }

  if ((type === 'PAGE' || type === 'BLOG_POST') && (content.match(/^#\s/gm)?.length ?? 0) > 1) {
    issues.push({ code: 'two_h1', message: 'More than one H1 heading.', severity: 'error' });
  }

  for (const block of jsonLdBlocks(type, content)) {
    try {
      const parsed = JSON.parse(block) as Record<string, unknown>;
      if (!parsed['@context']) issues.push({ code: 'jsonld_context', message: 'JSON-LD has no @context.', severity: 'error' });
      if (!parsed['@type'] && !parsed['@graph']) issues.push({ code: 'jsonld_type', message: 'JSON-LD has no @type.', severity: 'error' });
      const url = typeof parsed.url === 'string' ? parsed.url : null;
      if (url && !url.includes(context.domain.replace(/^www\./, ''))) {
        issues.push({ code: 'jsonld_url', message: `JSON-LD url ${url} is not on ${context.domain}.`, severity: 'error' });
      }
    } catch {
      issues.push({ code: 'jsonld_parse', message: 'The JSON-LD does not parse.', severity: 'error' });
    }
  }

  for (const previous of context.published) {
    if (similarity(content, previous) > 0.8) {
      issues.push({ code: 'duplicate', message: 'Nearly identical to something already published.', severity: 'error' });
      break;
    }
  }

  return issues;
}

type Judgement = { pass?: boolean; issues?: { claim?: string; problem?: string }[] };

/** One short-model call: is every factual claim supported by the facts block? */
async function judge(type: AssetType, content: string, context: GateContext, attribution: { workspaceId: string; jobId?: string }): Promise<GateIssue[]> {
  const result = await generateText({
    task: 'short',
    json: true,
    kind: 'CONTENT',
    attribution,
    maxTokens: 800,
    system:
      'You are a strict fact-checker for a business website. You approve copy only when every factual claim about the business is supported by the facts you are given. General advice that makes no claim about the business is fine.',
    prompt: [
      `Business: ${context.brandName} (${context.domain}). Draft type: ${type}.`,
      '',
      'FACTS (the only things you may treat as true about the business):',
      factsBlock(context.facts),
      '',
      'DRAFT:',
      plainText(content).slice(0, 12_000),
      '',
      'List every claim about the business that the facts do not support: invented numbers, prices, years, awards,',
      'reviews, guarantees, locations or services. Reply as JSON: {"pass": true|false, "issues":[{"claim":"...","problem":"..."}]}',
    ].join('\n'),
    mock: JSON.stringify({ pass: true, issues: [] }),
  });

  const parsed = parseJsonObject<Judgement>(result.text);
  if (!parsed) return [{ code: 'judge_unreadable', message: 'The fact-check answer could not be read.', severity: 'error' }];
  const issues = (parsed.issues ?? []).map((issue) => ({
    code: 'unsupported_claim',
    message: `${issue.claim ?? 'A claim'}: ${issue.problem ?? 'not supported by the brand facts'}`.slice(0, 400),
    severity: 'error' as const,
  }));
  if (parsed.pass === false && issues.length === 0) {
    issues.push({ code: 'unsupported_claim', message: 'The fact-check rejected the draft.', severity: 'error' });
  }
  return issues;
}

/** Runs the whole gate. `pass` is false when any error-level issue was found. */
export async function runQualityGate(input: {
  type: AssetType;
  content: string;
  context: GateContext;
  attribution: { workspaceId: string; jobId?: string };
}): Promise<GateResult> {
  const context = { ...input.context, bannedPhrases: input.context.bannedPhrases ?? (await loadBannedPhrases()) };
  const issues = deterministicChecks(input.type, input.content, context);
  let judged = false;

  // Structured files carry no prose claims; prose is judged only once the free rules pass.
  if (PROSE.includes(input.type) && !issues.some((issue) => issue.severity === 'error')) {
    judged = true;
    issues.push(...(await judge(input.type, input.content, context, input.attribution).catch((error: unknown) => [
      { code: 'judge_failed', message: error instanceof Error ? error.message : 'Fact-check failed.', severity: 'error' as const },
    ])));
  }

  return {
    pass: !issues.some((issue) => issue.severity === 'error'),
    issues,
    checkedAt: new Date().toISOString(),
    judged,
  };
}
