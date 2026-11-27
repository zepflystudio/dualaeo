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
import {
  connectWebflowAction,
  connectWixAction,
  connectWordPressAction,
  disconnectAction,
  runAutopilotNowAction,
  saveAutopilotSettingsAction,
  setGbpLocationAction,
  verifySnippetAction,
} from './actions';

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
          placeholder="Paste the key from Settings → BrandStudio360"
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
  kind: 'WORDPRESS' | 'SHOPIFY' | 'GSC' | 'GBP' | 'WEBFLOW' | 'WIX' | 'SNIPPET' | 'GMAIL' | 'OUTLOOK';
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

type Result = { ok: boolean; message: string };

function useAction() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  return { pending, run };
}

export function WebflowForm({ workspaceId }: { workspaceId: string }) {
  const { pending, run } = useAction();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => connectWebflowAction({ workspaceId, token: form.get('token') }));
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="webflow-token" className="mb-2">
          Site API token
        </Label>
        <Input id="webflow-token" name="token" type="password" placeholder="From Site settings → Apps & integrations → API access" required />
        <p className="text-muted-foreground mt-2 text-xs">
          Give it CMS, Pages, Assets, Sites and Custom code read and write access. Stored encrypted.
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Connecting…' : 'Connect Webflow'}
      </Button>
    </form>
  );
}

export function WixForm({ workspaceId }: { workspaceId: string }) {
  const { pending, run } = useAction();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() =>
      connectWixAction({
        workspaceId,
        apiKey: form.get('apiKey'),
        siteId: form.get('siteId'),
        memberId: form.get('memberId') || undefined,
      }),
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="wix-key" className="mb-2">
          API key
        </Label>
        <Input id="wix-key" name="apiKey" type="password" placeholder="From Wix → Account settings → API keys" required />
      </div>
      <div>
        <Label htmlFor="wix-site" className="mb-2">
          Site ID
        </Label>
        <Input id="wix-site" name="siteId" placeholder="The UUID in your Wix dashboard address" required />
      </div>
      <div>
        <Label htmlFor="wix-member" className="mb-2">
          Blog author member ID <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <Input id="wix-member" name="memberId" placeholder="Posts appear under this member" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Connecting…' : 'Connect Wix'}
      </Button>
    </form>
  );
}

export function VerifySnippetButton({ workspaceId }: { workspaceId: string }) {
  const { pending, run } = useAction();
  return (
    <Button size="sm" disabled={pending} onClick={() => run(() => verifySnippetAction({ workspaceId }))}>
      {pending ? 'Checking your homepage…' : 'I added it, check now'}
    </Button>
  );
}

export function RunAutopilotButton({ workspaceId }: { workspaceId: string }) {
  const { pending, run } = useAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => runAutopilotNowAction({ workspaceId }))}>
      {pending ? 'Starting…' : 'Run everything now'}
    </Button>
  );
}

export type AutopilotFormValues = {
  mode: 'AUTOPILOT' | 'MANUAL';
  blogPostsPerMonth: number;
  outreachPerDay: number;
  refreshAfterDays: number;
  reviewReplies: boolean;
  technicalFixes: boolean;
  outreach: boolean;
  senderName: string;
};

export function AutopilotSettingsForm({ workspaceId, values }: { workspaceId: string; values: AutopilotFormValues }) {
  const { pending, run } = useAction();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() =>
      saveAutopilotSettingsAction({
        workspaceId,
        mode: form.get('mode'),
        blogPostsPerMonth: form.get('blogPostsPerMonth'),
        outreachPerDay: form.get('outreachPerDay'),
        refreshAfterDays: form.get('refreshAfterDays'),
        reviewReplies: form.get('reviewReplies') === 'on',
        technicalFixes: form.get('technicalFixes') === 'on',
        outreach: form.get('outreach') === 'on',
        senderName: form.get('senderName') ?? '',
      }),
    );
  }
  const toggle = (name: keyof AutopilotFormValues, label: string, help: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={Boolean(values[name])} className="accent-primary mt-1 size-4" />
      <span>
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground block">{help}</span>
      </span>
    </label>
  );
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Mode</legend>
        <label className="flex items-start gap-3 text-sm">
          <input type="radio" name="mode" value="AUTOPILOT" defaultChecked={values.mode === 'AUTOPILOT'} className="accent-primary mt-1 size-4" />
          <span>
            <span className="font-medium">Autopilot</span>
            <span className="text-muted-foreground block">Everything that passes the quality check publishes by itself.</span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="radio" name="mode" value="MANUAL" defaultChecked={values.mode === 'MANUAL'} className="accent-primary mt-1 size-4" />
          <span>
            <span className="font-medium">Review first</span>
            <span className="text-muted-foreground block">Drafts wait for a person to approve them.</span>
          </span>
        </label>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="posts" className="mb-2">
            Articles a month
          </Label>
          <Input id="posts" name="blogPostsPerMonth" type="number" min={0} max={30} defaultValue={values.blogPostsPerMonth} />
        </div>
        <div>
          <Label htmlFor="outreach-day" className="mb-2">
            Outreach emails a day
          </Label>
          <Input id="outreach-day" name="outreachPerDay" type="number" min={0} max={30} defaultValue={values.outreachPerDay} />
        </div>
        <div>
          <Label htmlFor="refresh" className="mb-2">
            Refresh articles after (days)
          </Label>
          <Input id="refresh" name="refreshAfterDays" type="number" min={60} max={730} defaultValue={values.refreshAfterDays} />
        </div>
      </div>

      <div className="space-y-3">
        {toggle('technicalFixes', 'Fix technical SEO', 'Titles, descriptions, alt text, redirects and AI-crawler access.')}
        {toggle('reviewReplies', 'Reply to Google reviews', 'A short, polite owner reply to each new review.')}
        {toggle('outreach', 'Link outreach', 'One-to-one emails from your own mailbox to sites that could link to you.')}
      </div>

      <div className="max-w-sm">
        <Label htmlFor="sender" className="mb-2">
          Outreach sign-off
        </Label>
        <Input id="sender" name="senderName" defaultValue={values.senderName} placeholder="e.g. Priya, Summit Roofing" />
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save settings'}
      </Button>
    </form>
  );
}
