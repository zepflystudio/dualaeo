'use client';

import { useEffect, useRef } from 'react';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';

/** Turnstile loads only once the visitor focuses the form (spec 11.7). */
export function TurnstileLazy({ siteKey }: { siteKey: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form) return;
    const load = () => {
      if (document.querySelector(`script[src="${SRC}"]`)) return;
      const script = document.createElement('script');
      script.src = SRC;
      script.async = true;
      document.head.appendChild(script);
    };
    form.addEventListener('focusin', load, { once: true });
    return () => form.removeEventListener('focusin', load);
  }, []);

  return <div ref={ref} className="cf-turnstile min-h-[65px]" data-sitekey={siteKey} />;
}
