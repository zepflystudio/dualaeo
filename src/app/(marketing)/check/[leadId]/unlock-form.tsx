'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { requestUnlockAction } from '@/app/(marketing)/actions';

/** Email gate: one click, because we already have their address. */
export function UnlockForm({ leadId, email }: { leadId: string; email: string }) {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <p className="text-sm">
        Check <strong>{email}</strong> — the link unlocks the full plan and the PDF. It expires in
        15 minutes.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await requestUnlockAction({ leadId });
            if (result.ok) {
              toast.success(result.message ?? 'Link sent.');
              setSent(true);
            } else {
              toast.error(result.message);
            }
          })
        }
      >
        {pending ? 'Sending…' : `Email the full plan to ${email}`}
      </Button>
      <p className="text-muted-foreground text-xs">
        We send one link to confirm it is you. No password to create.
      </p>
    </div>
  );
}
