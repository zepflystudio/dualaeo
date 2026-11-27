import { cache } from 'react';
import { prisma } from '@/lib/db';
import type { SiteSettingModel } from '@/generated/prisma/models';

export type SiteSettings = Omit<SiteSettingModel, 'updatedAt' | 'flags' | 'branding'> & {
  flags: SiteFlags;
  branding: Branding;
};

/** Image paths, all editable in Super Admin → Settings → Branding. */
export type Branding = {
  logo: string;
  logoMark: string;
  hero: string;
  report: string;
  ogImage: string;
};

export const BRANDING_DEFAULTS: Branding = {
  logo: '/brand/logo.svg',
  logoMark: '/brand/mark.svg',
  hero: '/images/dashboard.png',
  report: '/images/report.png',
  ogImage: '',
};

function readBranding(value: unknown): Branding {
  const record = value && typeof value === 'object' ? (value as Partial<Branding>) : {};
  return {
    logo: record.logo || BRANDING_DEFAULTS.logo,
    logoMark: record.logoMark || BRANDING_DEFAULTS.logoMark,
    hero: record.hero || BRANDING_DEFAULTS.hero,
    report: record.report || BRANDING_DEFAULTS.report,
    ogImage: record.ogImage ?? BRANDING_DEFAULTS.ogImage,
  };
}

export type SiteFlags = {
  freeCheck: boolean;
  stripe: boolean;
  /** Platform kill switch for automatic approval and publishing (spec 20). */
  autopilot: boolean;
  tools: Record<string, boolean>;
};

/** The column defaults, used before the row exists and when the build has no database. */
/** The company behind the brand. Admin can override it in Settings. */
export const LEGAL_ENTITY = 'BrandStudio360';

/** Its registered office, printed wherever an address is owed. */
export const REGISTERED_OFFICE = '[registered address: set it in Admin → Settings]';

export const SITE_DEFAULTS: SiteSettings = {
  id: 'default',
  brandName: 'BrandStudio360',
  logoUrl: null,
  primaryDomain: 'brandstudio360.com',
  legalEntity: LEGAL_ENTITY,
  address: REGISTERED_OFFICE,
  taxId: '',
  invoiceNote: '',
  supportEmail: 'support@brandstudio360.com',
  bookingUrl: '',
  governingLaw: '',
  timezone: 'Asia/Kolkata',
  launchDate: null,
  defaultAuthorId: null,
  flags: { freeCheck: true, stripe: false, autopilot: true, tools: {} },
  branding: BRANDING_DEFAULTS,
};

function readFlags(value: unknown): SiteFlags {
  const record = value && typeof value === 'object' ? (value as Partial<SiteFlags>) : {};
  return {
    freeCheck: record.freeCheck ?? SITE_DEFAULTS.flags.freeCheck,
    stripe: record.stripe ?? SITE_DEFAULTS.flags.stripe,
    autopilot: record.autopilot ?? SITE_DEFAULTS.flags.autopilot,
    tools: record.tools && typeof record.tools === 'object' ? record.tools : {},
  };
}

let memo: { value: SiteSettings; at: number } | undefined;
const TTL_MS = 60_000;

async function load(): Promise<SiteSettings> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  // Every page renders the header and footer from this row. A database that is
  // unreachable, or a column a migration has not added yet, must degrade to the
  // defaults rather than take the whole site down with a 500.
  const row = await prisma.siteSetting.findUnique({ where: { id: 'default' } }).catch((error: unknown) => {
    console.error('[site-settings] falling back to defaults', error);
    return null;
  });
  const value: SiteSettings = row
    ? {
        ...row,
        // One source for the company name, so nothing renders "X is run by X".
        legalEntity: row.legalEntity || LEGAL_ENTITY,
        address: row.address || REGISTERED_OFFICE,
        flags: readFlags(row.flags),
        branding: readBranding(row.branding),
      }
    : SITE_DEFAULTS;
  memo = { value, at: Date.now() };
  return value;
}

/** Brand, company and launch settings (one row, edited in /admin/settings). */
export const getSiteSettings = cache(load);

export async function updateSiteSettings(
  data: Partial<Omit<SiteSettings, 'id' | 'flags' | 'branding'>> & {
    flags?: SiteFlags;
    branding?: Branding;
  },
): Promise<SiteSettings> {
  const row = await prisma.siteSetting.upsert({
    where: { id: 'default' },
    create: { id: 'default', ...data },
    update: data,
  });
  memo = undefined;
  return { ...row, flags: readFlags(row.flags), branding: readBranding(row.branding) };
}

/** Absolute URL on the primary domain, for canonicals and sitemaps. */
export function canonicalUrl(settings: Pick<SiteSettings, 'primaryDomain'>, path = '/'): string {
  const domain = settings.primaryDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return `https://${domain}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Test hook. */
export function clearSiteSettingsCache(): void {
  memo = undefined;
}
