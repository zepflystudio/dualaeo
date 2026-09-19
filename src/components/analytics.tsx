import { posthogConfig, sentryDsn } from '@/lib/observability';
import { ensureServerSentry } from '@/lib/sentry-server';
import { AnalyticsClient } from './analytics-client';

/**
 * Loads PostHog only when a project key is configured, and initialises
 * server-side Sentry on the first render (see `lib/sentry-server.ts` for why it
 * cannot live in `instrumentation.ts`).
 */
export async function Analytics({ nonce }: { nonce?: string }) {
  const [posthog, dsn] = await Promise.all([posthogConfig(), sentryDsn(), ensureServerSentry()]);
  if (!posthog && !dsn) return null;

  return <AnalyticsClient posthog={posthog} nonce={nonce} />;
}
