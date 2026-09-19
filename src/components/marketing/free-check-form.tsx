'use client';

import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CATEGORIES, US_STATES } from '@/content/marketing';
import { startFreeCheckAction } from '@/app/(marketing)/actions';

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

export function FreeCheckForm({
  turnstileSiteKey,
  compact = false,
}: {
  turnstileSiteKey: string | null;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [token, setToken] = useState<string | null>(null);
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
        city: form.get('city'),
        state: form.get('state'),
        category: form.get('category'),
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
          <Input id="businessName" name="businessName" required placeholder="Summit Roofing" />
        </div>
        <div>
          <Label htmlFor="website" className="mb-2">
            Website
          </Label>
          <Input id="website" name="website" required placeholder="summitroofing.com" />
        </div>
        <div>
          <Label htmlFor="city" className="mb-2">
            City
          </Label>
          <Input id="city" name="city" required placeholder="Austin" />
        </div>
        <div>
          <Label htmlFor="state" className="mb-2">
            State
          </Label>
          <Select name="state" defaultValue="TX">
            <SelectTrigger id="state">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {US_STATES.map((state) => (
                <SelectItem key={state} value={state}>
                  {state}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="category" className="mb-2">
            Trade
          </Label>
          <Select name="category" defaultValue="roofing">
            <SelectTrigger id="category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="email" className="mb-2">
            Work email
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@summitroofing.com"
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
