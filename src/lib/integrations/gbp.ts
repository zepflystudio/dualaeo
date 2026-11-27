import { withTimeout } from '@/lib/concurrency';
import { prisma } from '@/lib/db';
import { getFreshAccessToken, getGoogleTokens } from './google';

export type GbpLocation = { name: string; title: string };

/**
 * Posts an approved update to the client's Google Business Profile. A mock
 * connection returns a deterministic URL instead of calling Google.
 */
export async function publishGbpPost(input: {
  workspaceId: string;
  summary: string;
  assetId: string;
}): Promise<string> {
  const tokens = await getGoogleTokens(input.workspaceId, 'GBP');
  if (!tokens) throw new Error('Google Business Profile is not connected for this workspace.');

  if (tokens.mock) {
    return `https://business.google.com/posts/${input.assetId}`;
  }

  const accessToken = await getFreshAccessToken(input.workspaceId, 'GBP');
  if (!accessToken) throw new Error('Could not refresh the Google access token.');

  const integration = await prisma.integration.findUniqueOrThrow({
    where: { workspaceId_kind: { workspaceId: input.workspaceId, kind: 'GBP' } },
  });
  const meta = (integration.meta ?? {}) as { locationName?: string };
  const locationName = meta.locationName;
  if (!locationName) {
    throw new Error('No Business Profile location has been chosen for this workspace.');
  }

  return withTimeout(20_000, async (signal) => {
    const response = await fetch(
      `https://mybusiness.googleapis.com/v4/${locationName}/localPosts`,
      {
        method: 'POST',
        signal,
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          languageCode: 'en-US',
          summary: input.summary.slice(0, 1500),
          topicType: 'STANDARD',
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Google Business Profile returned ${response.status}.`);
    }
    const body = (await response.json()) as { name?: string; searchUrl?: string };
    return body.searchUrl ?? `https://business.google.com/posts/${body.name ?? input.assetId}`;
  });
}

/** Locations the connected account manages, for the picker on the client page. */
export async function listGbpLocations(workspaceId: string): Promise<GbpLocation[]> {
  const tokens = await getGoogleTokens(workspaceId, 'GBP');
  if (!tokens) return [];

  if (tokens.mock) {
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { name: true, city: true },
    });
    return [
      {
        name: `locations/mock-${workspaceId.slice(0, 8)}`,
        title: `${workspace?.name ?? 'Business'} — ${workspace?.city ?? 'Main'} (simulated)`,
      },
    ];
  }

  const accessToken = await getFreshAccessToken(workspaceId, 'GBP');
  if (!accessToken) return [];

  try {
    return await withTimeout(20_000, async (signal) => {
      const response = await fetch(
        'https://mybusinessbusinessinformation.googleapis.com/v1/accounts/-/locations?readMask=name,title',
        { signal, headers: { authorization: `Bearer ${accessToken}` } },
      );
      if (!response.ok) return [];
      const body = (await response.json()) as { locations?: GbpLocation[] };
      return body.locations ?? [];
    });
  } catch {
    return [];
  }
}

export async function setGbpLocation(workspaceId: string, locationName: string): Promise<void> {
  const integration = await prisma.integration.findUniqueOrThrow({
    where: { workspaceId_kind: { workspaceId, kind: 'GBP' } },
  });
  const meta = (integration.meta ?? {}) as Record<string, unknown>;

  await prisma.integration.update({
    where: { id: integration.id },
    data: { meta: { ...meta, locationName } },
  });
}

export type GbpReview = {
  /** accounts/{a}/locations/{l}/reviews/{r} */
  name: string;
  reviewer: string;
  starRating: number;
  comment: string;
  createTime: string;
  hasReply: boolean;
};

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/** The v4 reviews API needs the account in the path; we look it up once and keep it on the integration. */
async function accountLocationPath(workspaceId: string, accessToken: string): Promise<string | null> {
  const integration = await prisma.integration.findUniqueOrThrow({
    where: { workspaceId_kind: { workspaceId, kind: 'GBP' } },
  });
  const meta = (integration.meta ?? {}) as { locationName?: string; accountName?: string };
  if (!meta.locationName) return null;
  if (meta.locationName.startsWith('accounts/')) return meta.locationName;

  let accountName = meta.accountName;
  if (!accountName) {
    accountName = await withTimeout(15_000, async (signal) => {
      const response = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
        signal,
        headers: { authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) return undefined;
      const body = (await response.json()) as { accounts?: { name: string }[] };
      return body.accounts?.[0]?.name;
    });
    if (!accountName) return null;
    await prisma.integration.update({ where: { id: integration.id }, data: { meta: { ...meta, accountName } } });
  }
  return `${accountName}/${meta.locationName}`;
}

/** Recent reviews, newest first. A mock connection returns two sample reviews. */
export async function listGbpReviews(workspaceId: string): Promise<GbpReview[]> {
  const tokens = await getGoogleTokens(workspaceId, 'GBP');
  if (!tokens) return [];
  if (tokens.mock) {
    return [
      { name: `mock/reviews/${workspaceId.slice(0, 6)}-1`, reviewer: 'Sample reviewer', starRating: 5, comment: 'Quick and friendly service.', createTime: new Date().toISOString(), hasReply: false },
      { name: `mock/reviews/${workspaceId.slice(0, 6)}-2`, reviewer: 'Sample reviewer', starRating: 2, comment: 'Took longer than promised.', createTime: new Date().toISOString(), hasReply: false },
    ];
  }
  const accessToken = await getFreshAccessToken(workspaceId, 'GBP');
  if (!accessToken) return [];
  const path = await accountLocationPath(workspaceId, accessToken);
  if (!path) return [];

  return withTimeout(20_000, async (signal) => {
    const response = await fetch(`https://mybusiness.googleapis.com/v4/${path}/reviews?pageSize=50&orderBy=updateTime%20desc`, {
      signal,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new Error(`Google Business Profile returned ${response.status}.`);
    const body = (await response.json()) as {
      reviews?: { name: string; reviewer?: { displayName?: string }; starRating?: string; comment?: string; createTime?: string; reviewReply?: unknown }[];
    };
    return (body.reviews ?? []).map((review) => ({
      name: review.name,
      reviewer: review.reviewer?.displayName ?? 'A customer',
      starRating: STARS[review.starRating ?? ''] ?? 0,
      comment: review.comment ?? '',
      createTime: review.createTime ?? new Date().toISOString(),
      hasReply: Boolean(review.reviewReply),
    }));
  });
}

/** Posts (or replaces) the owner reply to one review. */
export async function replyToReview(input: { workspaceId: string; reviewName: string; comment: string }): Promise<string> {
  const tokens = await getGoogleTokens(input.workspaceId, 'GBP');
  if (!tokens) throw new Error('Google Business Profile is not connected for this workspace.');
  if (tokens.mock) return `https://business.google.com/reviews/${encodeURIComponent(input.reviewName)}`;

  const accessToken = await getFreshAccessToken(input.workspaceId, 'GBP');
  if (!accessToken) throw new Error('Could not refresh the Google access token.');

  await withTimeout(20_000, async (signal) => {
    const response = await fetch(`https://mybusiness.googleapis.com/v4/${input.reviewName}/reply`, {
      method: 'PUT',
      signal,
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ comment: input.comment.slice(0, 4000) }),
    });
    if (!response.ok) throw new Error(`Google Business Profile returned ${response.status}.`);
  });
  return `https://business.google.com/reviews/${encodeURIComponent(input.reviewName)}`;
}
