import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getProviderConfig } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { getSessionUser, defaultHomeFor } from '@/lib/session';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(defaultHomeFor(user.role));

  const { next } = await searchParams;
  const google = await getProviderConfig('google_oauth').catch(() => ({}) as Record<string, string>);
  const googleEnabled = Boolean(google.clientId && google.clientSecret);
  const site = await getSiteSettings();

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-muted-foreground mb-6 block text-sm hover:underline">
          ← {site.brandName}
        </Link>
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Sign in</h1>
        <Card>
          <CardHeader>
            <CardTitle>Sign in to {site.brandName}</CardTitle>
            <CardDescription>
              We email you a link — no password to remember or lose.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm googleEnabled={googleEnabled} next={next ?? null} />
          </CardContent>
        </Card>
        <p className="text-muted-foreground mt-6 text-center text-xs">
          By signing in you agree to our{' '}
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
