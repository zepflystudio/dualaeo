'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { resendEmailAction } from '../ops-actions';

export function ResendButton({ emailLogId }: { emailLogId: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await resendEmailAction({ emailLogId });
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      {pending ? 'Sending…' : 'Resend'}
    </Button>
  );
}
