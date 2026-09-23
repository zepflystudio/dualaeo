'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import type { CountryOption, IndustryOption } from '@/lib/business-options';
import type { GatewayKey, GatewayStatus } from '@/lib/payments/gateways';
import type { CheckoutPayload } from '@/lib/payments/provider';
import { startCheckoutAction } from './actions';

type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string;
  razorpay_subscription_id?: string;
};

type RazorpayInstance = { open: () => void; on: (event: string, handler: () => void) => void };

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(script);
  });
}

function readUtm(): Record<string, string> {
  const params = new URLSearchParams(window.location.search);
  const utm: Record<string, string> = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
    const value = params.get(key);
    if (value) utm[key] = value.slice(0, 120);
  }
  return utm;
}

/** Opens Razorpay Checkout; on success the handler's signature is verified server-side. */
async function openRazorpay(payload: Extract<CheckoutPayload, { kind: 'razorpay' }>, sessionId: string): Promise<void> {
  await loadRazorpay();
  if (!window.Razorpay) throw new Error('The payment window did not load.');
  const checkout = new window.Razorpay({
    key: payload.keyId,
    ...(payload.subscriptionId ? { subscription_id: payload.subscriptionId } : {}),
    ...(payload.orderId ? { order_id: payload.orderId, amount: Math.round(payload.amount * 100), currency: payload.currency } : {}),
    name: payload.name,
    description: payload.description,
    ...(payload.image ? { image: payload.image } : {}),
    prefill: { email: payload.email },
    handler: async (response: RazorpayResponse) => {
      const verified = await fetch('/api/checkout/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          paymentId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
        }),
      })
        .then((result) => result.json() as Promise<{ ok?: boolean; next?: string | null }>)
        .catch(() => null);

      // A paid buyer is signed in and sent to onboarding; they never meet the
      // sign-in page. Without that link the success page waits for the webhook.
      window.location.href = verified?.next ?? `/checkout/success?session=${encodeURIComponent(sessionId)}`;
    },
  });
  checkout.open();
}

type LeadDefaults = {
  id: string;
  email: string;
  businessName: string;
  domain: string;
  city: string | null;
  country: string;
  industrySlug: string | null;
} | null;

export function CheckoutForm({
  planKey,
  currency,
  interval,
  priceLabel,
  gateways,
  preferredGateway,
  industries,
  countries,
  defaultCountry,
  lead,
}: {
  planKey: string;
  currency: string;
  interval: string;
  priceLabel: string;
  gateways: GatewayStatus[];
  preferredGateway: GatewayKey;
  industries: IndustryOption[];
  countries: CountryOption[];
  defaultCountry: string;
  lead: LeadDefaults;
}) {
  const [industrySlug, setIndustrySlug] = useState(lead?.industrySlug ?? industries[0]?.slug ?? '');
  const isLocal = industries.find((industry) => industry.slug === industrySlug)?.isLocal ?? false;
  const available = gateways.filter((gateway) => gateway.available);
  const [gateway, setGateway] = useState<GatewayKey>(
    available.some((item) => item.key === preferredGateway)
      ? preferredGateway
      : (available[0]?.key ?? 'RAZORPAY'),
  );
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await startCheckoutAction({
        planKey,
        currency,
        interval,
        gateway: available.length > 0 ? gateway : null,
        email: form.get('email'),
        businessName: form.get('businessName'),
        fullName: form.get('fullName'),
        phone: form.get('phone'),
        address: form.get('address'),
        website: form.get('website'),
        industry: form.get('industry'),
        country: form.get('country'),
        city: isLocal ? form.get('city') || undefined : undefined,
        leadId: lead?.id ?? null,
        utm: readUtm(),
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      if (result.simulated) toast.success('Simulated purchase: no gateway is connected yet.');
      if (result.payload.kind === 'redirect') {
        window.location.href = result.payload.url;
        return;
      }
      try {
        await openRazorpay(result.payload, result.sessionId);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not open the payment window.');
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-testid="checkout-form">
      <div>
        <Label htmlFor="fullName" className="mb-2">
          Your name
        </Label>
        <Input id="fullName" name="fullName" required autoComplete="name" />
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
          defaultValue={lead?.email ?? ''}
          placeholder="you@yourcompany.com"
        />
      </div>
      <div>
        <Label htmlFor="businessName" className="mb-2">
          Business name
        </Label>
        <Input id="businessName" name="businessName" required defaultValue={lead?.businessName ?? ''} />
      </div>
      <div>
        <Label htmlFor="website" className="mb-2">
          Website
        </Label>
        <Input id="website" name="website" required defaultValue={lead?.domain ?? ''} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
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
          <NativeSelect id="country" name="country" defaultValue={lead?.country ?? defaultCountry}>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {isLocal ? (
        <div>
          <Label htmlFor="city" className="mb-2">
            City
          </Label>
          <Input id="city" name="city" required defaultValue={lead?.city ?? ''} />
        </div>
      ) : null}

      <div>
        <Label htmlFor="phone" className="mb-2">
          Mobile number
        </Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" />
      </div>
      <div>
        <Label htmlFor="address" className="mb-2">
          Billing address
        </Label>
        <Input id="address" name="address" required autoComplete="street-address" />
      </div>

      {available.length > 1 ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Pay with</legend>
          <div className="space-y-2">
            {available.map((option) => (
              <label
                key={option.key}
                className="hover:bg-accent flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"
              >
                <input
                  type="radio"
                  name="gateway"
                  value={option.key}
                  checked={gateway === option.key}
                  onChange={() => setGateway(option.key)}
                  className="accent-primary"
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {available.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border p-3 text-xs">
          No payment gateway is connected yet, so this runs as a simulated purchase and creates the
          workspace straight away. Connect Razorpay in /admin/integrations to take real payments.
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? 'Starting checkout…' : `Pay ${priceLabel}`}
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        Card details are handled by the gateway and never touch our servers.
      </p>
    </form>
  );
}
