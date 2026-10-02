import { headers } from 'next/headers';
import { TurnstileLazy } from './turnstile-lazy';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { submitFreeCheckForm } from '@/app/(marketing)/actions';
import { businessFormOptions } from '@/lib/business-options';
import { getFreeCheckSettings } from '@/lib/free-check/settings';
import { turnstileSiteKey } from '@/lib/turnstile';

/**
 * The closing block on every public page: the point on the left, the check
 * itself on the right. Everything the check needs is on screen, so there is no
 * second step and no page to travel to — pressing the button starts the scan.
 */
export async function CheckBand({
  eyebrow = 'Next step',
  title = 'Check what AI assistants say about your business',
  body = 'Google is one engine. ChatGPT and Perplexity pick their sources differently, and your customers use all three. Run the free check to see what each one says about you.',
  returnTo = '/ai-visibility-checker',
  defaults = {},
}: {
  eyebrow?: string;
  title?: string;
  body?: string;
  returnTo?: string;
  defaults?: { industry?: string | null; country?: string | null; city?: string | null };
}) {
  const [options, settings, siteKey] = await Promise.all([
    businessFormOptions(await headers()),
    getFreeCheckSettings(),
    turnstileSiteKey(),
  ]);

  const industry = options.industries.some((row) => row.slug === defaults.industry)
    ? (defaults.industry ?? undefined)
    : undefined;
  const country = options.countries.some((row) => row.code === defaults.country)
    ? (defaults.country ?? undefined)
    : undefined;

  return (
    <div className="bg-primary text-primary-foreground grid items-center gap-10 rounded-3xl px-6 py-12 sm:px-12 lg:grid-cols-[1fr_1fr] lg:py-16">
      <div>
        <p className="text-primary-foreground/70 text-xs font-semibold tracking-widest uppercase">{eyebrow}</p>
        <h2 className="balance mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        <p className="text-primary-foreground/80 mt-5 max-w-lg leading-relaxed">{body}</p>
      </div>

      <div className="bg-background text-foreground rounded-2xl p-6 shadow-lg shadow-black/10 sm:p-7">
        {settings.enabled ? (
          <form action={submitFreeCheckForm} className="space-y-4" data-testid="check-band-form">
            <input type="hidden" name="returnTo" value={returnTo} />
            <input type="hidden" name="step" value="2" />
            <p className="text-muted-foreground text-sm">
              Three real buyer questions on ChatGPT, Perplexity and Google. Free.
            </p>
            <div>
              <Label htmlFor="band-website" className="mb-2">
                Your website
              </Label>
              <Input id="band-website" name="website" required inputMode="url" autoComplete="url" placeholder="yoursite.com" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="band-industry" className="mb-2">
                  Industry
                </Label>
                <NativeSelect id="band-industry" name="industry" defaultValue={industry ?? options.industries[0]?.slug}>
                  {options.industries.map((row) => (
                    <option key={row.slug} value={row.slug}>
                      {row.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="band-country" className="mb-2">
                  Country
                </Label>
                <NativeSelect id="band-country" name="country" defaultValue={country ?? options.defaultCountry}>
                  {options.countries.map((row) => (
                    <option key={row.code} value={row.code}>
                      {row.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            {defaults.city ? <input type="hidden" name="city" value={defaults.city} /> : null}
            {siteKey ? <TurnstileLazy siteKey={siteKey} /> : null}
            <button
              type="submit"
              className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-12 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors active:translate-y-px"
            >
              Run my free AI visibility check
            </button>
            <p className="text-muted-foreground text-center text-xs">
              Free. No email, no credit card and no sales call.
            </p>
          </form>
        ) : (
          <p className="text-muted-foreground text-sm">
            The free check is paused for a short while. Please come back later today.
          </p>
        )}
      </div>
    </div>
  );
}
