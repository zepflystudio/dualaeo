import { callWordPress, getWordPressCredentials } from '@/lib/integrations/wordpress';
import type { InventoryPage, OpKind, PublishOp, PublishOutcome, SitePublisher } from './types';

/** Everything plugin v2 does natively (wordpress-plugin/aeo-platform, class-aeo-ops.php). */
const CAPABILITIES: ReadonlySet<OpKind> = new Set<OpKind>([
  'post',
  'page',
  'faq',
  'site_schema',
  'page_meta',
  'llms_txt',
  'alt_text',
  'redirect',
  'internal_links',
  'robots',
  'home_meta',
]);

export async function wordpressPublisher(workspaceId: string): Promise<SitePublisher> {
  const credentials = await getWordPressCredentials(workspaceId);
  if (!credentials) throw new Error('WordPress is not connected for this workspace.');

  return {
    platform: 'wordpress',
    capabilities: CAPABILITIES,
    async publish(op: PublishOp): Promise<PublishOutcome> {
      const result = await callWordPress<{ ok?: boolean; url?: string; postId?: number; error?: string }>(credentials, '/op', op);
      if (!result.ok || !result.url) throw new Error(result.error ?? 'WordPress did not confirm the change.');
      return { url: result.url, platformRef: result.postId ? String(result.postId) : undefined };
    },
    async inventory(): Promise<InventoryPage[]> {
      const result = await callWordPress<{ ok?: boolean; pages?: InventoryPage[] }>(credentials, '/inventory', { limit: 500 });
      return result.pages ?? [];
    },
  };
}
