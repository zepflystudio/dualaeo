'use client';

import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { startFreeCheckAction } from '@/app/(marketing)/actions';
import type { CountryOption, IndustryOption } from '@/lib/business-options';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: { sitekey: string; callback: (token: string) => void }) => string;
    };
  }
}

/** Captures the campaign the visitor arrived on so Lead.utm is not empty. */
function readUtm(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const utm: Record<string, string> = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
    const value = params.get(key);
    if (value) utm[key] = value.slice(0, 120);
  }
  const referrer = document.referrer;
  if (referrer) utm.referrer = referrer.slice(0, 200);
  return utm;
}

export function FreeCheckFormClient({
  turnstileSiteKey,
  industries,
  countries,
  defaultCountry,
  compact = false,
}: {
  turnstileSiteKey: string | null;
  industries: IndustryOption[];
  countries: CountryOption[];
  defaultCountry: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [token, setToken] = useState<string | null>(null);
  const [industrySlug, setIndustrySlug] = useState(industries[0]?.slug ?? '');
  // The city only matters (and is only asked for) when the business is local.
  const isLocal = industries.find((industry) => industry.slug === industrySlug)?.isLocal ?? false;
  const widgetRef = useRef<HTMLDivElement>(null);
  const rendered = useRef(false);

  useEffect(() => {
    if (!turnstileSiteKey || rendered.current || !widgetRef.current || !window.turnstile) return;
    rendered.current = true;
    window.turnstile.render(widgetRef.current, {
      sitekey: turnstileSiteKey,
      callback: setToken,
    });
  }, [turnstileSiteKey]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await startFreeCheckAction({
        businessName: form.get('businessName'),
        website: form.get('website'),
        industry: form.get('industry'),
        country: form.get('country'),
        city: isLocal ? form.get('city') || undefined : undefined,
        email: form.get('email'),
        phone: form.get('phone') || undefined,
        turnstileToken: token ?? undefined,
        utm: readUtm(),
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      if (result.status === 'waitlisted') {
        toast.success(result.message ?? 'You are on the list.');
        router.push(`/check/${result.leadId}`);
        return;
      }
      router.push(`/check/${result.leadId}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-testid="free-check-form">
      {turnstileSiteKey ? (
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
      ) : null}

      <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>
        <div>
          <Label htmlFor="businessName" className="mb-2">
            Business name
          </Label>
          <Input id="businessName" name="businessName" required placeholder="Your business" />
        </div>
        <div>
          <Label htmlFor="website" className="mb-2">
            Website
          </Label>
          <Input id="website" name="website" required placeholder="yourbusiness.com" />
        </div>
        <div>
          <Label htmlFor="industry" className="mb-2">
            Industry
          </Label>
          <NativeSelect
            id="industry"
            name="industry"
            value={industrySlug}
            onChange={(event) => setIndustrySlug(event.target.value)}
          >
            {industries.map((industry) => (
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
          <NativeSelect id="country" name="country" defaultValue={defaultCountry}>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        {isLocal ? (
          <div>
            <Label htmlFor="city" className="mb-2">
              City
            </Label>
            <Input id="city" name="city" required placeholder="Your city" />
          </div>
        ) : null}
        <div>
          <Label htmlFor="email" className="mb-2">
            Work email
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@yourbusiness.com"
          />
        </div>
      </div>

      {turnstileSiteKey ? <div ref={widgetRef} className="min-h-[65px]" /> : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? 'Starting your check…' : 'Run my free AI visibility check'}
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        Free. No credit card, no sales call. Takes about a minute.
      </p>
    </form>
  );
}
