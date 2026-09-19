'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SeriesPoint } from '@/lib/admin/metrics';

/** Recharts hands formatters a loose ValueType, so narrow it once here. */
function usd(value: unknown, digits = 4): string {
  return `$${Number(value ?? 0).toFixed(digits)}`;
}

const TOOLTIP_STYLE = {
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--popover)',
  color: 'var(--popover-foreground)',
  fontSize: 12,
} as const;

const SLICE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export function SpendByDayChart({ points }: { points: SeriesPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
          <XAxis
            dataKey="key"
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
            tickFormatter={(value: string) => value.slice(5)}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
            width={56}
            tickFormatter={(value: number) => usd(value, 2)}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [usd(value), 'Spend']} />
          <Bar dataKey="costUsd" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SpendSplitChart({ points }: { points: SeriesPoint[] }) {
  const data = points.filter((point) => point.costUsd > 0);

  if (data.length === 0) {
    return <p className="text-muted-foreground py-12 text-center text-sm">No spend in this window.</p>;
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="costUsd" nameKey="key" innerRadius={50} outerRadius={85}>
            {data.map((point, index) => (
              <Cell key={point.key} fill={SLICE_COLORS[index % SLICE_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) => [usd(value), String(name)]}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MrrChart({ points }: { points: { key: string; mrrUsd: number }[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
          <XAxis
            dataKey="key"
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
            width={64}
            tickFormatter={(value: number) => `$${Math.round(value)}`}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [usd(value, 2), 'Collected']} />
          <Bar dataKey="mrrUsd" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
