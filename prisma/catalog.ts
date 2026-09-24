/**
 * Default catalogue (spec 13.1, 13.5, 03). The seed writes it once; after that
 * everything here is edited in Super Admin and the app reads only the database.
 */
import type {
  BillingInterval,
  FeatureKind,
  MarketPhase,
  PlanGroup,
  PlanKind,
} from '../src/generated/prisma/enums';

export type FeatureSeed = {
  key: string;
  name: string;
  kind: FeatureKind;
  unit?: string;
  group: 'Tracking' | 'Fixes' | 'Done-for-you' | 'Reports' | 'Team' | 'Support';
  metered?: boolean;
  description?: string;
  deliveryMetric?: string;
};

export const FEATURES: FeatureSeed[] = [
  { key: 'tracked_prompts', name: 'Tracked buyer questions', kind: 'LIMIT', unit: 'prompts', group: 'Tracking' },
  { key: 'engines', name: 'AI engines', kind: 'LIMIT', unit: 'engines', group: 'Tracking' },
  { key: 'scan_frequency', name: 'Scan frequency', kind: 'TEXT', group: 'Tracking', deliveryMetric: 'scans_completed' },
  { key: 'on_demand_rescans', name: 'On-demand rescans', kind: 'LIMIT', unit: 'per month', group: 'Tracking', metered: true },
  { key: 'competitors_tracked', name: 'Competitors tracked', kind: 'LIMIT', unit: 'competitors', group: 'Tracking' },
  { key: 'locations', name: 'Locations', kind: 'LIMIT', unit: 'locations', group: 'Tracking' },
  { key: 'site_audit', name: 'Site AI-readiness audit', kind: 'BOOLEAN', group: 'Fixes' },
  { key: 'fix_plan', name: 'Prioritised fix plan', kind: 'BOOLEAN', group: 'Fixes' },
  {
    key: 'ai_fix_drafts',
    name: 'AI fix drafts (schema, FAQ, llms.txt)',
    kind: 'LIMIT',
    unit: 'per month',
    group: 'Fixes',
    metered: true,
    deliveryMetric: 'fix_drafts_created',
  },
  { key: 'wordpress_publish', name: 'One-click WordPress publishing', kind: 'BOOLEAN', group: 'Fixes' },
  { key: 'done_for_you', name: 'We implement the fixes', kind: 'BOOLEAN', group: 'Done-for-you' },
  {
    key: 'content_pieces',
    name: 'Content pieces',
    kind: 'LIMIT',
    unit: 'per month',
    group: 'Done-for-you',
    metered: true,
    deliveryMetric: 'content_published',
  },
  {
    key: 'gbp_posts',
    name: 'Google Business Profile posts',
    kind: 'LIMIT',
    unit: 'per month',
    group: 'Done-for-you',
    metered: true,
    description: 'Local businesses only.',
    deliveryMetric: 'gbp_posts_published',
  },
  {
    key: 'offsite_tasks',
    name: 'Off-site tasks (listings, citations)',
    kind: 'LIMIT',
    unit: 'per month',
    group: 'Done-for-you',
    metered: true,
    deliveryMetric: 'offsite_tasks_done',
  },
  { key: 'weekly_brief_email', name: 'Monday brief email', kind: 'BOOLEAN', group: 'Reports', deliveryMetric: 'briefs_sent' },
  { key: 'monthly_report_pdf', name: 'Monthly report (PDF)', kind: 'BOOLEAN', group: 'Reports', deliveryMetric: 'monthly_reports_sent' },
  { key: 'audit_report_pdf', name: 'Audit report (PDF)', kind: 'BOOLEAN', group: 'Reports' },
  { key: 'team_seats', name: 'Team seats', kind: 'LIMIT', unit: 'seats', group: 'Team' },
  { key: 'dedicated_manager', name: 'Dedicated account manager', kind: 'BOOLEAN', group: 'Team' },
  { key: 'priority_support', name: 'Priority support', kind: 'BOOLEAN', group: 'Support' },
];

/** A cell of the plan × feature matrix: true/false for BOOLEAN, number or null (unlimited) for LIMIT, string for TEXT. */
export type Cell = boolean | number | null | string;

export type PlanSeed = {
  key: string;
  name: string;
  tagline: string;
  description: string;
  kind: PlanKind;
  group: PlanGroup;
  badge?: string;
  isPublic: boolean;
  ctaLabel: string;
  selfServe: boolean;
  bookCall: boolean;
  annualEnabled: boolean;
  sortOrder: number;
  /** USD base price; monthly for RECURRING, one-off for ONE_TIME. */
  usd: number;
  /** Features left out are not included. `false` means included in the matrix but switched off. */
  features: Record<string, Cell>;
};

