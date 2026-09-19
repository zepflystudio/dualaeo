'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { inviteMemberAction, removeMemberAction, updateBrandNamesAction } from './actions';

export function InviteMemberForm({ workspaceId }: { workspaceId: string }) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const element = event.currentTarget;
    startTransition(async () => {
      const result = await inviteMemberAction({ workspaceId, email: form.get('email') });
      if (result.ok) {
        toast.success(result.message);
        element.reset();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <Label htmlFor="invite-email" className="mb-2">
          Email address
        </Label>
        <Input
          id="invite-email"
          name="email"
          type="email"
          required
          placeholder="colleague@yourcompany.com"
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Adding…' : 'Add person'}
      </Button>
    </form>
  );
}

export function RemoveMemberButton({ membershipId }: { membershipId: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await removeMemberAction({ membershipId });
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      Remove
    </Button>
  );
}

export function BrandNamesForm({
  workspaceId,
  brandNames,
}: {
  workspaceId: string;
  brandNames: string[];
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateBrandNamesAction({
        workspaceId,
        brandNames: form.get('brandNames'),
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <Label htmlFor="brandNames" className="mb-2">
          How customers write your name
        </Label>
        <Textarea
          id="brandNames"
          name="brandNames"
          rows={4}
          defaultValue={brandNames.join('\n')}
          placeholder={'Summit Roofing\nSummit Roofing & Exteriors'}
        />
        <p className="text-muted-foreground mt-2 text-xs">
          One per line. We count an assistant naming any of these as a mention, so add the
          abbreviations and misspellings people actually use.
        </p>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Saving…' : 'Save names'}
      </Button>
    </form>
  );
}
