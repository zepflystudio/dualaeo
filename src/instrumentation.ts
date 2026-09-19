/**
 * Next compiles this file for every runtime, including edge — so it must not
 * reach the database, or the Postgres driver gets pulled into a bundle that
 * has no `fs`. The Sentry DSN still comes from `/admin/integrations`; it is
 * applied by `ensureServerSentry()` on the first server render instead.
 */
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