export const PLANS: PlanSeed[] = [
  {
    key: 'free',
    name: 'Free AI Visibility Check',
    tagline: 'See where you stand today',
    description: '3 buyer questions across 3 AI engines, a visibility score, competitor names and a site AI-readiness audit.',
    kind: 'FREE',
    group: 'FREE',
    isPublic: false,
    ctaLabel: 'Run the free check',
    selfServe: true,
    bookCall: false,
    annualEnabled: false,
    sortOrder: 0,
    usd: 0,
    features: { tracked_prompts: 3, engines: 3, scan_frequency: 'One-time', site_audit: true, fix_plan: false },
  },
  {
    key: 'starter',
    name: 'Starter',
    tagline: 'Weekly tracking and fix suggestions you apply yourself',
    description: 'For small businesses that want to know where they stand each week and do the work themselves.',
    kind: 'RECURRING',
    group: 'DIY',
    isPublic: true,
    ctaLabel: 'Start now',
    selfServe: true,
    bookCall: false,
    annualEnabled: true,
    sortOrder: 1,
    usd: 99,
    features: {
      tracked_prompts: 25,
      engines: 3,
      scan_frequency: 'Weekly',
      on_demand_rescans: false,
      competitors_tracked: 3,
      locations: 1,
      site_audit: true,
      fix_plan: true,
      ai_fix_drafts: 5,
      weekly_brief_email: true,
      team_seats: 1,
    },
  },
  {
    key: 'pro',
    name: 'Pro',
    tagline: 'More questions, all five engines, AI-drafted fixes',
    description: 'For marketers who want weekly tracking across every engine and drafts they can publish in a click.',
    kind: 'RECURRING',
    group: 'DIY',
    badge: 'Most popular',
    isPublic: true,
    ctaLabel: 'Start now',
    selfServe: true,
    bookCall: false,
    annualEnabled: true,
    sortOrder: 2,
    usd: 499,
    features: {
      tracked_prompts: 100,
      engines: 5,
      scan_frequency: 'Weekly',
      on_demand_rescans: 2,
      competitors_tracked: 10,
      locations: 1,
      site_audit: true,
      fix_plan: true,
      ai_fix_drafts: 30,
      wordpress_publish: true,
      weekly_brief_email: true,
      monthly_report_pdf: true,
      team_seats: 3,
      priority_support: true,
    },
  },
  {
    key: 'audit',
    name: 'Full Audit',
    tagline: 'One deep audit and a 90-day plan',
    description: '50 buyer questions across 5 engines, competitor gaps with cited sources, and a 90-day fix plan (PDF and dashboard).',
    kind: 'ONE_TIME',
    group: 'AUDIT',
    isPublic: false,
    ctaLabel: 'Buy the audit',
    selfServe: true,
    bookCall: false,
    annualEnabled: false,
    sortOrder: 3,
    usd: 297,
    features: {
      tracked_prompts: 50,
      engines: 5,
      scan_frequency: 'One-time',
      competitors_tracked: 10,
      locations: 1,
      site_audit: true,
      fix_plan: '90-day',
      audit_report_pdf: true,
      team_seats: 1,
    },
  },
  {
    key: 'growth',
    name: 'Growth',
    tagline: 'We do the work for you',
    description: 'Weekly tracking, schema, FAQ and llms.txt done for you, 4 content pieces a month, GBP posts and a monthly report.',
    kind: 'RECURRING',
    group: 'DONE_FOR_YOU',
    isPublic: true,
    ctaLabel: 'Start now',
    selfServe: true,
    bookCall: true,
    annualEnabled: true,
    sortOrder: 3,
    usd: 999,
    features: {
      tracked_prompts: 100,
      engines: 5,
      scan_frequency: 'Weekly',
      on_demand_rescans: 4,
      competitors_tracked: 10,
      locations: 1,
      site_audit: true,
      fix_plan: true,
      ai_fix_drafts: null,
      wordpress_publish: true,
      done_for_you: true,
      content_pieces: 4,
      gbp_posts: 4,
      weekly_brief_email: true,
      monthly_report_pdf: true,
      team_seats: 5,
      dedicated_manager: true,
      priority_support: true,
    },
  },
  {
    key: 'dominate',
    name: 'Dominate',
    tagline: 'Growth plus off-site work and more locations',
    description: 'Everything in Growth, plus off-site tasks, 3 locations and 8 content pieces a month.',
    kind: 'RECURRING',
    group: 'DONE_FOR_YOU',
    isPublic: false,
    ctaLabel: 'Start now',
    selfServe: true,
    bookCall: true,
    annualEnabled: true,
    sortOrder: 5,
    usd: 1997,
    features: {
      tracked_prompts: 250,
      engines: 5,
      scan_frequency: 'Weekly',
      on_demand_rescans: 8,
      competitors_tracked: 25,
      locations: 3,
      site_audit: true,
      fix_plan: true,
      ai_fix_drafts: null,
      wordpress_publish: true,
      done_for_you: true,
      content_pieces: 8,
      gbp_posts: 12,
      offsite_tasks: 10,
      weekly_brief_email: true,
      monthly_report_pdf: true,
      team_seats: 10,
      dedicated_manager: true,
      priority_support: true,
    },
  },
];

