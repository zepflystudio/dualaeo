'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { retryFailedJobsAction, runQueueNowAction, setQueuePausedAction } from '../ops-actions';

export function QueueControls({ queue, paused }: { queue: string; paused: boolean }) {
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <span className="flex flex-wrap justify-end gap-1">
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(() => runQueueNowAction({ queue, payload: '{}' }))}
      >
        Run now
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(() => retryFailedJobsAction({ queue }))}
      >
        Retry failed
      </Button>
      <Button
        size="sm"
        variant={paused ? 'default' : 'outline'}
        disabled={pending}
        onClick={() => run(() => setQueuePausedAction({ queue, paused: !paused }))}
      >
        {paused ? 'Resume' : 'Pause'}
      </Button>
    </span>
  );
}
