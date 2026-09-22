import { randomUUID } from 'node:crypto';
import { isAiMock } from '@/lib/env';
import { getProviderConfig } from '@/lib/settings';
import { CONSENT_COOKIE, readConsent } from './consent';

/**
 * GA4 events sent from the server through the Measurement Protocol (spec
 * 11.8). Works without client JavaScript, only for visitors who accepted
 * analytics, and only when a measurement ID and API secret are set in admin.
 */
export type AnalyticsEvent =
  | 'free_check_start'
  | 'free_check_complete'
  | 'email_unlock'
  | 'tool_used'
  | 'pricing_view'
  | 'plan_select'
  | 'checkout_start'
  | 'purchase'
  | 'signup'
  | 'cta_click';

/** "GA1.1.123.456" → "123.456" (the client id GA itself uses). */
export function clientIdFromGaCookie(value: string | undefined | null): string | null {
  const match = value?.match(/^GA\d\.\d\.(\d+\.\d+)$/);
  return match ? match[1] : null;
}

/** Client id + consent for the current request (null outside a request or without consent). */
export async function analyticsContext(): Promise<{ clientId: string; consent: boolean } | null> {
  try {
    const { cookies } = await import('next/headers');
    const store = await cookies();
    const consent = readConsent(store.get(CONSENT_COOKIE)?.value);
    if (!consent?.analytics) return null;
    return { clientId: clientIdFromGaCookie(store.get('_ga')?.value) ?? randomUUID(), consent: true };
  } catch {
    return null;
  }
}

export async function trackEvent(
  name: AnalyticsEvent,
  params: Record<string, string | number | boolean>,
  context?: { clientId: string; consent: boolean } | null,
): Promise<boolean> {
  const ctx = context === undefined ? await analyticsContext() : context;
  if (!ctx?.consent) return false;
  const config = await getProviderConfig('ga4').catch(() => ({}) as Record<string, string>);
  if (!config.measurementId || !config.apiSecret) return false;
  // Development and tests never send analytics.
  if (isAiMock()) return false;
  try {
    const response = await fetch(
      `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(config.measurementId)}&api_secret=${encodeURIComponent(config.apiSecret)}`,
      {
        method: 'POST',
        body: JSON.stringify({ client_id: ctx.clientId, events: [{ name, params }] }),
        signal: AbortSignal.timeout(5000),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}