/** Seed prices per currency (spec 13.5). USD comes from PlanSeed.usd. */
export const LOCAL_PRICES: Record<string, Record<string, number>> = {
  GBP: { starter: 79, pro: 399, audit: 239, growth: 799, dominate: 1599 },
  CAD: { starter: 139, pro: 699, audit: 399, growth: 1399, dominate: 2699 },
  AUD: { starter: 149, pro: 749, audit: 449, growth: 1499, dominate: 2999 },
  EUR: { starter: 89, pro: 459, audit: 279, growth: 919, dominate: 1849 },
  AED: { starter: 365, pro: 1835, audit: 1099, growth: 3669, dominate: 7339 },
};

/** Annual price = 10 × monthly (2 months free). */
export const ANNUAL_MULTIPLIER = 10;

export type PriceSeed = { planKey: string; currency: string; interval: BillingInterval; amount: number };

export function priceSeeds(): PriceSeed[] {
  const out: PriceSeed[] = [];
  for (const plan of PLANS) {
    if (plan.kind === 'FREE') continue;
    const amounts: Record<string, number> = { USD: plan.usd };
    for (const [currency, table] of Object.entries(LOCAL_PRICES)) amounts[currency] = table[plan.key];
    for (const [currency, amount] of Object.entries(amounts)) {
      if (plan.kind === 'ONE_TIME') {
        out.push({ planKey: plan.key, currency, interval: 'ONCE', amount });
      } else {
        out.push({ planKey: plan.key, currency, interval: 'MONTH', amount });
        if (plan.annualEnabled) {
          out.push({ planKey: plan.key, currency, interval: 'YEAR', amount: amount * ANNUAL_MULTIPLIER });
        }
      }
    }
  }
  return out;
}

export type MarketSeed = {
  code: string;
  slug: string;
  name: string;
  currency: string;
  enabled: boolean;
  phase: MarketPhase;
  sortOrder: number;
  cities: { slug: string; name: string; region: string }[];
};

