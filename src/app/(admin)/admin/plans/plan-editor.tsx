'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  migrateSubscribersAction,
  reorderPlansAction,
  savePlanAction,
  savePricesAction,
  syncPricesAction,
  type CatalogResult,
} from './catalog-actions';

export type EditorPrice = {
  id: string | null;
  currency: string;
  interval: 'MONTH' | 'YEAR' | 'ONCE';
  amount: number;
  billingMode: 'SUBSCRIPTION' | 'PAYMENT_LINK';
  active: boolean;
  razorpayPlanId: string | null;
  grandfathered: number;
};

export type EditorPlan = {
  id: string;
  key: string;
  name: string;
  tagline: string;
  description: string;
  badge: string;
  kind: 'ONE_TIME' | 'RECURRING' | 'FREE';
  group: 'DIY' | 'DONE_FOR_YOU' | 'AUDIT' | 'FREE';
  ctaLabel: string;
  trialDays: number;
  isPublic: boolean;
  selfServe: boolean;
  bookCall: boolean;
  annualEnabled: boolean;
  active: boolean;
  subscribers: number;
  prices: EditorPrice[];
};

function useAction() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<CatalogResult>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  return { pending, run };
}

/** Drag rows (or use the arrows) to set the order plans appear in everywhere. */
export function PlanOrder({ plans }: { plans: { id: string; name: string }[] }) {
  const [order, setOrder] = useState(plans);
  const [dragging, setDragging] = useState<number | null>(null);
  const { pending, run } = useAction();

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
  }

  return (
    <div className="space-y-3">
      <ol className="divide-y rounded-lg border">
        {order.map((plan, index) => (
          <li
            key={plan.id}
            draggable
            onDragStart={() => setDragging(index)}
            onDragOver={(event) => {
              event.preventDefault();
              if (dragging !== null && dragging !== index) {
                move(dragging, index);
                setDragging(index);
              }
            }}
            onDragEnd={() => setDragging(null)}
            className={`flex cursor-grab items-center justify-between gap-3 p-3 text-sm ${dragging === index ? 'bg-muted' : ''}`}
          >
            <span>
              <span className="text-muted-foreground mr-2 tabular-nums">{index + 1}.</span>
              {plan.name}
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" aria-label={`Move ${plan.name} up`} onClick={() => move(index, index - 1)}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Move ${plan.name} down`} onClick={() => move(index, index + 1)}>
                ↓
              </Button>
            </span>
          </li>
        ))}
      </ol>
      <Button size="sm" disabled={pending} onClick={() => run(() => reorderPlansAction({ planIds: order.map((plan) => plan.id) }))}>
        Save order
      </Button>
    </div>
  );
}

function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="accent-primary" />
      {label}
    </label>
  );
}

