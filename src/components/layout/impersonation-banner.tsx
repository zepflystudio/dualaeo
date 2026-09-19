'use client';

import { useTransition } from 'react';
import { stopImpersonatingAction } from '@/app/(admin)/admin/clients/actions';

/** Always visible while impersonating, so it can never be forgotten about. */
export function ImpersonationBanner({ email }: { email: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="bg-destructive text-destructive-foreground flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 text-xs">
      <span>
        You are viewing the app as <strong>{email}</strong>. This is recorded in the audit log.
      </span>
      <button
        type="button"
        disabled={pending}
        className="underline underline-offset-2"
        onClick={() => startTransition(() => stopImpersonatingAction())}
      >
        {pending ? 'Stopping…' : 'Stop impersonating'}
      </button>
    </div>
  );
}
