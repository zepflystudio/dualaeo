import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { transitionAsset } from './transition';

export type PublishResult = {
  assetId: string;
  status: 'PUBLISHED' | 'FAILED';
  publishedUrl?: string;
  error?: string;
};

/** Types that live on Google Business Profile; everything else goes to the website. */
const GBP_TYPES = new Set(['GBP_POST', 'REVIEW_REPLY']);

/** Types whose result is a page a visitor can open, so we confirm it serves before calling it live. */
const PAGE_TYPES = new Set(['PAGE', 'BLOG_POST', 'FAQ']);

/**
 * Pushes a CLIENT_APPROVED asset to the client's site (WordPress, Shopify,
 * Webflow, Wix or the any-site tag, see lib/publishers) or Google Business
 * Profile, and verifies the live URL. With AI_MOCK=1 and nothing connected a
 * deterministic stand-in is used so the whole flow is exercisable.
 */
export async function publishAsset(assetId: string): Promise<PublishResult> {
  const asset = await prisma.asset.findUniqueOrThrow({
    where: { id: assetId },
    include: { workspace: true },
  });

  if (asset.status === 'PUBLISHED') {
    return { assetId, status: 'PUBLISHED', publishedUrl: asset.publishedUrl ?? undefined };
  }
  if (asset.status !== 'CLIENT_APPROVED') {
    return { assetId, status: 'FAILED', error: `Asset is ${asset.status}, not CLIENT_APPROVED.` };
  }

  const toGbp = GBP_TYPES.has(asset.type);
  const { logAutopilotEvent } = await import('@/lib/autopilot/events');

  try {
    // Server-side plan check: publishing is a paid feature, whatever the UI showed.
    const { allows, getEntitlements, FeatureNotIncluded } = await import('@/lib/entitlements');
    const entitlements = await getEntitlements(asset.workspaceId);
    const allowed = toGbp ? ['gbp_posts'] : ['wordpress_publish', 'done_for_you'];
    if (!allowed.some((key) => allows(entitlements, key))) throw new FeatureNotIncluded(allowed[0]);

    let publishedUrl: string;
    if (toGbp) {
      publishedUrl = await publishToGbp(asset);
    } else {
      const { opForAsset } = await import('@/lib/publishers/ops');
      const { publishOp } = await import('@/lib/publishers');
      const outcome = await publishOp(asset.workspaceId, opForAsset(asset), asset.workspace.domain);
      publishedUrl = outcome.url;

      if (PAGE_TYPES.has(asset.type) && outcome.platform !== 'mock') {
        const { verifyPublishedUrl } = await import('@/lib/integrations/wordpress');
        // The platform reports the URL; we confirm it actually serves before we tell the client it is live.
        if (!(await verifyPublishedUrl(publishedUrl))) {
          throw new Error(`Published, but ${publishedUrl} did not respond. Check the page is public.`);
        }
      }
    }

    await transitionAsset({ assetId, to: 'PUBLISHED', actor: { id: null, role: 'system' }, publishedUrl });
    await logAutopilotEvent({
      workspaceId: asset.workspaceId,
      kind: 'asset.published',
      title: `Published "${asset.title}"`,
      detail: { url: publishedUrl, type: asset.type },
      assetId,
    });
    return { assetId, status: 'PUBLISHED', publishedUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const unsupported = error instanceof Error && error.name === 'UnsupportedOp';

    await transitionAsset({ assetId, to: 'FAILED', actor: { id: null, role: 'system' }, note: message });
    // A platform that cannot do this kind of change is not an incident for the team.
    if (!unsupported) {
      await prisma.task.create({
        data: {
          workspaceId: asset.workspaceId,
          assetId: asset.id,
          type: 'ISSUE',
          title: `Publish failed: ${asset.title}`,
          priority: 'HIGH',
          checklist: [
            { label: 'Check the integration is still connected', done: false },
            { label: 'Re-run the publish job', done: false },
          ],
          assigneeId: asset.workspace.assignedTeamUserId,
        },
      });
    }
    await logAutopilotEvent({
      workspaceId: asset.workspaceId,
      kind: unsupported ? 'asset.unsupported' : 'asset.publish_failed',
      title: unsupported ? `Skipped "${asset.title}": ${message}` : `Could not publish "${asset.title}"`,
      detail: { error: message.slice(0, 300) },
      assetId,
    });
    return { assetId, status: 'FAILED', error: message };
  }
}

async function publishToGbp(asset: { id: string; workspaceId: string; type: string; content: string; meta: unknown }): Promise<string> {
  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId: asset.workspaceId, kind: 'GBP' } },
  });
  if (integration?.status !== 'CONNECTED') {
    if (isAiMock()) return `https://business.google.com/posts/${asset.id}`;
    throw new Error('Google Business Profile is not connected for this workspace.');
  }

  if (asset.type === 'REVIEW_REPLY') {
    const { replyToReview } = await import('@/lib/integrations/gbp');
    const meta = (asset.meta ?? {}) as { reviewName?: string };
    if (!meta.reviewName) throw new Error('The review this reply belongs to is missing.');
    return replyToReview({ workspaceId: asset.workspaceId, reviewName: meta.reviewName, comment: asset.content });
  }

  const { publishGbpPost } = await import('@/lib/integrations/gbp');
  return publishGbpPost({ workspaceId: asset.workspaceId, summary: asset.content, assetId: asset.id });
}
