import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getProviderConfig } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { getSessionUser, defaultHomeFor } from '@/lib/session';
import { prisma } from '@/lib/db';
import { countryLabel } from '@/lib/business';
import { SignupForm, type CountryOption } from './signup-form';

export const metadata = { title: 'Sign up', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Dial codes for the launch markets; the list itself comes from Market. */
const DIAL: Record<string, string> = {
  US: '+1',
  CA: '+1',
  GB: '+44',
  AU: '+61',
  IE: '+353',
  NZ: '+64',
  AE: '+971',
  SG: '+65',
  IN: '+91',
  ZA: '+27',
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(defaultHomeFor(user.role));

  const { next } = await searchParams;
  const [google, site, markets] = await Promise.all([
    getProviderConfig('google_oauth').catch(() => ({}) as Record<string, string>),
    getSiteSettings(),
    prisma.market.findMany({ where: { enabled: true }, orderBy: { sortOrder: 'asc' }, select: { code: true } }),
  ]);

  const countries: CountryOption[] = markets.map((market) => ({
    code: market.code,
    name: countryLabel(market.code),
    dial: DIAL[market.code] ?? '+1',
  }));

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="text-muted-foreground mb-6 block text-sm hover:underline">
          ← {site.brandName}
        </Link>
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Create your account</h1>
        <Card>
          <CardHeader>
            <CardTitle>Free to start</CardTitle>
            <CardDescription>See your full report and keep your score tracked.</CardDescription>
          </CardHeader>
          <CardContent>
            <SignupForm
              googleEnabled={Boolean(google.clientId && google.clientSecret)}
              countries={countries.length > 0 ? countries : [{ code: 'US', name: 'United States', dial: '+1' }]}
              next={next ?? null}
            />
          </CardContent>
        </Card>
        <p className="text-muted-foreground mt-6 text-center text-xs">
          By signing up you agree to our{' '}
          <Link href="/terms" className="underline">
            terms
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
