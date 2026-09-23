'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { GoogleButton, OrDivider } from '@/components/auth/google-button';

const emailSchema = z.email('Enter a valid email address.');

/** Password first, with an email link as the fallback for people without one. */
export function LoginForm({ googleEnabled, next }: { googleEnabled: boolean; next: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const callbackURL = next && next.startsWith('/') ? next : '/app';

  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }

    setPending(true);
    const { error } = await authClient.signIn.email({ email: parsed.data, password, callbackURL });
    setPending(false);

    if (error) {
      toast.error(error.message ?? 'That email and password did not match.');
      return;
    }
    window.location.href = callbackURL;
  }

  async function onMagicLink() {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      toast.error('Enter your email first.');
      return;
    }
    setPending(true);
    const { error } = await authClient.signIn.magicLink({ email: parsed.data, callbackURL });
    setPending(false);
    if (error) {
      toast.error(error.message ?? 'Could not send the link. Try again.');
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-4 text-sm">
        <p>
          A sign-in link is on its way to <strong>{email}</strong>. It expires in 15 minutes.
        </p>
        <Button variant="outline" className="w-full" onClick={() => setSent(false)}>
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onPassword} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@yourcompany.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Signing in…' : 'Log in'}
        </Button>
      </form>

      <button
        type="button"
        onClick={onMagicLink}
        disabled={pending}
        className="text-muted-foreground hover:text-foreground w-full text-center text-xs underline"
      >
        Email me a sign-in link instead
      </button>

      {googleEnabled ? (
        <>
          <OrDivider />
          <GoogleButton callbackURL={callbackURL} />
        </>
      ) : null}

      <p className="text-muted-foreground text-center text-sm">
        No account?{' '}
        <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="underline">
          Sign up free
        </Link>
      </p>
    </div>
  );
}
