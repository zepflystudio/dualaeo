'use client';

import dynamic from 'next/dynamic';

/**
 * The toast container, fetched after hydration instead of with the page.
 *
 * Every toast in the app is raised from a submit or click handler, never on
 * mount, so a container that appears a moment after hydration behaves exactly
 * like one that ships with the first bundle — and the marketing pages, which
 * raise no toasts at all, stop paying ~36 kB for the library.
 */
const Toaster = dynamic(() => import('./sonner').then((module) => module.Toaster), { ssr: false });

export function ToastHost() {
  return <Toaster richColors closeButton />;
}
