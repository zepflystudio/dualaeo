/**
 * The business a scan, prompt or draft is about. Global by design: a city only
 * appears when the business is local, otherwise the country is the place.
 */
export type BusinessSubject = {
  name: string;
  domain: string;
  /** Industry display name in lower case, e.g. "dentist", "saas". */
  industry: string;
  country: string;
  region: string | null;
  city: string | null;
  language: string;
  isLocal: boolean;
  phone?: string;
};

const COUNTRY_NAMES: Record<string, string> = {
  US: 'the United States',
  GB: 'the United Kingdom',
  CA: 'Canada',
  AU: 'Australia',
  NZ: 'New Zealand',
  IE: 'Ireland',
  AE: 'the United Arab Emirates',
  SG: 'Singapore',
  IN: 'India',
};

/** "the United Kingdom" — for use inside a sentence. */
export function countryName(code: string): string {
  return COUNTRY_NAMES[code.toUpperCase()] ?? code.toUpperCase();
}

/** "United Kingdom" — for labels and provider location names. */
export function countryLabel(code: string): string {
  return countryName(code).replace(/^the /, '');
}

/** One-line location for dashboards: "Austin, TX · US" or "United Kingdom". */
export function locationLine(subject: { city: string | null; region: string | null; country: string }): string {
  const local = [subject.city, subject.region].filter(Boolean).join(', ');
  return local ? `${local} · ${subject.country}` : countryLabel(subject.country);
}

/** "Austin, TX" for local businesses, "the United Kingdom" for everyone else. */
export function placeLabel(subject: Pick<BusinessSubject, 'city' | 'region' | 'country' | 'isLocal'>): string {
  if (subject.isLocal && subject.city) {
    return subject.region ? `${subject.city}, ${subject.region}` : subject.city;
  }
  return countryName(subject.country);
}

/** BCP 47 locale for provider calls, e.g. "en-GB". */
export function localeOf(subject: Pick<BusinessSubject, 'language' | 'country'>): string {
  return `${subject.language || 'en'}-${(subject.country || 'US').toUpperCase()}`;
}

type WorkspaceLike = {
  name: string;
  domain: string;
  brandNames?: string[];
  country: string;
  region: string | null;
  city: string | null;
  language: string;
  isLocalBusiness: boolean;
  industry?: { name: string } | null;
};

export function subjectFromWorkspace(workspace: WorkspaceLike): BusinessSubject {
  return {
    name: workspace.brandNames?.[0] ?? workspace.name,
    domain: workspace.domain,
    industry: (workspace.industry?.name ?? 'business').toLowerCase(),
    country: workspace.country,
    region: workspace.region,
    city: workspace.city,
    language: workspace.language,
    isLocal: workspace.isLocalBusiness,
  };
}

type LeadLike = {
  businessName: string;
  domain: string;
  country: string;
  region: string | null;
  city: string | null;
  language: string;
  industry?: { name: string; isLocal: boolean } | null;
};

export function subjectFromLead(lead: LeadLike): BusinessSubject {
  return {
    name: lead.businessName,
    domain: lead.domain,
    industry: (lead.industry?.name ?? 'business').toLowerCase(),
    country: lead.country,
    region: lead.region,
    city: lead.city,
    language: lead.language,
    isLocal: Boolean(lead.industry?.isLocal && lead.city),
  };
}
