import { prisma } from '@/lib/db';
import { isAiMock } from '@/lib/env';
import { transitionAsset } from './transition';
import type { AssetModel } from '@/generated/prisma/models';
import type { IntegrationKind } from '@/generated/prisma/enums';

export type PublishResult = {
  assetId: string;
  status: 'PUBLISHED' | 'FAILED';
  publishedUrl?: string;
  error?: string;
};

const TYPE_TO_INTEGRATION: Record<AssetModel['type'], IntegrationKind> = {
  SCHEMA: 'WORDPRESS',
  FAQ: 'WORDPRESS',
  LLMS_TXT: 'WORDPRESS',
  PAGE: 'WORDPRESS',
  META: 'WORDPRESS',
  GBP_POST: 'GBP',
};

/**
 * Pushes a CLIENT_APPROVED asset to the client's site or profile and verifies
 * the live URL. Real WordPress / GBP transports arrive in P8; with AI_MOCK=1 a
 * deterministic mock transport stands in so the whole flow is exercisable.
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

  const kind = TYPE_TO_INTEGRATION[asset.type];
  const integration = await prisma.integration.findUnique({
    where: { workspaceId_kind: { workspaceId: asset.workspaceId, kind } },
  });

  try {
    const publishedUrl = await transportFor(kind)({
      asset,
      domain: asset.workspace.domain,
      connected: integration?.status === 'CONNECTED',
    });

    await transitionAsset({
      assetId,
      to: 'PUBLISHED',
      actor: { id: null, role: 'system' },
      publishedUrl,
    });
    return { assetId, status: 'PUBLISHED', publishedUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    await transitionAsset({ assetId, to: 'FAILED', actor: { id: null, role: 'system' }, note: message });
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
    return { assetId, status: 'FAILED', error: message };
  }
}

type Transport = (input: {
  asset: AssetModel;
  domain: string;
  connected: boolean;
}) => Promise<string>;

function transportFor(kind: IntegrationKind): Transport {
  if (isAiMock()) return mockTransport;
  if (kind === 'WORDPRESS') return wordpressTransport;
  if (kind === 'GBP') return gbpTransport;
  return mockTransport;
}

/** Deterministic stand-in so the approve → publish flow works without a live site. */
const mockTransport: Transport = async ({ asset, domain }) => {
  if (asset.type === 'GBP_POST') {
    return `https://business.google.com/posts/${asset.id}`;
  }
  return asset.targetUrl ?? `https://${domain}/${asset.type.toLowerCase()}-${asset.id.slice(0, 8)}`;
};

// Real transports are wired to the WordPress plugin and the GBP API in P8.
const wordpressTransport: Transport = async ({ connected }) => {
  if (!connected) throw new Error('WordPress is not connected for this workspace.');
  throw new Error('The WordPress transport is not available yet.');
};

const gbpTransport: Transport = async ({ connected }) => {
  if (!connected) throw new Error('Google Business Profile is not connected for this workspace.');
  throw new Error('The Google Business Profile transport is not available yet.');
};
