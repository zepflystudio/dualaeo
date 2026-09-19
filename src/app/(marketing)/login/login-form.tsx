'use client';

import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const emailSchema = z.email('Enter a valid email address.');

export function LoginForm({ googleEnabled, next }: { googleEnabled: boolean; next: string | null }) {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const callbackURL = next && next.startsWith('/') ? next : '/app';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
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
    toast.success('Check your inbox for the sign-in link.');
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
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Work email</Label>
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
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Sending…' : 'Email me a sign-in link'}
        </Button>
      </form>

      {googleEnabled ? (
        <>
          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <span className="bg-border h-px flex-1" />
            or
            <span className="bg-border h-px flex-1" />
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => authClient.signIn.social({ provider: 'google', callbackURL })}
          >
            Continue with Google
          </Button>
        </>
      ) : null}
    </div>
  );
}
