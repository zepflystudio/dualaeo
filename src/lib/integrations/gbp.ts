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
