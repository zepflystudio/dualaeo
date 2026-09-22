import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/** Old links used `/checkout?plan=growth`; the canonical form is `/checkout/growth`. */
export default async function LegacyCheckout({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { plan, ...rest } = await searchParams;
  const query = new URLSearchParams(
    Object.entries(rest).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  ).toString();
  redirect(`/checkout/${encodeURIComponent(plan ?? 'growth')}${query ? `?${query}` : ''}`);
}
