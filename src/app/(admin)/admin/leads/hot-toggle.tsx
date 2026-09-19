'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { markLeadHotAction } from './actions';

export function HotToggle({ leadId, hot }: { leadId: string; hot: boolean }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      size="sm"
      variant={hot ? 'default' : 'ghost'}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await markLeadHotAction({ leadId, hot: !hot });
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      {hot ? 'Hot' : 'Mark hot'}
    </Button>
  );
}
