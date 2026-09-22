'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestUnlockAction } from '@/app/(marketing)/actions';

/**
 * The email gate. The score above is already visible without one — this only
 * unlocks the ranked fix plan and the PDF.
 */
export function UnlockForm({ leadId, email }: { leadId: string; email: string }) {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState<string | null>(null);
  const [typed, setTyped] = useState(email);

  if (sent) {
    return (
      <p className="text-sm">
        Check <strong>{sent}</strong> — the link unlocks the full plan and the PDF. It expires in
        15 minutes.
      </p>
    );
  }

  const send = () =>
    startTransition(async () => {
      const result = await requestUnlockAction({ leadId, email: typed || undefined });
      if (result.ok) {
        toast.success(result.message ?? 'Link sent.');
        setSent(typed);
      } else {
        toast.error(result.message);
      }
    });

  return (
    <div className="space-y-3">
      {email ? null : (
        <div>
          <Label htmlFor="unlock-email" className="mb-2">
            Where should we send it?
          </Label>
          <Input
            id="unlock-email"
            name="email"
            type="email"
            autoComplete="email"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="you@yourbusiness.com"
          />
        </div>
      )}
      <Button size="lg" disabled={pending || !typed} onClick={send}>
        {pending ? 'Sending…' : email ? `Email the full plan to ${email}` : 'Email me the full plan'}
      </Button>
      <p className="text-muted-foreground text-xs">
        We send one link to confirm it is you. No password to create.
      </p>
    </div>
  );
}