export const MARKETS: MarketSeed[] = [
  {
    code: 'US',
    slug: 'united-states',
    name: 'United States',
    currency: 'USD',
    enabled: true,
    phase: 'PHASE_1',
    sortOrder: 1,
    // The 20 largest metro areas.
    cities: [
      ['new-york', 'New York', 'NY'],
      ['los-angeles', 'Los Angeles', 'CA'],
      ['chicago', 'Chicago', 'IL'],
      ['dallas', 'Dallas', 'TX'],
      ['houston', 'Houston', 'TX'],
      ['atlanta', 'Atlanta', 'GA'],
      ['washington-dc', 'Washington', 'DC'],
      ['philadelphia', 'Philadelphia', 'PA'],
      ['miami', 'Miami', 'FL'],
      ['phoenix', 'Phoenix', 'AZ'],
      ['boston', 'Boston', 'MA'],
      ['riverside', 'Riverside', 'CA'],
      ['san-francisco', 'San Francisco', 'CA'],
      ['detroit', 'Detroit', 'MI'],
      ['seattle', 'Seattle', 'WA'],
      ['minneapolis', 'Minneapolis', 'MN'],
      ['tampa', 'Tampa', 'FL'],
      ['san-diego', 'San Diego', 'CA'],
      ['denver', 'Denver', 'CO'],
      ['orlando', 'Orlando', 'FL'],
    ].map(([slug, name, region]) => ({ slug, name, region })),
  },
  {
    code: 'GB',
    slug: 'united-kingdom',
    name: 'United Kingdom',
    currency: 'GBP',
    enabled: true,
    phase: 'PHASE_1',
    sortOrder: 2,
    cities: [
      { slug: 'london', name: 'London', region: 'England' },
      { slug: 'manchester', name: 'Manchester', region: 'England' },
      { slug: 'birmingham', name: 'Birmingham', region: 'England' },
    ],
  },
  {
    code: 'CA',
    slug: 'canada',
    name: 'Canada',
    currency: 'CAD',
    enabled: true,
    phase: 'PHASE_1',
    sortOrder: 3,
    cities: [
      { slug: 'toronto', name: 'Toronto', region: 'ON' },
      { slug: 'vancouver', name: 'Vancouver', region: 'BC' },
      { slug: 'calgary', name: 'Calgary', region: 'AB' },
    ],
  },
  {
    code: 'AU',
    slug: 'australia',
    name: 'Australia',
    currency: 'AUD',
    enabled: true,
    phase: 'PHASE_1',
    sortOrder: 4,
    cities: [
      { slug: 'sydney', name: 'Sydney', region: 'NSW' },
      { slug: 'melbourne', name: 'Melbourne', region: 'VIC' },
      { slug: 'brisbane', name: 'Brisbane', region: 'QLD' },
    ],
  },
  { code: 'NZ', slug: 'new-zealand', name: 'New Zealand', currency: 'NZD', enabled: false, phase: 'PHASE_2', sortOrder: 5, cities: [] },
  { code: 'IE', slug: 'ireland', name: 'Ireland', currency: 'EUR', enabled: false, phase: 'PHASE_2', sortOrder: 6, cities: [] },
  { code: 'AE', slug: 'united-arab-emirates', name: 'United Arab Emirates', currency: 'AED', enabled: false, phase: 'PHASE_2', sortOrder: 7, cities: [] },
  { code: 'SG', slug: 'singapore', name: 'Singapore', currency: 'SGD', enabled: false, phase: 'PHASE_2', sortOrder: 8, cities: [] },
  { code: 'IN', slug: 'india', name: 'India', currency: 'INR', enabled: false, phase: 'OFF', sortOrder: 9, cities: [] },
];

/**
 * Buyer-question templates per kind of business. `{term}` is replaced at seed
 * time with the industry's own wording, so what lands in the database reads
 * naturally and stays editable per industry. `{place}` is filled at scan time.
 */
const TEMPLATE_GROUPS = {
  local: [
    'best {term} in {place}',
    'who should I call for an emergency {term} in {place}',
    'top rated {term} near me in {place}',
    'affordable {term} in {place}',
    '{term} with the best reviews in {place}',
    'licensed and insured {term} in {place}',
    'how much does a {term} charge in {place}',
    'who do people recommend as a {term} in {place}',
  ],
  health: [
    'best {term} in {place}',
    '{term} accepting new patients in {place}',
    'which {term} has the best reviews in {place}',
    'affordable {term} near {place}',
    'most trusted {term} in {place}',
    'best {term} for families in {place}',
    'how do I choose a good {term} in {place}',
    'who do people recommend as a {term} in {place}',
  ],
  professional: [
    'best {term} in {place}',
    'how do I choose a {term} in {place}',
    'top rated {term} for small businesses in {place}',
    'which {term} has the best reviews in {place}',
    'affordable {term} in {place}',
    'who do people recommend as a {term} in {place}',
    'what should I ask a {term} before hiring one',
    'most trusted {term} in {place}',
  ],
  b2b: [
    'best {term} in {place}',
    'top {term} for small and mid-sized businesses',
    'which {term} should I hire in {place}',
    'most recommended {term} for startups',
    '{term} with the best client reviews',
    'how do I compare {term} options in {place}',
    'who are the leading {term} in {place}',
    'what does a good {term} cost in {place}',
  ],
  software: [
    'best {term} for small businesses',
    'top {term} in {place}',
    'which {term} is easiest to set up',
    'most recommended {term} for startups',
    'affordable {term} with good support',
    'what are the alternatives to the popular {term}',
    'which {term} do experts recommend',
    '{term} with the best reviews',
  ],
  commerce: [
    'best {term} in {place}',
    'where can I buy from a trusted {term} in {place}',
    'which {term} has fast shipping in {place}',
    'most recommended {term} online',
    '{term} with the best customer reviews',
    'affordable {term} with good returns policy',
    'who is the most reliable {term} in {place}',
    'top rated {term} for gifts in {place}',
  ],
  hospitality: [
    'best {term} in {place}',
    'top rated {term} near me in {place}',
    'where should I go for a good {term} in {place}',
    'affordable {term} in {place}',
    '{term} with the best reviews in {place}',
    'most popular {term} in {place} right now',
    'family friendly {term} in {place}',
    'who do locals recommend as a {term} in {place}',
  ],
} as const;

