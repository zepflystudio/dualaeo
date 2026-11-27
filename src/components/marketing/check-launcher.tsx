'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { submitFreeCheckForm } from '@/app/(marketing)/actions';

const DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

/**
 * The submit button, with the form's own pending state.
 *
 * Setting `pending` from the button's onClick disables it in the same tick, and
 * a disabled button never submits — the form would simply do nothing.
 */
function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full active:translate-y-px" disabled={pending}>
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Starting your check…
        </>
      ) : (
        'Run my free AI visibility check'
      )}
    </Button>
  );
}

function looksLikeSite(value: string): boolean {
  return DOMAIN.test(
    value
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, ''),
  );
}

/**
 * The hero entry point to the free check.
 *
 * Typing a website and pressing the button opens the rest of the form over the
 * page — nobody is thrown to a new page and back to the top mid-thought. The
 * row itself is still a real form posting the same server action, so with
 * JavaScript off it behaves exactly as it did before: the server collects the
 * website and returns the full form.
 */
export function CheckLauncher({
  details,
  turnstile,
  returnTo,
  buttonLabel,
  placeholder = 'yourbusiness.com',
  formId,
}: {
  /** Business name, industry, country and city — rendered on the server. */
  details: ReactNode;
  turnstile: ReactNode;
  returnTo: string;
  buttonLabel: string;
  placeholder?: string;
  /** Only one form per page may own the #free-check anchor. */
  formId?: string;
}) {
  const [website, setWebsite] = useState('');
  const [open, setOpen] = useState(false);
  const valid = looksLikeSite(website);

  function onRowSubmit(event: FormEvent<HTMLFormElement>) {
    // JavaScript is running, so keep the visitor where they are.
    event.preventDefault();
    if (!valid) return;
    setOpen(true);
  }

  return (
    <>
      <form
        id={formId}
        action={submitFreeCheckForm}
        onSubmit={onRowSubmit}
        className="bg-card focus-within:ring-ring/40 flex w-full flex-col gap-2 rounded-2xl border p-2 shadow-xl shadow-black/5 transition-shadow focus-within:ring-3 sm:flex-row"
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
          placeholder={placeholder}
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
          // flex-1 only once the row layout kicks in: in the mobile column the
          // main axis is vertical, so flex-1 would collapse the input's height.
          className="h-12 w-full rounded-xl border-0 bg-transparent px-4 text-base shadow-none focus-visible:ring-0 sm:flex-1 dark:bg-transparent"
        />
        <Button type="submit" size="lg" className="group/cta h-12 rounded-xl px-6 font-semibold active:translate-y-px">
          {buttonLabel}
          <ArrowRight className="size-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" aria-hidden />
        </Button>
      </form>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-xl">
                <Sparkles className="size-4" aria-hidden />
              </span>
              Two details and we start
            </DialogTitle>
            <DialogDescription>
              We ask the questions your buyers actually ask, so we need to know what you do and
              where. No account, no card.
            </DialogDescription>
          </DialogHeader>

          <form action={submitFreeCheckForm} className="space-y-4" data-testid="check-dialog-form">
            <input type="hidden" name="returnTo" value={returnTo} />
            <input type="hidden" name="step" value="2" />
            <input type="hidden" name="website" value={website} />

            <div className="bg-muted/60 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
              <span className="truncate font-medium">{website}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-muted-foreground hover:text-foreground shrink-0 text-xs underline"
              >
                Change
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">{details}</div>

            {turnstile}

            <SubmitButton />
            <p className="text-muted-foreground text-center text-xs">
              Free. No credit card, no sales call. Takes about a minute.
            </p>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
