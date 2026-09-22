'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { addFeatureAction } from './catalog-actions';

/** New features start switched off everywhere; tick them in the matrix. */
export function AddFeatureForm() {
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    startTransition(async () => {
      const result = await addFeatureAction({
        key: form.get('key'),
        name: form.get('name'),
        description: form.get('description'),
        kind: form.get('kind'),
        unit: form.get('unit'),
        group: form.get('group'),
        metered: form.get('metered') === 'on',
        showOnPricing: form.get('showOnPricing') === 'on',
      });
      if (result.ok) {
        toast.success(result.message);
        formElement.reset();
      } else toast.error(result.message);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <div>
        <Label htmlFor="feature-key" className="mb-1">Key</Label>
        <Input id="feature-key" name="key" placeholder="priority_scans" required />
      </div>
      <div>
        <Label htmlFor="feature-name" className="mb-1">Name</Label>
        <Input id="feature-name" name="name" required />
      </div>
      <div>
        <Label htmlFor="feature-unit" className="mb-1">Unit</Label>
        <Input id="feature-unit" name="unit" placeholder="per month" />
      </div>
      <div>
        <Label htmlFor="feature-kind" className="mb-1">Kind</Label>
        <NativeSelect id="feature-kind" name="kind" defaultValue="BOOLEAN">
          <option value="BOOLEAN">Yes / no</option>
          <option value="LIMIT">Limit</option>
          <option value="TEXT">Text</option>
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="feature-group" className="mb-1">Group</Label>
        <NativeSelect id="feature-group" name="group" defaultValue="Tracking">
          {['Tracking', 'Fixes', 'Done-for-you', 'Reports', 'Team', 'Support'].map((group) => (
            <option key={group} value={group}>
              {group}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="feature-description" className="mb-1">Description</Label>
        <Input id="feature-description" name="description" />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="metered" className="accent-primary" /> Used up per billing period
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="showOnPricing" defaultChecked className="accent-primary" /> Show on pricing page
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          Add feature
        </Button>
      </div>
    </form>
  );
}
