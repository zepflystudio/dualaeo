'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { FreeCheckStatus } from '@/lib/free-check/report';

const STAGES = [
  'Generating the questions your buyers ask',
  'Asking ChatGPT',
  'Asking Perplexity',
  'Asking Google AI Overviews',
  'Reading your site, robots.txt and llms.txt',
  'Scoring the results',
];

/** Polls the status endpoint and reloads the page once the scan finishes. */
export function CheckProgress({
  leadId,
  businessName,
  domain,
  initial,
}: {
  leadId: string;
  businessName: string;
  domain: string;
  initial: FreeCheckStatus;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const tick = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      try {
        const response = await fetch(`/api/check/${leadId}/status`, { cache: 'no-store' });
        if (!response.ok) return;
        const next = (await response.json()) as FreeCheckStatus;
        if (cancelled) return;
        setStatus(next);
        if (next.status === 'COMPLETED' || next.status === 'PARTIAL') router.refresh();
      } catch {
        // Keep polling — a dropped request is not a failed scan.
      }
    };

    const interval = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [leadId, router]);

  const stageIndex = Math.min(STAGES.length - 1, Math.floor((status.progress / 100) * STAGES.length));

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="balance text-center text-3xl font-semibold tracking-tight">
        Checking what AI says about {businessName}
      </h1>
      <p className="text-muted-foreground mt-3 text-center">
        Asking real buyer questions about {domain}. This usually takes under a minute.
      </p>

      <Card className="mt-8">
        <CardContent className="pt-6">
          {/* A dial that fills as the scan lands, so the wait has something to watch. */}
          <div className="mb-6 flex justify-center">
            <div className="relative size-32">
              <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
                <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  className="stroke-primary transition-[stroke-dashoffset] duration-700 ease-out"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={2 * Math.PI * 52 * (1 - status.progress / 100)}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums">
                {Math.round(status.progress)}%
              </span>
            </div>
          </div>
          <Progress value={status.progress} />
          <p className="text-muted-foreground animate-pulse-soft mt-3 text-sm" aria-live="polite">
            {STAGES[stageIndex]}…
          </p>
          <ul className="mt-6 space-y-2 text-sm">
            {STAGES.map((stage, index) => (
              <li
                key={stage}
                className={index <= stageIndex ? 'text-foreground' : 'text-muted-foreground'}
              >
                {index < stageIndex ? '✓' : index === stageIndex ? '→' : '·'} {stage}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {elapsed > 90 && status.done === 0 ? (
        <p className="text-muted-foreground mt-6 text-center text-sm">
          This one is taking longer than usual. You can close this page — we email the report as
          soon as it is ready.
          {process.env.NODE_ENV === 'production' ? null : (
            <span className="mt-1 block">
              Nothing is processing the queue. Start the worker with{' '}
              <code className="bg-muted rounded px-1.5 py-0.5">pnpm worker</code>.
            </span>
          )}
        </p>
      ) : (
        <p className="text-muted-foreground mt-6 text-center text-sm">
          You can close this page — we email the report when it is ready.
        </p>
      )}
    </div>
  );
}
