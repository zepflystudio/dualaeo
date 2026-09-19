'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  assignTeamMemberAction,
  changeWorkspacePlanAction,
  impersonateAction,
  setWorkspaceStatusAction,
} from './actions';

export type Option = { id: string; label: string };

function useRun() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<{ ok: boolean; message: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  return { pending, run };
}

export function AssignSelect({
  workspaceId,
  current,
  members,
}: {
  workspaceId: string;
  current: string | null;
  members: Option[];
}) {
  const { pending, run } = useRun();

  return (
    <Select
      defaultValue={current ?? 'none'}
      disabled={pending}
      onValueChange={(value: string | null) =>
        run(() =>
          assignTeamMemberAction({ workspaceId, teamUserId: !value || value === 'none' ? '' : value }),
        )
      }
    >
      <SelectTrigger size="sm" className="w-40">
        <SelectValue placeholder="Unassigned" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Unassigned</SelectItem>
        {members.map((member) => (
          <SelectItem key={member.id} value={member.id}>
            {member.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PlanSelect({
  workspaceId,
  current,
  plans,
}: {
  workspaceId: string;
  current: string | null;
  plans: Option[];
}) {
  const { pending, run } = useRun();

  return (
    <Select
      defaultValue={current ?? 'none'}
      disabled={pending}
      onValueChange={(value: string | null) =>
        run(() =>
          changeWorkspacePlanAction({ workspaceId, planId: !value || value === 'none' ? '' : value }),
        )
      }
    >
      <SelectTrigger size="sm" className="w-36">
        <SelectValue placeholder="No plan" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No plan</SelectItem>
        {plans.map((plan) => (
          <SelectItem key={plan.id} value={plan.id}>
            {plan.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const STATUSES = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELLED'] as const;

export function StatusSelect({
  workspaceId,
  current,
}: {
  workspaceId: string;
  current: string;
}) {
  const { pending, run } = useRun();

  return (
    <Select
      defaultValue={current}
      disabled={pending}
      onValueChange={(value: string | null) =>
        run(() => setWorkspaceStatusAction({ workspaceId, status: value }))
      }
    >
      <SelectTrigger size="sm" className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {status.replace('_', ' ').toLowerCase()}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ImpersonateButton({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await impersonateAction({ workspaceId });
          if (!result.ok) {
            toast.error(result.message);
            return;
          }
          toast.success(result.message);
          router.push(`/app/${workspaceId}`);
        })
      }
    >
      Impersonate
    </Button>
  );
}
