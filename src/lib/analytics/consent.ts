/**
 * Cookie consent (spec 11.8): Consent Mode v2 signals default to denied and
 * only change on an explicit choice, stored in a first-party cookie.
 */
export const CONSENT_COOKIE = 'consent';

export type Consent = { analytics: boolean; ads: boolean; at: string };

export function readConsent(raw: string | undefined | null): Consent | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<Consent>;
    if (typeof parsed.analytics !== 'boolean' || typeof parsed.ads !== 'boolean') return null;
    return { analytics: parsed.analytics, ads: parsed.ads, at: String(parsed.at ?? '') };
  } catch {
    return null;
  }
}

export function serializeConsent(consent: Omit<Consent, 'at'>): string {
  return encodeURIComponent(JSON.stringify({ ...consent, at: new Date().toISOString() }));
}

/** gtag('consent', …) values for a choice (or the denied defaults). */
export function consentModeState(consent: Consent | null) {
  const analytics = consent?.analytics ? 'granted' : 'denied';
  const ads = consent?.ads ? 'granted' : 'denied';
  return { analytics_storage: analytics, ad_storage: ads, ad_user_data: ads, ad_personalization: ads } as const;
}
