import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import { CONSENT_COOKIE, readConsent } from '@/lib/analytics/consent';

/** Shown to every visitor until they choose (spec 11.8). Plain forms: no client JS. */
export async function ConsentBanner() {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  if (readConsent(cookieStore.get(CONSENT_COOKIE)?.value)) return null;
  const back = headerList.get('x-pathname') ?? '/';

  return (
    <div role="region" aria-label="Cookie consent" className="bg-background fixed inset-x-0 bottom-16 z-50 border-t p-4 shadow-lg md:bottom-0">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground">
          We use cookies for analytics only if you say yes. The site works either way.{' '}
          <Link href="/cookie-policy" className="underline">
            Cookie policy
          </Link>
        </p>
        <div className="flex flex-wrap gap-2">
          <form action="/api/consent" method="post">
            <input type="hidden" name="back" value={back} />
            <button name="choice" value="reject" className="inline-flex min-h-11 items-center rounded-md border px-4">
              Reject
            </button>
          </form>
          <Link href={`/cookie-settings?back=${encodeURIComponent(back)}`} className="inline-flex min-h-11 items-center rounded-md border px-4">
            Settings
          </Link>
          <form action="/api/consent" method="post">
            <input type="hidden" name="back" value={back} />
            <button name="choice" value="accept" className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-md px-4">
              Accept
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
