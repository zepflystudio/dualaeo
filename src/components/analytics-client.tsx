'use client';

import { useEffect } from 'react';
import type { AnalyticsConfig } from '@/lib/observability';

/**
 * PostHog is loaded at runtime rather than bundled, so a deployment with no
 * analytics key ships no analytics code at all.
 */
export function AnalyticsClient({
  posthog,
  nonce,
}: {
  posthog: AnalyticsConfig;
  nonce?: string;
}) {
  useEffect(() => {
    if (!posthog) return;
    let cancelled = false;

    void import('posthog-js').then(({ default: client }) => {
      if (cancelled) return;
      client.init(posthog.key, {
        api_host: posthog.host,
        capture_pageview: true,
        capture_pageleave: true,
        persistence: 'localStorage+cookie',
        // Never record what people type into the free check or checkout.
        mask_all_text: false,
        autocapture: { dom_event_allowlist: ['click'] },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [posthog]);

  // The nonce keeps any script PostHog injects inside our CSP.
  return nonce ? <meta name="csp-nonce" content={nonce} /> : null;
}
