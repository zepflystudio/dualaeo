'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { updatePlanAction } from './actions';

export type PlanRow = {
  id: string;
  key: string;
  name: string;
  description: string;
  priceUsd: number;
  priceInr: number;
  interval: 'ONE_TIME' | 'MONTHLY' | 'YEARLY';
  promptLimit: number;
  scanFrequency: 'ONCE' | 'WEEKLY' | 'MONTHLY';
  contentCredits: number;
  locations: number;
  engineIds: string[];
  stripePriceId: string;
  razorpayPlanId: string;
  active: boolean;
  workspaces: number;
};

export type EngineOption = { id: string; label: string };

export function PlanEditor({ plan, engines }: { plan: PlanRow; engines: EngineOption[] }) {
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string[]>(plan.engineIds);
  const [active, setActive] = useState(plan.active);
  const [interval, setInterval] = useState(plan.interval);
  const [frequency, setFrequency] = useState(plan.scanFrequency);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updatePlanAction({
        planId: plan.id,
        name: form.get('name'),
        description: form.get('description'),
        priceUsd: form.get('priceUsd'),
        priceInr: form.get('priceInr'),
        interval,
        promptLimit: form.get('promptLimit'),
        scanFrequency: frequency,
        contentCredits: form.get('contentCredits'),
        locations: form.get('locations'),
        engineIds: selected,
        stripePriceId: form.get('stripePriceId'),
        razorpayPlanId: form.get('razorpayPlanId'),
        active,
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{plan.name}</CardTitle>
            <CardDescription>
              key <code className="bg-muted rounded px-1">{plan.key}</code> ·{' '}
              {plan.workspaces} workspace(s) on this plan
            </CardDescription>
          </div>
          <span className="flex items-center gap-2">
            {!active ? <Badge variant="secondary">inactive</Badge> : null}
            <Switch checked={active} onCheckedChange={setActive} aria-label="Plan active" />
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <Label htmlFor={`name-${plan.id}`} className="mb-2">
                Name
              </Label>
              <Input id={`name-${plan.id}`} name="name" defaultValue={plan.name} required />
            </div>
            <div>
              <Label htmlFor={`priceUsd-${plan.id}`} className="mb-2">
                Price USD
              </Label>
              <Input
                id={`priceUsd-${plan.id}`}
                name="priceUsd"
                type="number"
                step="0.01"
                min="0"
                defaultValue={plan.priceUsd}
                required
              />
            </div>
            <div>
              <Label htmlFor={`priceInr-${plan.id}`} className="mb-2">
                Price INR
              </Label>
              <Input
                id={`priceInr-${plan.id}`}
                name="priceInr"
                type="number"
                step="0.01"
                min="0"
                defaultValue={plan.priceInr}
                required
              />
            </div>

            <div>
              <Label className="mb-2">Interval</Label>
              <Select
                value={interval}
                onValueChange={(value: string | null) =>
                  setInterval((value as PlanRow['interval']) ?? 'MONTHLY')
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ONE_TIME">One-time</SelectItem>
                  <SelectItem value="MONTHLY">Monthly</SelectItem>
                  <SelectItem value="YEARLY">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-2">Scan frequency</Label>
              <Select
                value={frequency}
                onValueChange={(value: string | null) =>
                  setFrequency((value as PlanRow['scanFrequency']) ?? 'WEEKLY')
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ONCE">Once</SelectItem>
                  <SelectItem value="WEEKLY">Weekly</SelectItem>
                  <SelectItem value="MONTHLY">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor={`promptLimit-${plan.id}`} className="mb-2">
                Prompt limit
              </Label>
              <Input
                id={`promptLimit-${plan.id}`}
                name="promptLimit"
                type="number"
                min="1"
                defaultValue={plan.promptLimit}
                required
              />
            </div>
            <div>
              <Label htmlFor={`contentCredits-${plan.id}`} className="mb-2">
                Content credits
              </Label>
              <Input
                id={`contentCredits-${plan.id}`}
                name="contentCredits"
                type="number"
                min="0"
                defaultValue={plan.contentCredits}
                required
              />
            </div>
            <div>
              <Label htmlFor={`locations-${plan.id}`} className="mb-2">
                Locations
              </Label>
              <Input
                id={`locations-${plan.id}`}
                name="locations"
                type="number"
                min="1"
                defaultValue={plan.locations}
                required
              />
            </div>
            <div>
              <Label htmlFor={`stripePriceId-${plan.id}`} className="mb-2">
                Stripe price id
              </Label>
              <Input
                id={`stripePriceId-${plan.id}`}
                name="stripePriceId"
                defaultValue={plan.stripePriceId}
                placeholder="price_..."
              />
            </div>
            <div>
              <Label htmlFor={`razorpayPlanId-${plan.id}`} className="mb-2">
                Razorpay plan id
              </Label>
              <Input
                id={`razorpayPlanId-${plan.id}`}
                name="razorpayPlanId"
                defaultValue={plan.razorpayPlanId}
                placeholder="plan_..."
              />
            </div>
          </div>

          <div>
            <Label htmlFor={`description-${plan.id}`} className="mb-2">
              Description
            </Label>
            <Textarea
              id={`description-${plan.id}`}
              name="description"
              rows={2}
              defaultValue={plan.description}
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Engines included</legend>
            <div className="flex flex-wrap gap-4">
              {engines.map((engine) => (
                <label key={engine.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={selected.includes(engine.id)}
                    onCheckedChange={(checked: boolean) =>
                      setSelected((current) =>
                        checked
                          ? [...new Set([...current, engine.id])]
                          : current.filter((id) => id !== engine.id),
                      )
                    }
                  />
                  {engine.label}
                </label>
              ))}
            </div>
          </fieldset>

          <Button type="submit" size="sm" disabled={pending}>
            {pending ? 'Saving…' : 'Save plan'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
