import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { submitFreeCheckForm } from '@/app/(marketing)/actions';

/**
 * The one entry point to the check, reused in the hero and the closing band.
 * A plain form posting to a server action: it works with JavaScript off and
 * ships no client code of its own (spec 11.7).
 */
export function UrlCheckForm({
  returnTo = '/ai-visibility-checker',
  buttonLabel = 'Check my AI score',
}: {
  returnTo?: string;
  buttonLabel?: string;
}) {
  return (
    <form
      id="free-check"
      action={submitFreeCheckForm}
      className="flex w-full flex-col gap-2 sm:flex-row"
      data-testid="url-check-form"
    >
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="step" value="1" />
      <label htmlFor="hero-website" className="sr-only">
        Your website
      </label>
      <Input
        id="hero-website"
        name="website"
        required
        inputMode="url"
        autoComplete="url"
        placeholder="yourbusiness.com"
        className="h-12 flex-1 rounded-full px-5"
      />
      <Button type="submit" size="lg" className="h-12 rounded-full px-6 active:translate-y-px">
        {buttonLabel}
      </Button>
    </form>
  );
}
