import { headers } from 'next/headers';
import { CheckLauncher } from './check-launcher';
import { TurnstileLazy } from './turnstile-lazy';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { businessFormOptions } from '@/lib/business-options';
import { turnstileSiteKey } from '@/lib/turnstile';

/**
 * The one entry point to the check, reused in the hero and the closing band.
 *
 * The fields come from the database and are rendered here, on the server; the
 * launcher only decides when to show them. With JavaScript off the row posts to
 * the same server action it always did.
 */
export async function UrlCheckForm({
  returnTo = '/ai-visibility-checker',
  buttonLabel = 'Check my AI score',
  defaults = {},
  anchor = true,
}: {
  returnTo?: string;
  buttonLabel?: string;
  /** The first form on a page owns #free-check; later ones must not repeat it. */
  anchor?: boolean;
  /** Prefill from the page context (spec 11.5): industry slug, country code, city. */
  defaults?: { industry?: string | null; country?: string | null; city?: string | null };
}) {
  const [options, siteKey] = await Promise.all([businessFormOptions(await headers()), turnstileSiteKey()]);

  const industry = options.industries.some((row) => row.slug === defaults.industry)
    ? (defaults.industry ?? undefined)
    : undefined;
  const country = options.countries.some((row) => row.code === defaults.country)
    ? (defaults.country ?? undefined)
    : undefined;

  const details = (
    <>
      <div>
        <Label htmlFor="dialog-businessName" className="mb-2">
          Business name
        </Label>
        <Input id="dialog-businessName" name="businessName" placeholder="Your business" />
      </div>
      <div>
        <Label htmlFor="dialog-industry" className="mb-2">
          Industry
        </Label>
        <NativeSelect id="dialog-industry" name="industry" defaultValue={industry ?? options.industries[0]?.slug}>
          {options.industries.map((row) => (
            <option key={row.slug} value={row.slug}>
              {row.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="dialog-country" className="mb-2">
          Country
        </Label>
        <NativeSelect id="dialog-country" name="country" defaultValue={country ?? options.defaultCountry}>
          {options.countries.map((row) => (
            <option key={row.code} value={row.code}>
              {row.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="dialog-city" className="mb-2">
          City <span className="text-muted-foreground font-normal">(local businesses)</span>
        </Label>
        <Input id="dialog-city" name="city" defaultValue={defaults.city ?? undefined} placeholder="Leave empty for nationwide" />
      </div>
    </>
  );

  return (
    <CheckLauncher
      details={details}
      turnstile={siteKey ? <TurnstileLazy siteKey={siteKey} /> : null}
      returnTo={returnTo}
      buttonLabel={buttonLabel}
      formId={anchor ? 'free-check' : undefined}
    />
  );
}
