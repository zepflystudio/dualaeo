'use client';

import { ExternalLink } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ProviderDefinition } from '@/lib/providers';
import { saveProviderAction, testProviderAction } from './actions';

export type ProviderCardState = {
  definition: ProviderDefinition;
  /** Masked values only — a stored secret never reaches the browser. */
  masked: Record<string, string>;
  status: 'NOT_SET' | 'CONNECTED' | 'ERROR';
  lastTestedAt: string | null;
  lastTestResult: string | null;
};

const STATUS_LABEL: Record<ProviderCardState['status'], string> = {
  CONNECTED: 'Connected',
  NOT_SET: 'Not set',
  ERROR: 'Error',
};

function StatusPill({ status }: { status: ProviderCardState['status'] }) {
  const variant =
    status === 'CONNECTED' ? 'default' : status === 'ERROR' ? 'destructive' : 'secondary';
  return <Badge variant={variant}>{STATUS_LABEL[status]}</Badge>;
}

export function ProviderCard({ state }: { state: ProviderCardState }) {
  const { definition, masked } = state;
  const [pending, startTransition] = useTransition();
  const [testing, setTesting] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values: Record<string, string> = {};
    for (const field of definition.fields) {
      const raw = form.get(field.name);
      // An untouched secret field submits empty and keeps the stored value.
      values[field.name] = typeof raw === 'string' ? raw : '';
    }
    const element = event.currentTarget;

    startTransition(async () => {
      const result = await saveProviderAction({ provider: definition.key, values });
      if (result.ok) {
        toast.success(result.message);
        element.reset();
      } else {
        toast.error(result.message);
      }
    });
  }

  async function onTest() {
    setTesting(true);
    const result = await testProviderAction({ provider: definition.key });
    setTesting(false);
    if (result.ok) toast.success(`${definition.label}: ${result.message}`);
    else toast.error(`${definition.label}: ${result.message}`);
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              {definition.label}
              <StatusPill status={state.status} />
            </CardTitle>
            <CardDescription>{definition.purpose}</CardDescription>
          </div>
          <a
            href={definition.dashboardUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
          >
            Provider dashboard <ExternalLink className="size-3" />
          </a>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {definition.fields.map((field) => {
              const stored = masked[field.name];
              const id = `${definition.key}-${field.name}`;
              return (
                <div
                  key={field.name}
                  className={field.type === 'textarea' ? 'sm:col-span-2' : undefined}
                >
                  <Label htmlFor={id} className="mb-2 flex items-center gap-2">
                    {field.label}
                    {field.required ? null : (
                      <span className="text-muted-foreground text-xs">optional</span>
                    )}
                  </Label>
                  {field.type === 'textarea' ? (
                    <Textarea id={id} name={field.name} rows={3} defaultValue={stored ?? ''} />
                  ) : (
                    <Input
                      id={id}
                      name={field.name}
                      type={field.secret ? 'password' : 'text'}
                      placeholder={stored || field.placeholder || ''}
                      autoComplete="off"
                    />
                  )}
                  {field.help ? (
                    <p className="text-muted-foreground mt-1 text-xs">{field.help}</p>
                  ) : null}
                  {field.secret && stored ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      Stored: {stored} — leave blank to keep it.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onTest}
              disabled={testing || !definition.testable}
              title={definition.testDescription}
            >
              {testing ? 'Testing…' : 'Test connection'}
            </Button>
            <span className="text-muted-foreground text-xs">
              {state.lastTestedAt
                ? `Last tested ${state.lastTestedAt} — ${state.lastTestResult ?? '—'}`
                : definition.testable
                  ? `Test: ${definition.testDescription.toLowerCase()}`
                  : 'No test endpoint for this provider.'}
            </span>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
