'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { setAutoApproveAction } from './actions';

export function AutoApproveToggle({
  workspaceId,
  enabled,
  unlocked,
  daysRemaining,
}: {
  workspaceId: string;
  enabled: boolean;
  unlocked: boolean;
  daysRemaining: number;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-start gap-4 rounded-lg border p-4">
      <Switch
        id="auto-approve"
        checked={enabled}
        disabled={!unlocked || pending}
        onCheckedChange={(checked: boolean) =>
          startTransition(async () => {
            const result = await setAutoApproveAction({ workspaceId, enabled: checked });
            if (result.ok) toast.success(result.message);
            else toast.error(result.message);
          })
        }
      />
      <div>
        <label htmlFor="auto-approve" className="text-sm font-medium">
          Publish without waiting for me
        </label>
        <p className="text-muted-foreground mt-1 text-sm">
          {unlocked
            ? 'Our team still reviews everything. This only removes your final click.'
            : `Unlocks after 90 days with us — ${daysRemaining} to go. Until then every item waits for your approval.`}
        </p>
      </div>
    </div>
  );
}
