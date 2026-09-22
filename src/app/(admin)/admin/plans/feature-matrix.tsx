'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { PlanCards } from '@/components/pricing/plan-cards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { featureLabel } from '@/lib/plan-format';
import type { PricingCard } from '@/lib/pricing';
import { saveMatrixAction } from './catalog-actions';

export type MatrixFeature = {
  key: string;
  name: string;
  kind: 'BOOLEAN' | 'LIMIT' | 'TEXT';
  unit: string | null;
  group: string;
  showOnPricing: boolean;
};

export type MatrixPlan = {
  id: string;
  key: string;
  name: string;
  subscribers: number;
  card: Omit<PricingCard, 'features'>;
};

export type MatrixCell = {
  enabled: boolean;
  limitValue: number | null;
  textValue: string | null;
  highlight: boolean;
};

type Cells = Record<string, MatrixCell>;
const cellKey = (planId: string, featureKey: string) => `${planId}:${featureKey}`;
const EMPTY: MatrixCell = { enabled: false, limitValue: null, textValue: null, highlight: false };

export function FeatureMatrix({
  plans,
  features,
  initial,
}: {
  plans: MatrixPlan[];
  features: MatrixFeature[];
  initial: Cells;
}) {
  const [cells, setCells] = useState<Cells>(initial);
  const [scope, setScope] = useState<'renewal' | 'now'>('renewal');
  const [preview, setPreview] = useState(false);
  const [pending, startTransition] = useTransition();

  const dirtyPlans = useMemo(() => {
    const dirty = new Set<string>();
    for (const [key, cell] of Object.entries(cells)) {
      if (JSON.stringify(cell) !== JSON.stringify(initial[key] ?? EMPTY)) dirty.add(key.split(':')[0]);
    }
    return dirty;
  }, [cells, initial]);

  const affected = plans.filter((plan) => dirtyPlans.has(plan.id)).reduce((sum, plan) => sum + plan.subscribers, 0);

  function update(planId: string, featureKey: string, patch: Partial<MatrixCell>) {
    setCells((current) => {
      const key = cellKey(planId, featureKey);
      return { ...current, [key]: { ...(current[key] ?? EMPTY), ...patch } };
    });
  }

  const previewCards: PricingCard[] = plans.map((plan) => ({
    ...plan.card,
    features: features
      .filter((feature) => feature.showOnPricing)
      .map((feature) => {
        const cell = cells[cellKey(plan.id, feature.key)];
        return { label: featureLabel(feature, cell), highlight: Boolean(cell?.highlight), group: feature.group };
      })
      .filter((row): row is { label: string; highlight: boolean; group: string } => row.label !== null),
  }));

  function save() {
    const payload = Object.entries(cells).map(([key, cell]) => {
      const [planId, featureKey] = key.split(':');
      return { planId, featureKey, ...cell };
    });
    startTransition(async () => {
      const result = await saveMatrixAction({ cells: payload, scope });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-3 text-left font-medium">Feature</th>
              {plans.map((plan) => (
                <th key={plan.id} className="p-3 text-left font-medium">
                  {plan.name}
                  <span className="text-muted-foreground block text-xs font-normal">{plan.subscribers} live</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {features.map((feature) => (
              <tr key={feature.key}>
                <td className="p-3">
                  <span className="font-medium">{feature.name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {feature.key} · {feature.kind.toLowerCase()}
                    {feature.unit ? ` · ${feature.unit}` : ''}
                  </span>
                </td>
                {plans.map((plan) => {
                  const cell = cells[cellKey(plan.id, feature.key)] ?? EMPTY;
                  const id = `${plan.id}-${feature.key}`;
                  return (
                    <td key={plan.id} className="p-3 align-top">
                      <label className="flex items-center gap-2" htmlFor={`${id}-on`}>
                        <input
                          id={`${id}-on`}
                          type="checkbox"
                          className="accent-primary"
                          checked={cell.enabled}
                          onChange={(event) => update(plan.id, feature.key, { enabled: event.target.checked })}
                        />
                        <span className="text-xs">Included</span>
                      </label>
                      {feature.kind === 'LIMIT' && cell.enabled ? (
                        <div className="mt-2 space-y-1">
                          <Input
                            aria-label={`${feature.name} limit for ${plan.name}`}
                            type="number"
                            min={0}
                            className="h-8 w-24"
                            disabled={cell.limitValue === null}
                            value={cell.limitValue ?? ''}
                            onChange={(event) =>
                              update(plan.id, feature.key, { limitValue: event.target.value === '' ? 0 : Number(event.target.value) })
                            }
                          />
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              className="accent-primary"
                              checked={cell.limitValue === null}
                              onChange={(event) => update(plan.id, feature.key, { limitValue: event.target.checked ? null : 0 })}
                            />
                            Unlimited
                          </label>
                        </div>
                      ) : null}
                      {feature.kind !== 'LIMIT' && cell.enabled ? (
                        <Input
                          aria-label={`${feature.name} note for ${plan.name}`}
                          className="mt-2 h-8 w-28"
                          placeholder={feature.kind === 'TEXT' ? 'Value' : 'Note'}
                          value={cell.textValue ?? ''}
                          onChange={(event) => update(plan.id, feature.key, { textValue: event.target.value || null })}
                        />
                      ) : null}
                      {cell.enabled ? (
                        <label className="mt-2 flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            className="accent-primary"
                            checked={cell.highlight}
                            onChange={(event) => update(plan.id, feature.key, { highlight: event.target.checked })}
                          />
                          Highlight
                        </label>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <fieldset className="flex flex-wrap items-center gap-4 text-sm">
        <legend className="sr-only">Who gets the change</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="scope" className="accent-primary" checked={scope === 'renewal'} onChange={() => setScope('renewal')} />
          Apply at their next renewal (default)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="scope" className="accent-primary" checked={scope === 'now'} onChange={() => setScope('now')} />
          Apply to existing subscribers now
        </label>
        <span className="text-muted-foreground">
          {dirtyPlans.size === 0 ? 'No unsaved changes.' : `${dirtyPlans.size} plan(s) changed · ${affected} live subscriber(s) affected.`}
        </span>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button onClick={save} disabled={pending || dirtyPlans.size === 0}>
          {pending ? 'Saving…' : 'Save features'}
        </Button>
        <Button variant="outline" onClick={() => setPreview((value) => !value)}>
          {preview ? 'Hide preview' : 'Preview pricing page'}
        </Button>
      </div>

      {preview ? (
        <div className="rounded-lg border p-4">
          <p className="text-muted-foreground mb-4 text-xs">Preview with unsaved changes (public plans, USD).</p>
          <PlanCards plans={previewCards.filter((card) => plans.find((plan) => plan.key === card.key))} />
        </div>
      ) : null}
    </div>
  );
}
