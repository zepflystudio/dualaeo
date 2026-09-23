'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { GoogleButton, OrDivider } from './google-button';

const emailSchema = z.email('Enter a valid email address.');

/**
 * Sign in or sign up without leaving the page. Used wherever we interrupt
 * someone mid-task — running a tool, opening a report — so they come back to
 * exactly what they were doing.
 */
export function AuthDialog({
  trigger,
  callbackURL,
  googleEnabled,
  defaultMode = 'signup',
}: {
  trigger: React.ReactNode;
  callbackURL: string;
  googleEnabled: boolean;
  defaultMode?: 'login' | 'signup';
}) {
  const [mode, setMode] = useState<'login' | 'signup'>(defaultMode);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = emailSchema.safeParse(String(form.get('email') ?? '').trim());
    const password = String(form.get('password') ?? '');

    if (!email.success) {
      toast.error(email.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      toast.error('Use a password of at least 8 characters.');
      return;
    }

    setPending(true);
    const result =
      mode === 'signup'
        ? await authClient.signUp.email({
            email: email.data,
            password,
            name: String(form.get('name') ?? '').trim() || email.data.split('@')[0],
            callbackURL,
          })
        : await authClient.signIn.email({ email: email.data, password, callbackURL });
    setPending(false);

    if (result.error) {
      toast.error(result.error.message ?? 'That did not work. Check your details.');
      return;
    }
    window.location.href = callbackURL;
  }

  return (
    <Dialog>
      <DialogTrigger render={trigger as React.ReactElement} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'signup' ? 'Create your free account' : 'Log in'}</DialogTitle>
          <DialogDescription>
            {mode === 'signup'
              ? 'It takes a few seconds, and you come straight back here.'
              : 'Welcome back — you come straight back to what you were doing.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {mode === 'signup' ? (
            <div className="space-y-2">
              <Label htmlFor="auth-name">Full name</Label>
              <Input id="auth-name" name="name" autoComplete="name" />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="auth-email">Email</Label>
            <Input id="auth-email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="auth-password">Password</Label>
            <Input
              id="auth-password"
              name="password"
              type="password"
              minLength={8}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
            />
          </div>
          <Button type="submit" className="w-full active:translate-y-px" disabled={pending}>
            {pending ? 'One moment…' : mode === 'signup' ? 'Create my account' : 'Log in'}
          </Button>
        </form>

        {googleEnabled ? (
          <>
            <OrDivider />
            <GoogleButton callbackURL={callbackURL} label={mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'} />
          </>
        ) : null}

        <p className="text-muted-foreground text-center text-sm">
          {mode === 'signup' ? 'Already have an account?' : 'No account yet?'}{' '}
          <button
            type="button"
            className="text-foreground underline"
            onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}
          >
            {mode === 'signup' ? 'Log in' : 'Sign up free'}
          </button>
        </p>
        <p className="text-muted-foreground text-center text-xs">
          Need the full form?{' '}
          <Link href={mode === 'signup' ? '/signup' : '/login'} className="underline">
            Open the page
          </Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
