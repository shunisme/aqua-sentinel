import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { extraPerDay, litres, mainAlert, RULE_LABEL, URGENCY_TONE } from '../../lib/labels';
import { groupUsage, lastDays } from '../../lib/usage';
import { Status } from '../common/Status';
import { UsageChart } from '../common/UsageChart';

const RANGES = [
  { id: 'today', label: '24 hours', days: 1, text: 'in the last 24 hours' },
  { id: '7d', label: '7 days', days: 7, text: 'in the last 7 days' },
  { id: '30d', label: '30 days', days: 30, text: 'in the last 30 days' },
] as const;

export const OverviewPage: React.FC = () => {
  const { buildings, readings, alerts, dateFilter, setDateFilter, setCurrentPage, setSelectedBuildingId } = useApp();
  const range = RANGES.find((r) => r.id === dateFilter) ?? RANGES[1];

  const points = useMemo(() => groupUsage(lastDays(readings, range.days), range.id === 'today' ? 'hour' : 'day'), [readings, range]);

  const used = points.reduce((sum, p) => sum + p.used, 0);
  const normal = points.reduce((sum, p) => sum + p.normal, 0);
  const change = normal > 0 ? Math.round(((used - normal) / normal) * 100) : 0;

  const wasting = buildings
    .map((b) => ({ building: b, alert: mainAlert(alerts, b.id), extra: extraPerDay(b, alerts) }))
    .filter((b) => b.extra > 0)
    .sort((a, b) => b.extra - a.extra);

  return (
    <div className="space-y-6">
      <section className="enterprise-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h2 className="max-w-[24ch] text-2xl leading-8">
            {points.length === 0 ? 'No meter readings yet' : change > 0 ? `${change}% more water than normal ${range.text}` : `Water use is normal ${range.text}`}
          </h2>
          <div className="segmented">
            {RANGES.map((r) => (
              <button key={r.id} aria-pressed={r.id === range.id} onClick={() => setDateFilter(r.id)}>{r.label}</button>
            ))}
          </div>
        </div>
        <UsageChart points={points} className="mt-6 h-72" />
      </section>

      {wasting.length > 0 && (
        <section className="enterprise-card overflow-hidden">
          <table className="enterprise-table simple-table">
            <thead>
              <tr>
                <th>Building</th>
                <th className="text-right">Extra water a day</th>
                <th className="hidden sm:table-cell">Problem</th>
                <th className="w-12"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {wasting.map(({ building: b, alert, extra }) => (
                <tr
                  key={b.id}
                  className="cursor-pointer"
                  onClick={() => {
                    setSelectedBuildingId(b.id);
                    setCurrentPage('buildings');
                  }}
                >
                  <td><button className="cursor-pointer text-left font-medium">{b.name}</button></td>
                  <td className="whitespace-nowrap text-right tabular-nums">{litres(extra)}</td>
                  <td className="hidden sm:table-cell"><Status tone={alert ? URGENCY_TONE[alert.severity] : 'none'}>{alert ? RULE_LABEL[alert.rule] : 'Above normal'}</Status></td>
                  <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
};
