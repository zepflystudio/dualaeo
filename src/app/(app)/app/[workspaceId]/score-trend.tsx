'use client';

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ScoreTrendPoint } from '@/lib/dashboard/queries';

/** Visibility score over the last scans. Colours come from the chart tokens. */
export function ScoreTrend({ points }: { points: ScoreTrendPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
            tickFormatter={(value: string) => value.slice(5)}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            className="fill-muted-foreground text-xs"
            width={40}
          />
          <Tooltip
            cursor={{ className: 'stroke-border' }}
            contentStyle={{
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--popover)',
              color: 'var(--popover-foreground)',
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
