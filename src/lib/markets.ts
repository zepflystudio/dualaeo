import { cache } from 'react';
import { prisma } from '@/lib/db';

/** Currencies a visitor can pick in the switcher (spec 13.1). */
export const SUPPORTED_CURRENCIES = ['USD', 'GBP', 'CAD', 'AUD', 'EUR', 'AED'] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = 'USD';
export const CURRENCY_COOKIE = 'currency';

export type MarketInfo = { code: string; currency: string; enabled: boolean };

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(value.toUpperCase());
}

export function toCurrency(value: unknown): Currency | null {
  return isCurrency(value) ? (value.toUpperCase() as Currency) : null;
}

/**
 * Visitor country: CDN geo headers first (Cloudflare, Vercel), then the first
 * region in Accept-Language ("en-GB" → GB). Null when nothing tells us.
 */
export function countryFromHeaders(headers: Pick<Headers, 'get'>): string | null {
  for (const name of ['cf-ipcountry', 'x-vercel-ip-country']) {
    const value = headers.get(name)?.trim().toUpperCase();
    // Cloudflare sends XX for unknown and T1 for Tor.
    if (value && /^[A-Z]{2}$/.test(value) && value !== 'XX' && value !== 'T1') return value;
  }

  const acceptLanguage = headers.get('accept-language');
  if (!acceptLanguage) return null;
  for (const part of acceptLanguage.split(',')) {
    const tag = part.split(';')[0]?.trim();
    const region = tag?.split('-')[1];
    if (region && /^[a-z]{2}$/i.test(region)) return region.toUpperCase();
  }
  return null;
}

/**
 * The market's currency when the country is an enabled market and the currency
 * is one we price in; USD otherwise. Disabled markets (India included) see USD.
 */
export function currencyForCountry(country: string | null, markets: MarketInfo[]): Currency {
  if (!country) return DEFAULT_CURRENCY;
  const market = markets.find((row) => row.code === country.toUpperCase());
  if (!market?.enabled) return DEFAULT_CURRENCY;
  return toCurrency(market.currency) ?? DEFAULT_CURRENCY;
}

/** An explicit choice in the switcher cookie always wins over detection. */
export function resolveCurrency(input: {
  headers: Pick<Headers, 'get'>;
  cookie?: string | null;
  markets: MarketInfo[];
}): Currency {
  return toCurrency(input.cookie) ?? currencyForCountry(countryFromHeaders(input.headers), input.markets);
}

export const getMarkets = cache(async (): Promise<MarketInfo[]> =>
  prisma.market.findMany({
    orderBy: { sortOrder: 'asc' },
    select: { code: true, currency: true, enabled: true },
  }),
);

export const getEnabledMarkets = cache(async () =>
  prisma.market.findMany({
    where: { enabled: true },
    orderBy: { sortOrder: 'asc' },
    include: { cities: { where: { enabled: true }, orderBy: { priority: 'desc' } } },
  }),
);

/** For Server Components: reads the request's headers and currency cookie. */
export async function visitorCurrency(): Promise<Currency> {
  const { cookies, headers } = await import('next/headers');
  const [headerList, cookieStore, markets] = await Promise.all([headers(), cookies(), getMarkets()]);
  return resolveCurrency({
    headers: headerList,
    cookie: cookieStore.get(CURRENCY_COOKIE)?.value,
    markets,
  });
}
