import { cookies } from 'next/headers';
import Script from 'next/script';
import { CONSENT_COOKIE, consentModeState, readConsent } from '@/lib/analytics/consent';
import { posthogConfig, sentryDsn } from '@/lib/observability';
import { ensureServerSentry } from '@/lib/sentry-server';
import { getProviderConfig } from '@/lib/settings';
import { AnalyticsClient } from './analytics-client';

/**
 * Third-party analytics, only after consent (spec 11.8): GA4 with Consent
 * Mode v2 (defaults denied, then the visitor's choice) and PostHog. Server
 * Sentry is initialised on first render (see lib/sentry-server.ts).
 */
export async function Analytics({ nonce }: { nonce?: string }) {
  const [posthog, , ga4, cookieStore] = await Promise.all([
    posthogConfig(),
    sentryDsn().then(() => ensureServerSentry()),
    getProviderConfig('ga4').catch(() => ({}) as Record<string, string>),
    cookies(),
  ]);
  const consent = readConsent(cookieStore.get(CONSENT_COOKIE)?.value);
  if (!consent?.analytics) return null;

  const measurementId = /^G-[A-Z0-9]+$/.test(ga4.measurementId ?? '') ? ga4.measurementId : null;
  const state = consentModeState(consent);

  return (
    <>
      {measurementId ? (
        <>
          <script
            nonce={nonce}
            dangerouslySetInnerHTML={{
              __html: [
                'window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}',
                `gtag('consent','default',${JSON.stringify(consentModeState(null))});`,
                `gtag('consent','update',${JSON.stringify(state)});`,
                `gtag('js',new Date());gtag('config',${JSON.stringify(measurementId)});`,
              ].join(''),
            }}
          />
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" nonce={nonce} />
        </>
      ) : null}
      {posthog ? <AnalyticsClient posthog={posthog} nonce={nonce} /> : null}
    </>
  );
}
