import React from 'react';
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dayMonth } from '../../lib/dates';
import { litres } from '../../lib/labels';
import type { UsagePoint } from '../../lib/usage';

const TICK = { fill: 'rgb(var(--ink-3))', fontSize: 12, fontFamily: 'Archivo Variable, sans-serif' };

function pointName(key: string, withDay: boolean): string {
  const hour = key.slice(11, 13);
  if (!hour) return dayMonth(key);
  return withDay ? `${dayMonth(key.slice(0, 10))}, ${hour}:00` : `${hour}:00`;
}

/** Water used against normal use. Used by both Water pages so they read the same way. */
export const UsageChart: React.FC<{ points: UsagePoint[]; className?: string }> = ({ points, className = 'h-72' }) => {
  const hourly = points[0]?.key.length > 10;
  const severalDays = hourly && points.length > 25;

  return (
    <div>
      <div className={`w-full ${className}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="rgb(var(--raised))" vertical={false} />
            <XAxis dataKey="key" stroke="rgb(var(--line))" tick={TICK} tickLine={false} minTickGap={40} tickMargin={8} tickFormatter={(k) => (severalDays ? dayMonth(k.slice(0, 10)) : pointName(k, false))} />
            <YAxis axisLine={false} tickLine={false} tick={TICK} width={48} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : `${v}`)} />
            <Tooltip
              isAnimationActive={false}
              content={({ active, payload }) => {
                const p = active ? (payload?.[0]?.payload as UsagePoint | undefined) : undefined;
                if (!p) return null;
                return (
                  <div className="rounded-lg bg-ink px-3 py-2 text-[13px] leading-5 text-on-ink">
                    <p className="text-on-ink/75">{pointName(p.key, true)}</p>
                    <p className="tabular-nums">{litres(p.used)} used</p>
                    <p className="tabular-nums text-on-ink/75">{litres(p.normal)} is normal</p>
                  </div>
                );
              }}
            />
            <Line type="monotone" dataKey="normal" stroke="rgb(var(--ink-3))" strokeWidth={1.5} strokeDasharray="3 3" dot={false} activeDot={false} isAnimationActive={false} />
            <Area type="monotone" dataKey="used" stroke="rgb(var(--water))" strokeWidth={2} fill="rgb(var(--water))" fillOpacity={0.06} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-ink-3">
        <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-water" />Litres used</span>
        <span className="flex items-center gap-2"><span className="w-4 border-t border-dashed border-ink-3" />Normal</span>
      </div>
    </div>
  );
};
