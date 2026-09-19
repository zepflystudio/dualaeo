'use client';

import { useState, useTransition, type FormEvent } from 'react';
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
import type { GatewayKey, GatewayStatus } from '@/lib/payments/gateways';
import { startCheckoutAction } from './actions';

type LeadDefaults = {
  id: string;
  email: string;
  businessName: string;
  domain: string;
  city: string;
  state: string;
  category: string;
} | null;

export function CheckoutForm({
  planKey,
  gateways,
  preferredGateway,
  priceInr,
  lead,
}: {
  planKey: string;
  gateways: GatewayStatus[];
  preferredGateway: GatewayKey;
  priceInr: number;
  lead: LeadDefaults;
}) {
  const available = gateways.filter((gateway) => gateway.available);
  const [gateway, setGateway] = useState<GatewayKey>(
    available.some((item) => item.key === preferredGateway)
      ? preferredGateway
      : (available[0]?.key ?? 'STRIPE'),
  );
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await startCheckoutAction({
        planKey,
        gateway: available.length > 0 ? gateway : null,
        email: form.get('email'),
        businessName: form.get('businessName'),
        website: form.get('website'),
        city: form.get('city'),
        state: form.get('state'),
        category: form.get('category'),
        leadId: lead?.id ?? null,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      if (result.simulated) toast.success('Simulated purchase — no gateway is connected yet.');
      window.location.href = result.redirectUrl;
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" data-testid="checkout-form">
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
          <Label htmlFor="city" className="mb-2">
            City
          </Label>
          <Input id="city" name="city" required defaultValue={lead?.city ?? ''} />
        </div>
        <div>
          <Label htmlFor="state" className="mb-2">
            State
          </Label>
          <Select name="state" defaultValue={lead?.state || 'TX'}>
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
      </div>
      <div>
        <Label htmlFor="category" className="mb-2">
          Trade
        </Label>
        <Select name="category" defaultValue={lead?.category || 'roofing'}>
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
                <span>
                  {option.label}
                  {option.key === 'RAZORPAY' ? (
                    <span className="text-muted-foreground">
                      {' '}
                      — billed ₹{priceInr.toLocaleString('en-IN')}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {available.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border p-3 text-xs">
          No payment gateway is connected yet, so this runs as a simulated purchase and creates the
          workspace straight away. Connect Stripe or Razorpay in /admin/integrations to take real
          payments.
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? 'Starting checkout…' : 'Continue to payment'}
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        Card details are handled by the gateway and never touch our servers.
      </p>
    </form>
  );
}
