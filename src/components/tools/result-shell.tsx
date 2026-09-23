import { Check, X } from 'lucide-react';

/**
 * The shared look for every tool result: a score dial, then the checks as
 * cards that fade up one after another. `data-reveal` is picked up by the
 * page's IntersectionObserver, so no extra JavaScript ships for this.
 */
export function ScoreHeader({
  score,
  label,
  note,
}: {
  score: number;
  label: string;
  note?: string;
}) {
  const circumference = 2 * Math.PI * 34;
  const tone = score >= 80 ? 'stroke-primary' : score >= 50 ? 'stroke-amber-500' : 'stroke-destructive';

  return (
    <div data-reveal className="bg-muted/40 flex flex-wrap items-center gap-5 rounded-2xl border p-5">
      <div className="relative size-24 shrink-0">
        <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r="34" fill="none" strokeWidth="8" className="stroke-border" />
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            className={tone}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - Math.max(0, Math.min(100, score)) / 100)}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums">
          {score}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-lg font-semibold">{label}</p>
        {note ? <p className="text-muted-foreground mt-1 text-sm">{note}</p> : null}
      </div>
    </div>
  );
}

export function CheckList({
  checks,
}: {
  checks: { label: string; passed: boolean; fix?: string }[];
}) {
  return (
    <ul className="space-y-2.5">
      {checks.map((check, index) => (
        <li
          key={check.label}
          data-reveal
          data-reveal-delay={Math.min(index * 50, 400)}
          className="bg-card flex items-start gap-3 rounded-xl border p-4 shadow-sm shadow-black/5 transition-shadow duration-200 hover:shadow-md"
        >
          <span
            className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
              check.passed ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'
            }`}
          >
            {check.passed ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium">{check.label}</span>
            {check.passed ? null : (
              <span className="text-muted-foreground mt-1 block text-sm">{check.fix}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
