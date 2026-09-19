/**
 * Server-side Sentry. The DSN comes from the database (/admin/integrations),
 * so turning error tracking on does not need a redeploy.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  try {
    const { sentryDsn } = await import('./lib/observability');
    const dsn = await sentryDsn();
    if (!dsn) return;

    const Sentry = await import('@sentry/nextjs');
    Sentry.init({
      dsn,
      tracesSampleRate: 0.1,
      environment: process.env.NODE_ENV,
      // Never ship request bodies — they contain client business data.
      sendDefaultPii: false,
    });
  } catch {
    // A broken DSN must not stop the server booting.
  }
}

export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
): Promise<void> {
  try {
    const Sentry = await import('@sentry/nextjs');
    Sentry.captureException(error, { extra: { path: request.path, method: request.method } });
  } catch {
    console.error('[request-error]', request.method, request.path, error);
  }
}
