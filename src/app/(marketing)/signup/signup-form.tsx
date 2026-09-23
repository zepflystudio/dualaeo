'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { authClient } from '@/lib/auth-client';
import { GoogleButton, OrDivider } from '@/components/auth/google-button';
import { saveSignupDetailsAction } from './actions';

export type CountryOption = { code: string; name: string; dial: string };

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  email: z.email('Enter a valid email address.'),
  phone: z.string().trim().min(6, 'Enter your mobile number.').max(20),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, 'Pick your country.'),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
});

export function SignupForm({
  googleEnabled,
  countries,
  next,
}: {
  googleEnabled: boolean;
  countries: CountryOption[];
  next: string | null;
}) {
  const [country, setCountry] = useState(countries[0]?.code ?? 'US');
  const [pending, setPending] = useState(false);
  const callbackURL = next && next.startsWith('/') ? next : '/app';
  const dial = countries.find((option) => option.code === country)?.dial ?? '+1';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = schema.safeParse({
      fullName: form.get('fullName'),
      email: form.get('email'),
      phone: `${dial} ${String(form.get('phone') ?? '').trim()}`.trim(),
      country,
      password: form.get('password'),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Check the form.');
      return;
    }

    setPending(true);
    const { error } = await authClient.signUp.email({
      email: parsed.data.email,
      password: parsed.data.password,
      name: parsed.data.fullName,
      callbackURL,
    });

    if (error) {
      setPending(false);
      toast.error(error.message ?? 'Could not create the account.');
      return;
    }

    // The phone and country have nowhere to live in Better Auth's sign-up.
    await saveSignupDetailsAction({
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      country: parsed.data.country,
    });
    window.location.href = callbackURL;
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" name="fullName" autoComplete="name" required />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>

        <div className="space-y-2">
          <Label htmlFor="country">Country</Label>
          <NativeSelect
            id="country"
            name="country"
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          >
            {countries.map((option) => (
              <option key={option.code} value={option.code}>
                {option.name}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">Mobile number</Label>
          <div className="flex gap-2">
            <span className="bg-muted text-muted-foreground inline-flex min-w-16 items-center justify-center rounded-lg border px-3 text-sm">
              {dial}
            </span>
            <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="flex-1" />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        </div>

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Creating your account…' : 'Create my account'}
        </Button>
      </form>

      {googleEnabled ? (
        <>
          <OrDivider />
          <GoogleButton callbackURL={callbackURL} label="Sign up with Google" />
        </>
      ) : null}

      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{' '}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
