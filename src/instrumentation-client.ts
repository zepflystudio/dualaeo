/**
 * Browser-side Sentry. The DSN is fetched from our own API so it stays a
 * database setting rather than a build-time constant.
 */
type SentryPublicConfig = { dsn: string | null };

async function init(): Promise<void> {
  try {
    const response = await fetch('/api/observability', { cache: 'no-store' });
    if (!response.ok) return;

    const config = (await response.json()) as SentryPublicConfig;
    if (!config.dsn) return;

    const Sentry = await import('@sentry/nextjs');
    Sentry.init({
      dsn: config.dsn,
      tracesSampleRate: 0.1,
      replaysOnErrorSampleRate: 0,
      replaysSessionSampleRate: 0,
      sendDefaultPii: false,
    });
  } catch {
    // Error tracking is best-effort; it must never break the page.
  }
}

void init();

export function onRouterTransitionStart(): void {
  // Placeholder for Sentry's navigation instrumentation hook.
}
