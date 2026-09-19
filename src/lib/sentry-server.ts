import 'server-only';
import { sentryDsn } from './observability';

let initialised: Promise<boolean> | null = null;

/**
 * Initialises server-side Sentry from the DSN stored in the database. Called
 * from the root layout, so it runs once per process on the first render and
 * needs no redeploy when the DSN changes.
 *
 * It deliberately lives outside `instrumentation.ts`: that file is compiled for
 * the edge runtime too, where the Postgres driver cannot be bundled.
 */
export function ensureServerSentry(): Promise<boolean> {
  initialised ??= (async () => {
    try {
      const dsn = await sentryDsn();
      if (!dsn) return false;

      const Sentry = await import('@sentry/nextjs');
      Sentry.init({
        dsn,
        tracesSampleRate: 0.1,
        environment: process.env.NODE_ENV,
        // Never ship request bodies — they carry client business data.
        sendDefaultPii: false,
      });
      return true;
    } catch {
      // Error tracking failing must never stop a page rendering.
      return false;
    }
  })();

  return initialised;
}
