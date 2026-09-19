'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { replayWebhookAction } from '../ops-actions';

export function ReplayButton({ webhookEventId }: { webhookEventId: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await replayWebhookAction({ webhookEventId });
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      {pending ? 'Replaying…' : 'Replay'}
    </Button>
  );
}
