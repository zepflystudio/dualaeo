import { posthogConfig, sentryDsn } from '@/lib/observability';
import { AnalyticsClient } from './analytics-client';

/**
 * Loads PostHog only when a project key is configured. Sentry is initialised
 * from `instrumentation-client.ts`, which reads the same settings.
 */
export async function Analytics({ nonce }: { nonce?: string }) {
  const [posthog, dsn] = await Promise.all([posthogConfig(), sentryDsn()]);
  if (!posthog && !dsn) return null;

  return <AnalyticsClient posthog={posthog} nonce={nonce} />;
}
