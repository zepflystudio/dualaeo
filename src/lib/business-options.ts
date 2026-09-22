import { countryLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { countryFromHeaders } from '@/lib/markets';

export type IndustryOption = { slug: string; name: string; isLocal: boolean };
export type CountryOption = { code: string; name: string };

/**
 * Industry and country pickers for the free check and checkout. Both lists come
 * from the database; the visitor's country is preselected when it is a launch market.
 */
export async function businessFormOptions(headers: Pick<Headers, 'get'>): Promise<{
  industries: IndustryOption[];
  countries: CountryOption[];
  defaultCountry: string;
}> {
  const [industries, markets] = await Promise.all([
    prisma.industry.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { slug: true, name: true, isLocal: true },
    }),
    prisma.market.findMany({
      where: { enabled: true },
      orderBy: { sortOrder: 'asc' },
      select: { code: true },
    }),
  ]);

  const countries = markets.map((market) => ({ code: market.code, name: countryLabel(market.code) }));
  const visitor = countryFromHeaders(headers);
  const defaultCountry =
    visitor && countries.some((country) => country.code === visitor) ? visitor : (countries[0]?.code ?? 'US');

  return { industries, countries, defaultCountry };
}
