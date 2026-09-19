'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { retireModelPriceAction, upsertModelPriceAction } from './actions';

export type PriceRow = {
  id: string;
  provider: string;
  model: string;
  inputPer1M: number;
  outputPer1M: number;
  perRequest: number;
  per1kRequests: number;
  effectiveFrom: string;
  usedByEngine: boolean;
};

const RATE_FIELDS = [
  { name: 'inputPer1M', label: 'Input / 1M tokens' },
  { name: 'outputPer1M', label: 'Output / 1M tokens' },
  { name: 'perRequest', label: 'Per request' },
  { name: 'per1kRequests', label: 'Per 1k requests' },
] as const;

function PriceForm({
  initial,
  onDone,
}: {
  initial?: Partial<PriceRow>;
  onDone?: () => void;
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const element = event.currentTarget;
    startTransition(async () => {
      const result = await upsertModelPriceAction(Object.fromEntries(form.entries()));
      if (result.ok) {
        toast.success(result.message);
        if (!initial?.id) element.reset();
        onDone?.();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
      <div className="sm:col-span-1">
        <Label htmlFor={`provider-${initial?.id ?? 'new'}`} className="mb-2">
          Provider
        </Label>
        <Input
          id={`provider-${initial?.id ?? 'new'}`}
          name="provider"
          defaultValue={initial?.provider ?? ''}
          placeholder="openrouter"
          required
        />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`model-${initial?.id ?? 'new'}`} className="mb-2">
          Model
        </Label>
        <Input
          id={`model-${initial?.id ?? 'new'}`}
          name="model"
          defaultValue={initial?.model ?? ''}
          placeholder="openai/gpt-4o-mini"
          required
        />
      </div>
      {RATE_FIELDS.map((field) => (
        <div key={field.name}>
          <Label htmlFor={`${field.name}-${initial?.id ?? 'new'}`} className="mb-2 text-xs">
            {field.label}
          </Label>
          <Input
            id={`${field.name}-${initial?.id ?? 'new'}`}
            name={field.name}
            type="number"
            step="0.000001"
            min="0"
            defaultValue={initial?.[field.name] ?? 0}
            required
          />
        </div>
      ))}
      <div className="sm:col-span-3 lg:col-span-6">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Saving…' : initial?.id ? 'Save new rate' : 'Add price'}
        </Button>
      </div>
    </form>
  );
}

export function PriceTable({ rows }: { rows: PriceRow[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Current rates</CardTitle>
          <CardDescription>
            Editing a rate closes the current row and starts a new one, so past cost rows keep the
            price they were charged at.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Model</TableHead>
                <TableHead className="text-right">In / 1M</TableHead>
                <TableHead className="text-right">Out / 1M</TableHead>
                <TableHead className="text-right">Per req</TableHead>
                <TableHead className="text-right">Per 1k</TableHead>
                <TableHead>Since</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.provider}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.model}
                    {row.usedByEngine ? null : (
                      <span className="text-muted-foreground ml-2">(unused)</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    ${row.inputPer1M.toFixed(4)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    ${row.outputPer1M.toFixed(4)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    ${row.perRequest.toFixed(4)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    ${row.per1kRequests.toFixed(4)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {row.effectiveFrom}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(editing === row.id ? null : row.id)}
                    >
                      {editing === row.id ? 'Cancel' : 'Edit'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await retireModelPriceAction({ id: row.id });
                          if (result.ok) toast.success(result.message);
                          else toast.error(result.message);
                        })
                      }
                    >
                      Retire
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground text-center">
                    No prices yet — calls would be metered at $0.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>

          {editing ? (
            <div className="bg-muted/40 mt-6 rounded-lg border p-4">
              <p className="mb-4 text-sm font-medium">New rate for this model</p>
              <PriceForm
                initial={rows.find((row) => row.id === editing)}
                onDone={() => setEditing(null)}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a model price</CardTitle>
          <CardDescription>
            A model with no price is metered at $0 — add every model an engine uses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PriceForm />
        </CardContent>
      </Card>
    </div>
  );
}
