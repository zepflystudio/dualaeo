'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { TableCell, TableRow } from '@/components/ui/table';
import { toggleEngineAction, updateEngineAction } from '../plans/actions';

export type EngineRowData = {
  id: string;
  key: string;
  displayName: string;
  provider: string;
  model: string;
  weight: number;
  sortOrder: number;
  enabled: boolean;
  supportsCitations: boolean;
  hasPrice: boolean;
};

export function EngineRow({ engine }: { engine: EngineRowData }) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateEngineAction({
        engineId: engine.id,
        displayName: form.get('displayName'),
        provider: form.get('provider'),
        model: form.get('model'),
        weight: form.get('weight'),
        sortOrder: form.get('sortOrder'),
        enabled: engine.enabled,
        supportsCitations: form.get('supportsCitations') === 'on',
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <TableRow>
      <TableCell className="align-top">
        <form id={`engine-${engine.id}`} onSubmit={onSubmit} className="grid gap-2">
          <Input name="displayName" defaultValue={engine.displayName} className="w-44" />
          <code className="text-muted-foreground text-xs">{engine.key}</code>
        </form>
      </TableCell>
      <TableCell className="align-top">
        <Input form={`engine-${engine.id}`} name="provider" defaultValue={engine.provider} className="w-32" />
      </TableCell>
      <TableCell className="align-top">
        <Input form={`engine-${engine.id}`} name="model" defaultValue={engine.model} className="w-56" />
        {!engine.hasPrice ? (
          <p className="text-destructive mt-1 text-xs">No ModelPrice — metered at $0.</p>
        ) : null}
      </TableCell>
      <TableCell className="align-top">
        <Input
          form={`engine-${engine.id}`}
          name="weight"
          type="number"
          min="0"
          max="10"
          defaultValue={engine.weight}
          className="w-20"
        />
      </TableCell>
      <TableCell className="align-top">
        <Input
          form={`engine-${engine.id}`}
          name="sortOrder"
          type="number"
          min="0"
          defaultValue={engine.sortOrder}
          className="w-20"
        />
      </TableCell>
      <TableCell className="align-top">
        <Label className="flex items-center gap-2 text-xs">
          <input
            form={`engine-${engine.id}`}
            type="checkbox"
            name="supportsCitations"
            defaultChecked={engine.supportsCitations}
            className="accent-primary"
          />
          cites sources
        </Label>
      </TableCell>
      <TableCell className="align-top">
        <Switch
          checked={engine.enabled}
          disabled={pending}
          onCheckedChange={(checked: boolean) =>
            startTransition(async () => {
              const result = await toggleEngineAction({ engineId: engine.id, enabled: checked });
              if (result.ok) toast.success(result.message);
              else toast.error(result.message);
            })
          }
        />
      </TableCell>
      <TableCell className="text-right align-top">
        <Button type="submit" form={`engine-${engine.id}`} size="sm" variant="outline" disabled={pending}>
          Save
        </Button>
      </TableCell>
    </TableRow>
  );
}
