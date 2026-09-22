import { cookies, headers } from 'next/headers';
import { TurnstileLazy } from './turnstile-lazy';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { submitFreeCheckForm } from '@/app/(marketing)/actions';
import { businessFormOptions } from '@/lib/business-options';
import { FREE_CHECK_FLASH, readFlash, type FreeCheckFlash } from '@/lib/free-check/flash';
import { getFreeCheckSettings } from '@/lib/free-check/settings';

/**
 * The inline free checker (spec 12.1). A plain form posting to a server
 * action, so it works without JavaScript and ships no client code of its own.
 * Industry and country lists come from the database; Turnstile uses its
 * implicit widget, which adds its token to this form by itself.
 */
export async function FreeCheckForm({
  turnstileSiteKey,
  compact = false,
  returnTo = '/ai-visibility-checker',
  defaults = {},
}: {
  turnstileSiteKey: string | null;
  compact?: boolean;
  /** Where to send the visitor back to if something needs fixing. */
  returnTo?: string;
  /** Prefill from the page context (spec 11.5): industry slug, country code, city. */
  defaults?: { industry?: string | null; country?: string | null; city?: string | null };
}) {
  const [options, settings, cookieStore] = await Promise.all([
    businessFormOptions(await headers()),
    getFreeCheckSettings(),
    cookies(),
  ]);
  const flash = readFlash(cookieStore.get(FREE_CHECK_FLASH)?.value);
  const values: FreeCheckFlash['values'] = flash?.values ?? {
    industry: options.industries.some((industry) => industry.slug === defaults.industry) ? (defaults.industry ?? undefined) : undefined,
    country: options.countries.some((country) => country.code === defaults.country) ? (defaults.country ?? undefined) : undefined,
    city: defaults.city ?? undefined,
  };

  if (!settings.enabled) {
    return (
      <p id="free-check" className="text-muted-foreground rounded-lg border p-4 text-sm">
        The free check is paused for a short while. Please come back later today.
      </p>
    );
  }

  return (
    <form id="free-check" action={submitFreeCheckForm} className="space-y-4" data-testid="free-check-form">
      <input type="hidden" name="returnTo" value={returnTo} />

      {flash ? (
        <p role="alert" className="border-destructive/40 bg-destructive/10 rounded-lg border p-3 text-sm">
          {flash.message}
        </p>
      ) : null}

      <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>
        <div>
          <Label htmlFor="businessName" className="mb-2">
            Business name
          </Label>
          <Input id="businessName" name="businessName" required defaultValue={values.businessName} placeholder="Your business" />
        </div>
        <div>
          <Label htmlFor="website" className="mb-2">
            Website
          </Label>
          <Input id="website" name="website" required defaultValue={values.website} placeholder="yourbusiness.com" />
        </div>
        <div>
          <Label htmlFor="industry" className="mb-2">
            Industry
          </Label>
          <NativeSelect id="industry" name="industry" defaultValue={values.industry ?? options.industries[0]?.slug}>
            {options.industries.map((industry) => (
              <option key={industry.slug} value={industry.slug}>
                {industry.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="country" className="mb-2">
            Country
          </Label>
          <NativeSelect id="country" name="country" defaultValue={values.country ?? options.defaultCountry}>
            {options.countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="city" className="mb-2">
            City <span className="text-muted-foreground font-normal">(local businesses)</span>
          </Label>
          <Input id="city" name="city" defaultValue={values.city} placeholder="Leave empty if you serve the whole country" />
        </div>
        <div>
          <Label htmlFor="email" className="mb-2">
            Work email
          </Label>
          <Input id="email" name="email" type="email" required defaultValue={values.email} placeholder="you@yourbusiness.com" />
        </div>
      </div>

      {turnstileSiteKey ? <TurnstileLazy siteKey={turnstileSiteKey} /> : null}

      <Button type="submit" size="lg" className="w-full">
        Run my free AI visibility check
      </Button>
      <p className="text-muted-foreground text-center text-xs">Free. No credit card and no sales call. It takes about a minute.</p>
    </form>
  );
}
