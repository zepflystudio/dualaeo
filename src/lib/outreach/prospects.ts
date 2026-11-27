import { placeLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { safeFetchText } from '@/lib/fetch/safeFetch';
import { parseHtml } from '@/lib/html';
import { subjectForWorkspace } from '@/lib/assets/generate';
import { logAutopilotEvent } from '@/lib/autopilot/events';
import { backlinkGap, organicResults } from '@/lib/autopilot/research';
import type { ProspectKind } from '@/generated/prisma/enums';

/**
 * Finds sites that could reasonably link to the client (spec 20, A7):
 * pages that already mention the brand without linking, domains that link to
 * competitors but not to the client, and local resource pages. We only find
 * and ask; we never create links ourselves.
 */
const SKIP_DOMAINS = /(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|tiktok|pinterest|reddit|quora|wikipedia|yelp|google|bing|amazon|apple|tripadvisor|indeed|glassdoor|medium)\.com$|\.gov(\.|$)/i;
const ROLE_SKIP = /^(no-?reply|donotreply|privacy|abuse|postmaster|billing|accounts?|careers|jobs|hr|legal|security|unsubscribe)@/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

/** Does this page already link to the client's domain? Pure. */
export function linksTo(links: string[], domain: string, base: string): boolean {
  const target = domain.replace(/^www\./, '').toLowerCase();
  return links.some((href) => {
    try {
      return new URL(href, base).hostname.replace(/^www\./, '').toLowerCase().endsWith(target);
    } catch {
      return false;
    }
  });
}

/** The best contact address on a page: same-domain, a person or a general inbox, never a role we must not mail. Pure. */
export function pickContactEmail(html: string, siteDomain: string): string | null {
  const found = new Set<string>();
  for (const match of html.matchAll(/mailto:([^"'?\s>]+)/gi)) found.add(decodeURIComponent(match[1]).toLowerCase());
  for (const match of html.matchAll(EMAIL)) found.add(match[0].toLowerCase());
  const candidates = [...found].filter((email) => !ROLE_SKIP.test(email) && !/\.(png|jpe?g|gif|webp|svg)$/i.test(email) && !email.includes('example.'));
  const own = candidates.filter((email) => email.split('@')[1]?.endsWith(siteDomain));
  const ranked = (own.length ? own : candidates).sort((a, b) => {
    const score = (email: string) => (/^(editor|hello|info|contact|team|press|media|partners?)@/.test(email) ? 1 : /^[a-z]+(\.[a-z]+)?@/.test(email) ? 2 : 0);
    return score(b) - score(a);
  });
  return ranked[0] ?? null;
}

async function findContact(url: string): Promise<string | null> {
  if (isAiMock()) return `editor@${domainOf(url)}`;
  const domain = domainOf(url);
  const origin = new URL(url).origin;
  for (const candidate of [url, `${origin}/contact`, `${origin}/contact-us`, `${origin}/about`]) {
    const response = await safeFetchText(candidate, { cache: true, respectRobots: true }).catch(() => null);
    if (!response?.ok) continue;
    const email = pickContactEmail(response.body, domain);
    if (email) return email;
  }
  return null;
}

type Found = { kind: ProspectKind; url: string; title: string; reason: string; score: number };

export async function discoverProspects(workspaceId: string, jobId?: string): Promise<{ found: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, include: { industry: true, competitors: true } });
  const subject = subjectForWorkspace(workspace);
  const own = workspace.domain.replace(/^www\./, '').toLowerCase();
  const attribution = { workspaceId, jobId };
  const found: Found[] = [];

  // 1. Brand mentions that do not link.
  for (const brand of [workspace.name, ...workspace.brandNames].filter(Boolean).slice(0, 2)) {
    const results = await organicResults({ query: `"${brand}" -site:${own}`, country: workspace.country, language: workspace.language, attribution }).catch(() => []);
    for (const result of results.slice(0, 15)) {
      if (result.domain.endsWith(own) || SKIP_DOMAINS.test(result.domain)) continue;
      const page = await safeFetchText(result.url, { cache: true, respectRobots: true }).catch(() => null);
      const linked = page?.ok ? linksTo(parseHtml(page.body).links, own, result.url) : true;
      const mentions = page?.ok ? page.body.toLowerCase().includes(brand.toLowerCase()) : isAiMock();
      if ((!linked && mentions) || (isAiMock() && !page?.ok)) {
        found.push({ kind: 'UNLINKED_MENTION', url: result.url, title: result.title, reason: `Mentions ${brand} without linking to ${own}.`, score: 80 });
      }
    }
  }

  // 2. Domains that link to competitors and not to the client.
  const competitorDomains = workspace.competitors.map((competitor) => competitor.domain).filter(Boolean);
  for (const gap of (await backlinkGap({ target: own, competitors: competitorDomains, attribution }).catch(() => [])).slice(0, 15)) {
    if (SKIP_DOMAINS.test(gap.domain)) continue;
    found.push({
      kind: 'BACKLINK_GAP',
      url: `https://${gap.domain}/`,
      title: gap.domain,
      reason: `Links to ${gap.linksToCompetitors} of your competitors but not to you.`,
      score: 50 + Math.min(30, gap.linksToCompetitors * 10),
    });
  }

  // 3. Local and industry resource pages.
  const queries = [
    `${subject.industry} ${placeLabel(subject)} "useful links"`,
    `${subject.industry} "resources" ${placeLabel(subject)}`,
  ];
  for (const query of queries) {
    for (const result of (await organicResults({ query, country: workspace.country, language: workspace.language, attribution }).catch(() => [])).slice(0, 10)) {
      if (result.domain.endsWith(own) || SKIP_DOMAINS.test(result.domain)) continue;
      found.push({ kind: 'RESOURCE_PAGE', url: result.url, title: result.title, reason: `A ${subject.industry} resource page for ${placeLabel(subject)}.`, score: 40 });
    }
  }

  let created = 0;
  for (const prospect of found) {
    const exists = await prisma.linkProspect.findUnique({ where: { workspaceId_url: { workspaceId, url: prospect.url } } });
    if (exists) continue;
    const contactEmail = await findContact(prospect.url);
    await prisma.linkProspect.create({
      data: {
        workspaceId,
        kind: prospect.kind,
        url: prospect.url,
        domain: domainOf(prospect.url),
        pageTitle: prospect.title.slice(0, 300),
        reason: prospect.reason,
        contactEmail,
        targetUrl: `https://${workspace.domain}/`,
        score: prospect.score + (contactEmail ? 10 : -30),
        status: contactEmail ? 'NEW' : 'SKIPPED',
      },
    });
    created++;
  }

  await logAutopilotEvent({ workspaceId, kind: 'outreach.discovered', title: `Found ${created} new link opportunities`, detail: { found: found.length } });
  return { found: created };
}
