'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setHourlyRateAction } from './actions';

export function HourlyRateForm({ rate }: { rate: number }) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await setHourlyRateAction({ rate: form.get('rate') });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 border-t pt-4">
      <div>
        <Label htmlFor="rate" className="mb-2">
          Team hourly rate (USD)
        </Label>
        <Input
          id="rate"
          name="rate"
          type="number"
          step="1"
          min="0"
          defaultValue={rate}
          className="w-32"
        />
      </div>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? 'Saving…' : 'Save rate'}
      </Button>
      <p className="text-muted-foreground text-xs">
        Used to turn logged task time into a cost in the margin column.
      </p>
    </form>
  );
}
