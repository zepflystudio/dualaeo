/** First-touch attribution (spec 11.8): utm_*, external referrer, landing page and country, set once. */
export const FIRST_TOUCH_COOKIE = 'ft';

export type FirstTouch = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  referrer?: string;
  landing: string;
  country?: string;
  at: string;
};

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;

export function buildFirstTouch(input: { url: URL; referrer: string | null; country: string | null }): FirstTouch {
  const touch: FirstTouch = { landing: input.url.pathname.slice(0, 200), at: new Date().toISOString() };
  for (const key of UTM_KEYS) {
    const value = input.url.searchParams.get(key);
    if (value) touch[key] = value.slice(0, 120);
  }
  if (input.referrer) {
    try {
      const referrer = new URL(input.referrer);
      // Only other sites count as a referrer.
      if (referrer.host !== input.url.host) touch.referrer = `${referrer.origin}${referrer.pathname}`.slice(0, 200);
    } catch {
      // Ignore malformed referrers.
    }
  }
  if (input.country && /^[A-Z]{2}$/.test(input.country)) touch.country = input.country;
  return touch;
}

export function readFirstTouch(raw: string | undefined | null): FirstTouch | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as FirstTouch;
    return typeof parsed.landing === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

/** Flat string map for Lead.utm / Subscription.utm / gateway notes. */
export function attributionRecord(touch: FirstTouch | null): Record<string, string> {
  if (!touch) return {};
  return Object.fromEntries(Object.entries(touch).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

/**
 * For the current request: first-touch fields plus, when the visitor accepted
 * analytics, the GA client id (so server-side events later join their session).
 */
export async function requestAttribution(): Promise<Record<string, string>> {
  try {
    const { cookies } = await import('next/headers');
    const { analyticsContext } = await import('./events');
    const store = await cookies();
    const record = attributionRecord(readFirstTouch(store.get(FIRST_TOUCH_COOKIE)?.value));
    const analytics = await analyticsContext();
    if (analytics) record.ga_cid = analytics.clientId;
    return record;
  } catch {
    return {};
  }
}

/** The stored GA client id, if the visitor consented when it was saved. */
export function storedAnalytics(utm: unknown): { clientId: string; consent: boolean } | null {
  const record = utm && typeof utm === 'object' ? (utm as Record<string, unknown>) : {};
  return typeof record.ga_cid === 'string' ? { clientId: record.ga_cid, consent: true } : null;
}
