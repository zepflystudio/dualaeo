import { z } from 'zod';
import { generateText, parseJsonObject } from '@/lib/ai/text';
import { placeLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { safeFetchText } from '@/lib/fetch/safeFetch';
import { parseHtml } from '@/lib/html';
import { subjectForWorkspace, type Subject } from '@/lib/assets/generate';
import { logAutopilotEvent } from './events';

/**
 * What the client's own website says about the business. Autopilot drafts may
 * only state facts that appear here — this is what replaces the human
 * reviewer's "facts match the business" check (spec 20, quality gate rule 5).
 */
export const brandFactsSchema = z.object({
  summary: z.string().max(600).default(''),
  services: z.array(z.string().max(160)).max(25).default([]),
  audience: z.string().max(300).default(''),
  locations: z.array(z.string().max(120)).max(25).default([]),
  contact: z
    .object({
      phone: z.string().max(40).optional(),
      email: z.string().max(120).optional(),
      address: z.string().max(240).optional(),
      contactUrl: z.string().max(300).optional(),
    })
    .default({}),
  differentiators: z.array(z.string().max(240)).max(12).default([]),
  /** Only proof the site itself states (years trading, certifications, awards). Never invented. */
  proofPoints: z.array(z.string().max(240)).max(12).default([]),
  pages: z.array(z.object({ url: z.string(), title: z.string() })).max(40).default([]),
  tone: z.string().max(120).default('plain and helpful'),
  source: z.enum(['site', 'profile']).default('profile'),
});

export type BrandFacts = z.infer<typeof brandFactsSchema>;

const STALE_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE_HINT = /(about|service|product|solution|pricing|price|contact|faq|team|who-we-are|what-we-do|locations?)/i;
const MAX_PAGES = 6;
const TEXT_PER_PAGE = 3500;

export function readBrandFacts(value: unknown): BrandFacts | null {
  const parsed = brandFactsSchema.safeParse(value ?? {});
  if (!parsed.success) return null;
  return parsed.data.summary ? parsed.data : null;
}

/** Facts from the workspace profile alone, used before the crawl or when the site cannot be read. */
export function profileFacts(subject: Subject): BrandFacts {
  return brandFactsSchema.parse({
    summary: `${subject.name} is a ${subject.industry} business serving ${placeLabel(subject)}.`,
    services: [`${subject.industry} services`],
    audience: `Customers in ${placeLabel(subject)}`,
    locations: [placeLabel(subject)],
    contact: { ...(subject.phone ? { phone: subject.phone } : {}), contactUrl: `https://${subject.domain}/contact` },
    pages: [{ url: `https://${subject.domain}/`, title: subject.name }],
    source: 'profile',
  });
}

/** Same-site links that look like the pages a business describes itself on. */
export function pickFactPages(origin: string, links: string[]): string[] {
  const host = new URL(origin).host;
  const picked = new Set<string>();
  for (const href of links) {
    let url: URL;
    try {
      url = new URL(href, origin);
    } catch {
      continue;
    }
    if (url.host !== host || !/^https?:$/.test(url.protocol)) continue;
    url.hash = '';
    url.search = '';
    if (!PAGE_HINT.test(url.pathname)) continue;
    picked.add(url.toString());
    if (picked.size >= MAX_PAGES - 1) break;
  }
  return [...picked];
}

type CrawledPage = { url: string; title: string; text: string };

async function crawl(domain: string): Promise<CrawledPage[]> {
  const origin = `https://${domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  const home = await safeFetchText(`${origin}/`, { cache: true });
  if (!home.ok) return [];
  const homeFacts = parseHtml(home.body);
  const pages: CrawledPage[] = [{ url: home.url, title: homeFacts.title ?? domain, text: homeFacts.text.slice(0, TEXT_PER_PAGE) }];

  for (const url of pickFactPages(home.url, homeFacts.links)) {
    const response = await safeFetchText(url, { cache: true }).catch(() => null);
    if (!response?.ok) continue;
    const facts = parseHtml(response.body);
    pages.push({ url: response.url, title: facts.title ?? url, text: facts.text.slice(0, TEXT_PER_PAGE) });
  }
  return pages;
}

function extractionPrompt(subject: Subject, pages: CrawledPage[]): string {
  return [
    `Business: ${subject.name} (${subject.domain}), category "${subject.industry}", market ${placeLabel(subject)}.`,
    'Below is the visible text of pages from their own website. Extract ONLY facts that the text states.',
    'Never infer numbers, awards, years, prices or locations that are not written there. Leave a field empty when unsure.',
    'Reply with one JSON object with keys: summary (1-2 sentences), services (array), audience, locations (array),',
    'contact {phone, email, address, contactUrl}, differentiators (array), proofPoints (array), tone.',
    '',
    ...pages.flatMap((page) => [`=== ${page.url} — ${page.title}`, page.text, '']),
  ].join('\n');
}

/**
 * Crawls the client's site (SSRF-safe) and extracts brand facts with the short
 * model. Falls back to the profile so autopilot never stalls on an unreadable
 * site — the gate then holds drafts to what the profile says.
 */
export async function refreshBrandFacts(workspaceId: string, jobId?: string): Promise<BrandFacts> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { industry: true } });
  const subject = subjectForWorkspace(workspace);
  const fallback = profileFacts(subject);

  const pages = await crawl(workspace.domain).catch(() => [] as CrawledPage[]);
  let facts = fallback;

  if (pages.length > 0) {
    const mock = JSON.stringify({ ...fallback, source: 'site' });
    const result = await generateText({
      task: 'short',
      json: true,
      kind: 'CONTENT',
      attribution: { workspaceId, jobId },
      system: 'You extract structured facts from business websites. You never invent facts.',
      prompt: extractionPrompt(subject, pages),
      mock,
      maxTokens: 1500,
    }).catch(() => null);

    const parsed = result ? brandFactsSchema.safeParse({ ...parseJsonObject<object>(result.text), source: 'site' }) : null;
    if (parsed?.success && parsed.data.summary) {
      facts = { ...parsed.data, pages: pages.map((page) => ({ url: page.url, title: page.title })) };
    } else {
      facts = { ...fallback, pages: pages.map((page) => ({ url: page.url, title: page.title })) };
    }
  }

  await prisma.workspace.update({ where: { id: workspaceId }, data: { brandFacts: facts, brandFactsAt: new Date() } });
  await logAutopilotEvent({
    workspaceId,
    kind: 'facts.refreshed',
    title: facts.source === 'site' ? `Read ${pages.length} pages of ${workspace.domain}` : 'Using the business profile (site could not be read)',
    detail: { pages: pages.length, services: facts.services.length },
  });
  return facts;
}

/** Fresh facts for a workspace, re-crawling when they are older than 30 days. */
export async function ensureBrandFacts(workspaceId: string, jobId?: string): Promise<BrandFacts> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { brandFacts: true, brandFactsAt: true },
  });
  const current = readBrandFacts(workspace.brandFacts);
  if (current && workspace.brandFactsAt && Date.now() - workspace.brandFactsAt.getTime() < STALE_MS) return current;
  return refreshBrandFacts(workspaceId, jobId);
}

/** The facts as a compact block for prompts. */
export function factsBlock(facts: BrandFacts): string {
  const lines = [
    `Summary: ${facts.summary}`,
    facts.services.length ? `Services: ${facts.services.join('; ')}` : '',
    facts.audience ? `Audience: ${facts.audience}` : '',
    facts.locations.length ? `Locations: ${facts.locations.join('; ')}` : '',
    facts.differentiators.length ? `Differentiators (stated on their site): ${facts.differentiators.join('; ')}` : '',
    facts.proofPoints.length ? `Proof (stated on their site): ${facts.proofPoints.join('; ')}` : '',
    facts.contact.phone ? `Phone: ${facts.contact.phone}` : '',
    facts.contact.contactUrl ? `Contact page: ${facts.contact.contactUrl}` : '',
    facts.pages.length ? `Pages that exist: ${facts.pages.map((page) => page.url).join(', ')}` : '',
    `Tone: ${facts.tone}`,
  ];
  return lines.filter(Boolean).join('\n');
}
