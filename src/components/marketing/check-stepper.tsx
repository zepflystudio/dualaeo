'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Two steps inside one form, with no navigation between them: pressing
 * Continue reveals the rest instead of reloading the page and throwing you
 * back to the top. Without JavaScript every field is shown at once and the
 * server action still handles it in one post.
 */
export function CheckStepper({
  details,
  turnstile,
  defaultWebsite,
  compact,
}: {
  /** Business name, industry, country and city — rendered by the server. */
  details: ReactNode;
  turnstile: ReactNode;
  defaultWebsite?: string;
  compact?: boolean;
}) {
  const [website, setWebsite] = useState(defaultWebsite ?? '');
  const [step, setStep] = useState<1 | 2>(defaultWebsite ? 2 : 1);
  const [pending, setPending] = useState(false);

  const looksLikeSite = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(website.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, ''));

  return (
    <>
      <div className={step === 1 ? 'space-y-4' : 'hidden'}>
        <div>
          <Label htmlFor="website" className="mb-2">
            Your website
          </Label>
          <Input
            id="website"
            name="website"
            required
            inputMode="url"
            autoComplete="url"
            placeholder="yourbusiness.com"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            className="h-12"
          />
        </div>
        <Button
          type="button"
          size="lg"
          className="w-full active:translate-y-px"
          disabled={!looksLikeSite}
          onClick={() => setStep(2)}
        >
          Continue
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          Free, no email needed to see your score. About a minute.
        </p>
      </div>

      <div className={step === 2 ? 'animate-menu-in space-y-4' : 'hidden'}>
        <button
          type="button"
          onClick={() => setStep(1)}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {website || 'Change website'}
        </button>

        <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>{details}</div>

        {turnstile}

        <Button type="submit" size="lg" className="w-full active:translate-y-px" onClick={() => setPending(true)}>
          {pending ? 'Starting your check…' : 'Run my free AI visibility check'}
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          Free. No email, no credit card and no sales call.
        </p>
      </div>

      {/* Without JavaScript the stepper never mounts, so show everything. */}
      <noscript>
        <div className="space-y-4">
          <div>
            <Label htmlFor="website-nojs" className="mb-2">
              Your website
            </Label>
            <Input id="website-nojs" name="website" required placeholder="yourbusiness.com" />
          </div>
          <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>{details}</div>
          <Button type="submit" size="lg" className="w-full">
            Run my free AI visibility check
          </Button>
        </div>
      </noscript>
    </>
  );
}
