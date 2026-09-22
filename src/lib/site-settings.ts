import { cache } from 'react';
import { prisma } from '@/lib/db';
import type { SiteSettingModel } from '@/generated/prisma/models';

export type SiteSettings = Omit<SiteSettingModel, 'updatedAt' | 'flags'> & {
  flags: SiteFlags;
};

export type SiteFlags = {
  freeCheck: boolean;
  stripe: boolean;
  tools: Record<string, boolean>;
};

/** The column defaults, used before the row exists and when the build has no database. */
export const SITE_DEFAULTS: SiteSettings = {
  id: 'default',
  brandName: 'RankInAISEO',
  logoUrl: null,
  primaryDomain: 'rankinaiseo.com',
  legalEntity: '',
  address: '',
  taxId: '',
  invoiceNote: '',
  supportEmail: 'support@rankinaiseo.com',
  bookingUrl: '',
  governingLaw: '',
  timezone: 'Asia/Kolkata',
  launchDate: null,
  defaultAuthorId: null,
  flags: { freeCheck: true, stripe: false, tools: {} },
};

function readFlags(value: unknown): SiteFlags {
  const record = value && typeof value === 'object' ? (value as Partial<SiteFlags>) : {};
  return {
    freeCheck: record.freeCheck ?? SITE_DEFAULTS.flags.freeCheck,
    stripe: record.stripe ?? SITE_DEFAULTS.flags.stripe,
    tools: record.tools && typeof record.tools === 'object' ? record.tools : {},
  };
}

let memo: { value: SiteSettings; at: number } | undefined;
const TTL_MS = 60_000;

async function load(): Promise<SiteSettings> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  const row = await prisma.siteSetting.findUnique({ where: { id: 'default' } });
  const value: SiteSettings = row ? { ...row, flags: readFlags(row.flags) } : SITE_DEFAULTS;
  memo = { value, at: Date.now() };
  return value;
}

/** Brand, company and launch settings (one row, edited in /admin/settings). */
export const getSiteSettings = cache(load);

export async function updateSiteSettings(
  data: Partial<Omit<SiteSettings, 'id' | 'flags'>> & { flags?: SiteFlags },
): Promise<SiteSettings> {
  const row = await prisma.siteSetting.upsert({
    where: { id: 'default' },
    create: { id: 'default', ...data },
    update: data,
  });
  memo = undefined;
  return { ...row, flags: readFlags(row.flags) };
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
