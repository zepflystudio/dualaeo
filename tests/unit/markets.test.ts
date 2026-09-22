import { describe, expect, it } from 'vitest';
import { countryFromHeaders, currencyForCountry, resolveCurrency, toCurrency } from '@/lib/markets';

const MARKETS = [
  { code: 'US', currency: 'USD', enabled: true },
  { code: 'GB', currency: 'GBP', enabled: true },
  { code: 'CA', currency: 'CAD', enabled: true },
  { code: 'AU', currency: 'AUD', enabled: true },
  { code: 'IE', currency: 'EUR', enabled: false },
  { code: 'AE', currency: 'AED', enabled: false },
  { code: 'NZ', currency: 'NZD', enabled: false },
  { code: 'IN', currency: 'INR', enabled: false },
];

const headers = (values: Record<string, string>) => new Headers(values);

describe('visitor country', () => {
  it('prefers CDN geo headers', () => {
    expect(countryFromHeaders(headers({ 'cf-ipcountry': 'gb', 'accept-language': 'en-US' }))).toBe('GB');
    expect(countryFromHeaders(headers({ 'x-vercel-ip-country': 'AU' }))).toBe('AU');
  });

  it('ignores Cloudflare unknown and Tor codes, then falls back to Accept-Language', () => {
    expect(countryFromHeaders(headers({ 'cf-ipcountry': 'XX', 'accept-language': 'en-CA,en;q=0.8' }))).toBe('CA');
    expect(countryFromHeaders(headers({ 'cf-ipcountry': 'T1' }))).toBeNull();
  });

  it('returns null when nothing names a region', () => {
    expect(countryFromHeaders(headers({ 'accept-language': 'en,fr;q=0.5' }))).toBeNull();
    expect(countryFromHeaders(headers({}))).toBeNull();
  });
});

describe('visitor currency', () => {
  it('uses the enabled market currency', () => {
    expect(currencyForCountry('GB', MARKETS)).toBe('GBP');
    expect(currencyForCountry('CA', MARKETS)).toBe('CAD');
    expect(currencyForCountry('AU', MARKETS)).toBe('AUD');
    expect(currencyForCountry('US', MARKETS)).toBe('USD');
  });

  it('shows USD to disabled markets, India included, and to unknown countries', () => {
    expect(currencyForCountry('IN', MARKETS)).toBe('USD');
    expect(currencyForCountry('IE', MARKETS)).toBe('USD');
    expect(currencyForCountry('DE', MARKETS)).toBe('USD');
    expect(currencyForCountry(null, MARKETS)).toBe('USD');
  });

  it('never offers a currency we do not price in', () => {
    const nz = [{ code: 'NZ', currency: 'NZD', enabled: true }];
    expect(currencyForCountry('NZ', nz)).toBe('USD');
    expect(toCurrency('INR')).toBeNull();
    expect(toCurrency('eur')).toBe('EUR');
  });

  it('lets the switcher cookie win over detection', () => {
    expect(resolveCurrency({ headers: headers({ 'cf-ipcountry': 'GB' }), cookie: 'AED', markets: MARKETS })).toBe('AED');
    expect(resolveCurrency({ headers: headers({ 'cf-ipcountry': 'GB' }), cookie: 'INR', markets: MARKETS })).toBe('GBP');
    expect(resolveCurrency({ headers: headers({ 'cf-ipcountry': 'IN' }), markets: MARKETS })).toBe('USD');
  });
});
