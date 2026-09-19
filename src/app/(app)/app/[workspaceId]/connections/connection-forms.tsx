'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { connectWordPressAction, disconnectAction, setGbpLocationAction } from './actions';

export function WordPressForm({
  workspaceId,
  siteUrl,
}: {
  workspaceId: string;
  siteUrl: string | null;
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await connectWordPressAction({
        workspaceId,
        siteUrl: form.get('siteUrl'),
        connectionKey: form.get('connectionKey'),
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="siteUrl" className="mb-2">
          Site URL
        </Label>
        <Input
          id="siteUrl"
          name="siteUrl"
          defaultValue={siteUrl ?? ''}
          placeholder="https://yourdomain.com"
          required
        />
      </div>
      <div>
        <Label htmlFor="connectionKey" className="mb-2">
          Connection key
        </Label>
        <Input
          id="connectionKey"
          name="connectionKey"
          type="password"
          placeholder="Paste the key from Settings → AEO Platform"
          required
        />
        <p className="text-muted-foreground mt-2 text-xs">
          We store it encrypted and use it to sign every request. It is never your WordPress
          password.
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Connecting…' : 'Connect and test'}
      </Button>
    </form>
  );
}

export function DisconnectButton({
  workspaceId,
  kind,
}: {
  workspaceId: string;
  kind: 'WORDPRESS' | 'SHOPIFY' | 'GSC' | 'GBP';
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await disconnectAction({ workspaceId, kind });
          if (result.ok) toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      {pending ? 'Disconnecting…' : 'Disconnect'}
    </Button>
  );
}

export function GbpLocationPicker({
  workspaceId,
  locations,
  current,
}: {
  workspaceId: string;
  locations: { name: string; title: string }[];
  current: string | null;
}) {
  const [pending, startTransition] = useTransition();

  if (locations.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No locations came back from Google for this account.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Label className="mb-1">Which listing should we post to?</Label>
      <Select
        defaultValue={current ?? locations[0].name}
        disabled={pending}
        onValueChange={(value: string | null) =>
          startTransition(async () => {
            if (!value) return;
            const result = await setGbpLocationAction({ workspaceId, locationName: value });
            if (result.ok) toast.success(result.message);
            else toast.error(result.message);
          })
        }
      >
        <SelectTrigger className="max-w-md">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {locations.map((location) => (
            <SelectItem key={location.name} value={location.name}>
              {location.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