/** Create (plan = null) or edit a plan's own fields. */
export function PlanFields({ plan }: { plan: EditorPlan | null }) {
  const { pending, run } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() =>
      savePlanAction({
        planId: plan?.id,
        key: form.get('key'),
        name: form.get('name'),
        tagline: form.get('tagline'),
        description: form.get('description'),
        badge: form.get('badge'),
        kind: form.get('kind'),
        group: form.get('group'),
        ctaLabel: form.get('ctaLabel'),
        trialDays: form.get('trialDays'),
        isPublic: form.get('isPublic') === 'on',
        selfServe: form.get('selfServe') === 'on',
        bookCall: form.get('bookCall') === 'on',
        annualEnabled: form.get('annualEnabled') === 'on',
        active: form.get('active') === 'on',
      }),
    );
  }

  const id = plan?.id ?? 'new';
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${id}-name`} className="mb-1">Name</Label>
        <Input id={`${id}-name`} name="name" defaultValue={plan?.name ?? ''} required />
      </div>
      <div>
        <Label htmlFor={`${id}-key`} className="mb-1">Slug</Label>
        <Input id={`${id}-key`} name="key" defaultValue={plan?.key ?? ''} required readOnly={Boolean(plan)} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`${id}-tagline`} className="mb-1">Tagline</Label>
        <Input id={`${id}-tagline`} name="tagline" defaultValue={plan?.tagline ?? ''} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`${id}-description`} className="mb-1">Description</Label>
        <Textarea id={`${id}-description`} name="description" defaultValue={plan?.description ?? ''} rows={2} />
      </div>
      <div>
        <Label htmlFor={`${id}-kind`} className="mb-1">Type</Label>
        <NativeSelect id={`${id}-kind`} name="kind" defaultValue={plan?.kind === 'ONE_TIME' ? 'ONE_TIME' : 'RECURRING'}>
          <option value="RECURRING">Subscription</option>
          <option value="ONE_TIME">One-time</option>
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor={`${id}-group`} className="mb-1">Group</Label>
        <NativeSelect id={`${id}-group`} name="group" defaultValue={plan?.group === 'FREE' ? 'DIY' : (plan?.group ?? 'DIY')}>
          <option value="DIY">Do it yourself</option>
          <option value="DONE_FOR_YOU">Done for you</option>
          <option value="AUDIT">Audit</option>
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor={`${id}-badge`} className="mb-1">Badge</Label>
        <Input id={`${id}-badge`} name="badge" defaultValue={plan?.badge ?? ''} placeholder="Most popular" />
      </div>
      <div>
        <Label htmlFor={`${id}-cta`} className="mb-1">Button label</Label>
        <Input id={`${id}-cta`} name="ctaLabel" defaultValue={plan?.ctaLabel ?? 'Start now'} />
      </div>
      <div>
        <Label htmlFor={`${id}-trial`} className="mb-1">Trial days</Label>
        <Input id={`${id}-trial`} name="trialDays" type="number" min={0} defaultValue={plan?.trialDays ?? 0} />
      </div>
      <div className="flex flex-wrap items-end gap-4 sm:col-span-2">
        <Toggle name="isPublic" label="Show on pricing page" defaultChecked={plan?.isPublic ?? true} />
        <Toggle name="selfServe" label="Start now (checkout)" defaultChecked={plan?.selfServe ?? true} />
        <Toggle name="bookCall" label="Book a call" defaultChecked={plan?.bookCall ?? false} />
        <Toggle name="annualEnabled" label="Yearly billing" defaultChecked={plan?.annualEnabled ?? true} />
        <Toggle name="active" label="Active (untick to archive)" defaultChecked={plan?.active ?? true} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          {plan ? 'Save plan' : 'Create plan'}
        </Button>
      </div>
    </form>
  );
}

const CURRENCIES = ['USD', 'GBP', 'CAD', 'AUD', 'EUR', 'AED'];

/** Per-currency prices. A changed amount needs a new Razorpay plan; old subscribers keep theirs. */
export function PriceTable({ plan }: { plan: EditorPlan }) {
  const intervals: EditorPrice['interval'][] = plan.kind === 'ONE_TIME' ? ['ONCE'] : plan.annualEnabled ? ['MONTH', 'YEAR'] : ['MONTH'];
  const initial: EditorPrice[] = CURRENCIES.flatMap((currency) =>
    intervals.map(
      (interval) =>
        plan.prices.find((price) => price.currency === currency && price.interval === interval) ?? {
          id: null,
          currency,
          interval,
          amount: 0,
          billingMode: 'SUBSCRIPTION' as const,
          active: false,
          razorpayPlanId: null,
          grandfathered: 0,
        },
    ),
  );
  const [rows, setRows] = useState(initial);
  const { pending, run } = useAction();

  function patch(index: number, change: Partial<EditorPrice>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground text-left text-xs">
              <th className="py-2">Currency</th>
              <th>Interval</th>
              <th>Amount</th>
              {plan.kind === 'RECURRING' ? <th>Billing</th> : null}
              <th>Active</th>
              <th>Gateway plan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.currency}-${row.interval}`} className="border-t">
                <td className="py-2">{row.currency}</td>
                <td>{row.interval.toLowerCase()}</td>
                <td>
                  <Input
                    aria-label={`${row.currency} ${row.interval} amount`}
                    type="number"
                    min={0}
                    step="0.01"
                    className="h-8 w-28"
                    value={row.amount}
                    onChange={(event) => patch(index, { amount: Number(event.target.value) })}
                  />
                </td>
                {plan.kind === 'RECURRING' ? (
                  <td>
                    <NativeSelect
                      aria-label={`${row.currency} billing mode`}
                      value={row.billingMode}
                      onChange={(event) => patch(index, { billingMode: event.target.value as EditorPrice['billingMode'] })}
                    >
                      <option value="SUBSCRIPTION">Subscription</option>
                      <option value="PAYMENT_LINK">Payment link</option>
                    </NativeSelect>
                  </td>
                ) : null}
                <td>
                  <input
                    type="checkbox"
                    aria-label={`${row.currency} ${row.interval} active`}
                    className="accent-primary"
                    checked={row.active}
                    onChange={(event) => patch(index, { active: event.target.checked })}
                  />
                </td>
                <td className="text-muted-foreground text-xs">
                  {row.interval === 'ONCE' || row.billingMode === 'PAYMENT_LINK' ? 'order' : row.razorpayPlanId ?? 'not synced'}
                  {row.grandfathered > 0 && row.id ? (
                    <Button
                      size="sm"
                      variant="link"
                      disabled={pending}
                      onClick={() => run(() => migrateSubscribersAction({ priceId: row.id }))}
                    >
                      Migrate {row.grandfathered} subscriber(s)
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() =>
              savePricesAction({
                planId: plan.id,
                prices: rows
                  .filter((row) => row.id || row.active)
                  .map((row) => ({
                    id: row.id ?? undefined,
                    currency: row.currency,
                    interval: row.interval,
                    amount: row.amount,
                    billingMode: row.billingMode,
                    active: row.active,
                  })),
              }),
            )
          }
        >
          Save prices
        </Button>
        {plan.kind === 'RECURRING' ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => syncPricesAction({ planId: plan.id }))}>
            Sync to Razorpay
          </Button>
        ) : null}
        {plan.subscribers > 0 ? <Badge variant="secondary">{plan.subscribers} live subscribers</Badge> : null}
      </div>
    </div>
  );
}
