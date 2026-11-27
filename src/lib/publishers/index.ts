import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import type { IntegrationKind } from '@/generated/prisma/enums';
import { UnsupportedOp, type OpKind, type PublishOp, type PublishOutcome, type SitePublisher } from './types';

/** Site platforms in the order we prefer them when more than one is connected. */
export const SITE_PLATFORMS: IntegrationKind[] = ['WORDPRESS', 'SHOPIFY', 'WEBFLOW', 'WIX', 'SNIPPET'];

async function build(kind: IntegrationKind, workspaceId: string): Promise<SitePublisher> {
  switch (kind) {
    case 'WORDPRESS':
      return (await import('./wordpress')).wordpressPublisher(workspaceId);
    case 'SHOPIFY':
      return (await import('./shopify')).shopifyPublisher(workspaceId);
    case 'WEBFLOW':
      return (await import('./webflow')).webflowPublisher(workspaceId);
    case 'WIX':
      return (await import('./wix')).wixPublisher(workspaceId);
    case 'SNIPPET':
      return (await import('./snippet')).snippetPublisher(workspaceId);
    default:
      throw new Error(`${kind} is not a site platform.`);
  }
}

/** Stand-in used only with AI_MOCK=1 when nothing is connected, so the chain runs in dev. */
function mockPublisher(domain: string): SitePublisher {
  const all: OpKind[] = ['post', 'page', 'faq', 'site_schema', 'page_meta', 'llms_txt', 'alt_text', 'redirect', 'internal_links', 'robots', 'home_meta'];
  return {
    platform: 'mock',
    capabilities: new Set(all),
    async publish(op) {
      const path = 'slug' in op ? `/${op.slug}` : op.kind === 'llms_txt' ? '/llms.txt' : op.kind === 'page_meta' ? new URL(op.url).pathname : '/';
      return { url: `https://${domain}${path}` };
    },
  };
}

export type ResolvedPublisher = {
  primary: SitePublisher | null;
  /** The any-site script tag, used for ops the primary platform cannot do. */
  fallback: SitePublisher | null;
};

export async function resolvePublishers(workspaceId: string): Promise<ResolvedPublisher> {
  const integrations = await prisma.integration.findMany({
    where: { workspaceId, kind: { in: SITE_PLATFORMS }, status: 'CONNECTED' },
    select: { kind: true },
  });
  const connected = SITE_PLATFORMS.filter((kind) => integrations.some((row) => row.kind === kind));
  const primaryKind = connected.find((kind) => kind !== 'SNIPPET') ?? connected[0];

  const primary = primaryKind ? await build(primaryKind, workspaceId) : null;
  const fallback = primaryKind !== 'SNIPPET' && connected.includes('SNIPPET') ? await build('SNIPPET', workspaceId) : null;
  return { primary, fallback };
}

/**
 * Runs one op on the best publisher that can do it. Throws UnsupportedOp when
 * no connected platform can, so the caller can record that instead of retrying.
 */
export async function publishOp(workspaceId: string, op: PublishOp, domain: string): Promise<PublishOutcome & { platform: string }> {
  const { primary, fallback } = await resolvePublishers(workspaceId);
  const candidates = [primary, fallback].filter((publisher): publisher is SitePublisher => Boolean(publisher));

  if (candidates.length === 0) {
    if (!isAiMock()) throw new Error('No website is connected for this workspace yet.');
    candidates.push(mockPublisher(domain));
  }

  const publisher = candidates.find((candidate) => candidate.capabilities.has(op.kind));
  if (!publisher) throw new UnsupportedOp(candidates[0].platform, op.kind);
  const outcome = await publisher.publish(op);
  return { ...outcome, platform: publisher.platform };
}