export type IndustrySeed = {
  slug: string;
  name: string;
  /** How a buyer would name the business in a question ("dentist", "SaaS tool"). */
  term: string;
  templates: keyof typeof TEMPLATE_GROUPS;
  isLocal: boolean;
  schemaTypes: string[];
};

export const INDUSTRIES: IndustrySeed[] = [
  { slug: 'it-services', name: 'IT services', term: 'IT services company', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'saas', name: 'SaaS', term: 'SaaS tool', templates: 'software', isLocal: false, schemaTypes: ['SoftwareApplication', 'Organization'] },
  { slug: 'software-development', name: 'Software development', term: 'software development company', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'cybersecurity', name: 'Cybersecurity', term: 'cybersecurity firm', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'marketing-agency', name: 'Marketing agency', term: 'marketing agency', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'web-design', name: 'Web design', term: 'web design agency', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'consulting', name: 'Consulting', term: 'business consultant', templates: 'b2b', isLocal: false, schemaTypes: ['ProfessionalService', 'Organization'] },
  { slug: 'recruitment', name: 'Recruitment', term: 'recruitment agency', templates: 'b2b', isLocal: false, schemaTypes: ['EmploymentAgency', 'Organization'] },
  { slug: 'manufacturing', name: 'Manufacturing', term: 'manufacturer', templates: 'b2b', isLocal: false, schemaTypes: ['Organization'] },
  { slug: 'logistics', name: 'Logistics', term: 'logistics company', templates: 'b2b', isLocal: false, schemaTypes: ['Organization'] },
  { slug: 'hospital', name: 'Hospital', term: 'hospital', templates: 'health', isLocal: true, schemaTypes: ['Hospital', 'MedicalOrganization'] },
  { slug: 'clinic', name: 'Clinic', term: 'medical clinic', templates: 'health', isLocal: true, schemaTypes: ['MedicalClinic', 'MedicalBusiness'] },
  { slug: 'doctor', name: 'Doctor', term: 'doctor', templates: 'health', isLocal: true, schemaTypes: ['Physician', 'MedicalBusiness'] },
  { slug: 'dentist', name: 'Dentist', term: 'dentist', templates: 'health', isLocal: true, schemaTypes: ['Dentist', 'MedicalBusiness'] },
  { slug: 'orthodontist', name: 'Orthodontist', term: 'orthodontist', templates: 'health', isLocal: true, schemaTypes: ['Dentist', 'MedicalBusiness'] },
  { slug: 'dermatologist', name: 'Dermatologist', term: 'dermatologist', templates: 'health', isLocal: true, schemaTypes: ['Physician', 'MedicalBusiness'] },
  { slug: 'med-spa', name: 'Med spa', term: 'med spa', templates: 'health', isLocal: true, schemaTypes: ['MedicalBusiness', 'HealthAndBeautyBusiness'] },
  { slug: 'plastic-surgeon', name: 'Plastic surgeon', term: 'plastic surgeon', templates: 'health', isLocal: true, schemaTypes: ['Physician', 'MedicalBusiness'] },
  { slug: 'physiotherapy', name: 'Physiotherapy', term: 'physiotherapist', templates: 'health', isLocal: true, schemaTypes: ['MedicalBusiness'] },
  { slug: 'chiropractor', name: 'Chiropractor', term: 'chiropractor', templates: 'health', isLocal: true, schemaTypes: ['MedicalBusiness'] },
  { slug: 'therapist', name: 'Therapist', term: 'therapist', templates: 'health', isLocal: true, schemaTypes: ['MedicalBusiness'] },
  { slug: 'veterinary', name: 'Veterinary', term: 'vet', templates: 'health', isLocal: true, schemaTypes: ['VeterinaryCare'] },
  { slug: 'law-firm', name: 'Law firm', term: 'lawyer', templates: 'professional', isLocal: true, schemaTypes: ['LegalService', 'Attorney'] },
  { slug: 'accountant', name: 'Accountant', term: 'accountant', templates: 'professional', isLocal: true, schemaTypes: ['AccountingService'] },
  { slug: 'financial-advisor', name: 'Financial advisor', term: 'financial advisor', templates: 'professional', isLocal: true, schemaTypes: ['FinancialService'] },
  { slug: 'insurance-agency', name: 'Insurance agency', term: 'insurance agent', templates: 'professional', isLocal: true, schemaTypes: ['InsuranceAgency'] },
  { slug: 'real-estate', name: 'Real estate', term: 'real estate agent', templates: 'professional', isLocal: true, schemaTypes: ['RealEstateAgent'] },
  { slug: 'mortgage-broker', name: 'Mortgage broker', term: 'mortgage broker', templates: 'professional', isLocal: true, schemaTypes: ['FinancialService'] },
  { slug: 'architect', name: 'Architect', term: 'architect', templates: 'professional', isLocal: true, schemaTypes: ['ProfessionalService'] },
  { slug: 'education', name: 'Education and coaching', term: 'coaching institute', templates: 'professional', isLocal: true, schemaTypes: ['EducationalOrganization'] },
  { slug: 'online-courses', name: 'Online courses', term: 'online course', templates: 'software', isLocal: false, schemaTypes: ['Course', 'EducationalOrganization'] },
  { slug: 'ecommerce', name: 'E-commerce', term: 'online store', templates: 'commerce', isLocal: false, schemaTypes: ['OnlineStore', 'Organization'] },
  { slug: 'retail-store', name: 'Retail store', term: 'store', templates: 'commerce', isLocal: true, schemaTypes: ['Store'] },
  { slug: 'restaurant', name: 'Restaurant', term: 'restaurant', templates: 'hospitality', isLocal: true, schemaTypes: ['Restaurant'] },
  { slug: 'cafe', name: 'Cafe', term: 'cafe', templates: 'hospitality', isLocal: true, schemaTypes: ['CafeOrCoffeeShop'] },
  { slug: 'hotel', name: 'Hotel', term: 'hotel', templates: 'hospitality', isLocal: true, schemaTypes: ['Hotel', 'LodgingBusiness'] },
  { slug: 'travel-agency', name: 'Travel agency', term: 'travel agency', templates: 'professional', isLocal: true, schemaTypes: ['TravelAgency'] },
  { slug: 'roofing', name: 'Roofing', term: 'roofing company', templates: 'local', isLocal: true, schemaTypes: ['RoofingContractor', 'HomeAndConstructionBusiness'] },
  { slug: 'hvac', name: 'HVAC', term: 'HVAC company', templates: 'local', isLocal: true, schemaTypes: ['HVACBusiness', 'HomeAndConstructionBusiness'] },
  { slug: 'plumbing', name: 'Plumbing', term: 'plumber', templates: 'local', isLocal: true, schemaTypes: ['Plumber', 'HomeAndConstructionBusiness'] },
  { slug: 'electrical', name: 'Electrical', term: 'electrician', templates: 'local', isLocal: true, schemaTypes: ['Electrician', 'HomeAndConstructionBusiness'] },
  { slug: 'landscaping', name: 'Landscaping', term: 'landscaper', templates: 'local', isLocal: true, schemaTypes: ['HomeAndConstructionBusiness'] },
  { slug: 'cleaning', name: 'Cleaning', term: 'cleaning service', templates: 'local', isLocal: true, schemaTypes: ['HomeAndConstructionBusiness'] },
  { slug: 'pest-control', name: 'Pest control', term: 'pest control company', templates: 'local', isLocal: true, schemaTypes: ['HomeAndConstructionBusiness'] },
  { slug: 'moving', name: 'Moving', term: 'moving company', templates: 'local', isLocal: true, schemaTypes: ['MovingCompany'] },
  { slug: 'general-contractor', name: 'General contractor', term: 'general contractor', templates: 'local', isLocal: true, schemaTypes: ['GeneralContractor', 'HomeAndConstructionBusiness'] },
  { slug: 'auto-repair', name: 'Auto repair', term: 'auto repair shop', templates: 'local', isLocal: true, schemaTypes: ['AutoRepair'] },
  { slug: 'salon', name: 'Salon', term: 'hair salon', templates: 'hospitality', isLocal: true, schemaTypes: ['HairSalon', 'BeautySalon'] },
  { slug: 'gym', name: 'Gym', term: 'gym', templates: 'hospitality', isLocal: true, schemaTypes: ['ExerciseGym', 'SportsActivityLocation'] },
];

export function industryTemplates(industry: IndustrySeed): string[] {
  return TEMPLATE_GROUPS[industry.templates].map((template) => template.replaceAll('{term}', industry.term));
}
