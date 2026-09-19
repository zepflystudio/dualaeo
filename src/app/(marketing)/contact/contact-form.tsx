'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { submitContactAction } from '@/app/(marketing)/actions';

export function ContactForm() {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const element = event.currentTarget;

    startTransition(async () => {
      const result = await submitContactAction(Object.fromEntries(form.entries()));
      if (result.ok) {
        toast.success(result.message ?? 'Thanks — we will be in touch.');
        element.reset();
        setSent(true);
      } else {
        toast.error(result.message);
      }
    });
  }

  if (sent) {
    return (
      <div className="space-y-4 text-sm">
        <p>Thanks — your message is in. We reply within one business day.</p>
        <Button variant="outline" onClick={() => setSent(false)}>
          Send another
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="name" className="mb-2">
          Your name
        </Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="email" className="mb-2">
          Email
        </Label>
        <Input id="email" name="email" type="email" required />
      </div>
      <div>
        <Label htmlFor="company" className="mb-2">
          Company
        </Label>
        <Input id="company" name="company" placeholder="Optional" />
      </div>
      <div>
        <Label htmlFor="message" className="mb-2">
          What can we help with?
        </Label>
        <Textarea id="message" name="message" rows={5} required />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Sending…' : 'Send message'}
      </Button>
    </form>
  );
}
