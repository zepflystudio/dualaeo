import { cookies } from 'next/headers';
import { Section } from '@/components/marketing/site-chrome';
import { CONSENT_COOKIE, readConsent } from '@/lib/analytics/consent';

export const metadata = { title: 'Cookie settings', robots: { index: false, follow: true } };

export default async function CookieSettings({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const { back } = await searchParams;
  const consent = readConsent((await cookies()).get(CONSENT_COOKIE)?.value);
  const safeBack = back && /^\/(?!\/)/.test(back) ? back : '/';

  return (
    <Section>
      <div className="mx-auto max-w-xl space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Cookie settings</h1>
        <p className="text-muted-foreground">
          Necessary cookies keep you signed in and remember this choice. Everything else is off until you turn it on.
        </p>
        <form action="/api/consent" method="post" className="space-y-4">
          <input type="hidden" name="back" value={safeBack} />
          <input type="hidden" name="choice" value="custom" />
          <label className="flex items-start gap-3 rounded-lg border p-4">
            <input type="checkbox" checked disabled className="mt-1" />
            <span>
              <span className="font-medium">Necessary</span>
              <span className="text-muted-foreground block text-sm">Sign-in, security and this setting. Always on.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border p-4">
            <input type="checkbox" name="analytics" defaultChecked={consent?.analytics ?? false} className="accent-primary mt-1" />
            <span>
              <span className="font-medium">Analytics</span>
              <span className="text-muted-foreground block text-sm">Google Analytics and PostHog, to see which pages help people.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border p-4">
            <input type="checkbox" name="ads" defaultChecked={consent?.ads ?? false} className="accent-primary mt-1" />
            <span>
              <span className="font-medium">Advertising</span>
              <span className="text-muted-foreground block text-sm">Measuring ad campaigns. We do not sell data.</span>
            </span>
          </label>
          <button type="submit" className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm">
            Save my choice
          </button>
        </form>
      </div>
    </Section>
  );
}
