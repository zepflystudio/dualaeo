import { getProviderConfig } from './settings';

export type AnalyticsConfig = { key: string; host: string } | null;

/**
 * Sentry and PostHog are configured from the database like every other
 * provider, so they can be turned on without a redeploy.
 */
export async function sentryDsn(): Promise<string | null> {
  const config = await getProviderConfig('sentry').catch(() => ({}) as Record<string, string>);
  return config.dsn || null;
}

export async function posthogConfig(): Promise<AnalyticsConfig> {
  const config = await getProviderConfig('posthog').catch(() => ({}) as Record<string, string>);
  if (!config.projectKey) return null;
  return { key: config.projectKey, host: config.host || 'https://us.i.posthog.com' };
}

/** Server-side event capture. No-ops when PostHog is not configured. */
export async function captureServerEvent(input: {
  event: string;
  distinctId: string;
  properties?: Record<string, unknown>;
}): Promise<void> {
  const config = await posthogConfig();
  if (!config) return;

  try {
    const { PostHog } = await import('posthog-node');
    const client = new PostHog(config.key, { host: config.host, flushAt: 1, flushInterval: 0 });
    client.capture({
      distinctId: input.distinctId,
      event: input.event,
      properties: input.properties,
    });
    await client.shutdown();
  } catch {
    // Analytics must never break a request.
  }
}
