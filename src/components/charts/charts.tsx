import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The chart set both dashboards share. Inline SVG, server-rendered, no charting
 * library — so a card costs no client JavaScript and cannot shift the layout.
 */

export type Point = { label: string; value: number };

/** A tile: one number, what it means, and how it moved. */
export function Stat({
  label,
  value,
  hint,
  delta,
  spark,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  /** Percentage change against the previous period. */
  delta?: number | null;
  spark?: number[];
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'good' | 'bad';
}) {
  const toneClass = tone === 'good' ? 'text-primary' : tone === 'bad' ? 'text-destructive' : 'text-foreground';

  return (
    <Card className="shadow-sm shadow-black/5 transition-shadow duration-200 hover:shadow-md">
      <CardHeader className="pb-1">
        <div className="flex items-center justify-between gap-2">
          <CardDescription>{label}</CardDescription>
          {Icon ? (
            <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg">
              <Icon className="size-4" />
            </span>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        <p className={`text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">
            {delta === undefined || delta === null ? (
              hint
            ) : (
              <span className="inline-flex items-center gap-1">
                <Delta value={delta} />
                {hint ? <span className="text-muted-foreground">{hint}</span> : null}
              </span>
            )}
          </p>
          {spark && spark.length > 1 ? <Sparkline values={spark} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function Delta({ value }: { value: number }) {
  const rounded = Math.round(value);
  const Icon = rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : ArrowRight;
  const tone = rounded > 0 ? 'text-primary' : rounded < 0 ? 'text-destructive' : 'text-muted-foreground';
  return (
    <span className={`inline-flex items-center gap-0.5 font-medium ${tone}`}>
      <Icon className="size-3.5" aria-hidden />
      {rounded > 0 ? '+' : ''}
      {rounded}%
    </span>
  );
}

/** A tiny trend line for the corner of a tile. */
export function Sparkline({ values, width = 68, height = 22 }: { values: number[]; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = width / Math.max(1, values.length - 1);
  const points = values.map((value, index) => `${index * step},${height - ((value - min) / span) * height}`);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden className="text-primary shrink-0">
      <polyline points={points.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A labelled bar chart — the workhorse for "by day" and "by plan". */
export function BarChart({
  points,
  height = 160,
  format = (value: number) => String(Math.round(value)),
}: {
  points: Point[];
  height?: number;
  format?: (value: number) => string;
}) {
  if (points.length === 0) return <Empty />;
  const max = Math.max(...points.map((point) => point.value), 1);

  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {points.map((point) => (
          <div key={point.label} className="group/bar flex h-full flex-1 flex-col justify-end" title={`${point.label}: ${format(point.value)}`}>
            <div
              className="bg-primary/75 group-hover/bar:bg-primary min-h-1 w-full rounded-t-md transition-all duration-200"
              style={{ height: `${Math.max(2, (point.value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="text-muted-foreground mt-2 flex justify-between text-[11px]">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

/** A smooth area line, for a score or a revenue trend. */
export function AreaChart({ points, height = 180 }: { points: Point[]; height?: number }) {
  if (points.length < 2) return <Empty />;
  const width = 600;
  const max = Math.max(...points.map((point) => point.value), 1);
  const min = Math.min(...points.map((point) => point.value), 0);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((point, index) => ({
    x: index * step,
    y: height - ((point.value - min) / span) * (height - 24) - 12,
  }));
  const line = coords.map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="text-primary h-auto w-full" role="img" aria-label="Trend over time">
        <defs>
          <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((fraction) => (
          <line
            key={fraction}
            x1="0"
            x2={width}
            y1={height * fraction}
            y2={height * fraction}
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeDasharray="4 6"
          />
        ))}
        <path d={area} fill="url(#area-fill)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((coord, index) => (
          <circle key={index} cx={coord.x} cy={coord.y} r="3.5" fill="var(--color-background)" stroke="currentColor" strokeWidth="2.5" />
        ))}
      </svg>
      <div className="text-muted-foreground mt-2 flex justify-between text-[11px]">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

/** A ring for a 0–100 score. */
export function Donut({ value, label, size = 128 }: { value: number; label?: string; size?: number }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, value));
  const tone = safe >= 70 ? 'stroke-primary' : safe >= 40 ? 'stroke-amber-500' : 'stroke-destructive';

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 128 128" className="size-full -rotate-90" aria-hidden>
        <circle cx="64" cy="64" r={radius} fill="none" strokeWidth="12" className="stroke-border" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          className={`${tone} transition-[stroke-dashoffset] duration-700 ease-out`}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safe / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{Math.round(safe)}</span>
        {label ? <span className="text-muted-foreground text-[11px]">{label}</span> : null}
      </span>
    </div>
  );
}

/** A horizontal ranked list — engines, plans, sources. */
export function RankedBars({
  points,
  format = (value: number) => String(Math.round(value)),
}: {
  points: Point[];
  format?: (value: number) => string;
}) {
  if (points.length === 0) return <Empty />;
  const max = Math.max(...points.map((point) => point.value), 1);

  return (
    <ul className="space-y-2.5">
      {points.map((point) => (
        <li key={point.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate">{point.label}</span>
          <span className="bg-muted h-2.5 overflow-hidden rounded-full">
            <span
              className="bg-primary block h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(2, (point.value / max) * 100)}%` }}
            />
          </span>
          <span className="text-muted-foreground tabular-nums">{format(point.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** A funnel, widest first. */
export function Funnel({ steps }: { steps: Point[] }) {
  if (steps.length === 0) return <Empty />;
  const top = Math.max(steps[0]?.value ?? 1, 1);

  return (
    <ol className="space-y-2">
      {steps.map((step, index) => {
        const pct = (step.value / top) * 100;
        const previous = steps[index - 1]?.value;
        const conversion = previous && previous > 0 ? Math.round((step.value / previous) * 100) : null;
        return (
          <li key={step.label}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span>{step.label}</span>
              <span className="tabular-nums">
                {step.value}
                {conversion !== null ? <span className="text-muted-foreground ml-2 text-xs">{conversion}%</span> : null}
              </span>
            </div>
            <div className="bg-muted h-7 overflow-hidden rounded-lg">
              <div
                className="bg-primary/80 flex h-full items-center rounded-lg transition-[width] duration-500"
                style={{ width: `${Math.max(3, pct)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** One shared frame so every panel on both dashboards matches. */
export function Panel({
  title,
  description,
  action,
  children,
  className = '',
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`shadow-sm shadow-black/5 ${className}`}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

function Empty() {
  return <p className="text-muted-foreground py-6 text-center text-sm">Nothing to show yet.</p>;
}
