import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { litres } from '../../lib/labels';
import { groupUsage, isHighHour, lastDays } from '../../lib/usage';
import { UsageChart } from '../common/UsageChart';

const RANGES = [
  { id: '24h', label: '24 hours', days: 1 },
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
] as const;
const PAGE_SIZE = 10;

export const WaterMonitoringPage: React.FC = () => {
  const { buildings, readings, currentUser } = useApp();
  const isResident = currentUser.role === 'resident';

  const [picked, setPicked] = useState('ALL');
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[1]);
  const [show, setShow] = useState<'high' | 'all'>('high');
  const [page, setPage] = useState(1);

  const buildingId = isResident ? currentUser.assignedBuildingId || 'BLD-102' : picked;
  const nameOf = (id: string) => buildings.find((b) => b.id === id)?.name ?? id;

  const inRange = useMemo(
    () =>
      lastDays(readings, range.days)
        .filter((r) => buildingId === 'ALL' || r.buildingId === buildingId)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [readings, buildingId, range],
  );

  // Hours show the night flow. Over a month they turn to noise, so that range uses days.
  const points = useMemo(() => groupUsage(inRange, range.id === '30d' ? 'day' : 'hour'), [inRange, range]);

  const high = inRange.filter(isHighHour);
  const rows = show === 'high' ? high : inRange;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const downloadCsv = () => {
    const lines = [
      ['reading_id', 'building_id', 'meter_id', 'timestamp', 'consumption_litres', 'expected_litres', 'excess_litres', 'is_anomalous', 'anomaly_rule'],
      ...inRange.map((r) => [r.id, r.buildingId, r.meterId, r.timestamp, r.consumptionLitres, r.expectedLitres, Math.max(0, r.consumptionLitres - r.expectedLitres), r.isAnomalous ? 'YES' : 'NO', r.anomalyRule || 'NONE']),
    ];
    const url = URL.createObjectURL(new Blob([lines.map((l) => l.join(',')).join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `aqua_sentinel_readings_${buildingId}_${range.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="enterprise-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {isResident ? (
            <h2 className="text-lg">{nameOf(buildingId)}</h2>
          ) : (
            <select
              aria-label="Building"
              value={picked}
              onChange={(e) => {
                setPicked(e.target.value);
                setPage(1);
              }}
              className="field w-full cursor-pointer sm:w-72"
            >
              <option value="ALL">All buildings</option>
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          <div className="segmented">
            {RANGES.map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === range.id}
                onClick={() => {
                  setRange(r);
                  setPage(1);
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <UsageChart points={points} className="mt-6 h-72" />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="segmented">
            {(['high', 'all'] as const).map((id) => (
              <button
                key={id}
                aria-pressed={show === id}
                onClick={() => {
                  setShow(id);
                  setPage(1);
                }}
              >
                {id === 'high' ? `High hours (${high.length})` : 'All readings'}
              </button>
            ))}
          </div>
          <button onClick={downloadCsv} className="btn-quiet">
            <Download className="h-[18px] w-[18px]" strokeWidth={1.5} />
            Download CSV
          </button>
        </div>

        <div className="enterprise-card overflow-hidden">
          <table className="enterprise-table simple-table">
            <thead>
              <tr>
                <th>Time</th>
                {buildingId === 'ALL' && <th className="hidden md:table-cell">Building</th>}
                <th className="text-right">Used</th>
                <th className="text-right">Normal</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td className="tabular-nums">
                    <span className="whitespace-nowrap">{dayMonth(r.timestamp.slice(0, 10))}, {r.timestamp.slice(11, 16)}</span>
                    {buildingId === 'ALL' && <p className="mt-0.5 text-[13px] text-ink-3 md:hidden">{nameOf(r.buildingId)}</p>}
                  </td>
                  {buildingId === 'ALL' && <td className="hidden md:table-cell">{nameOf(r.buildingId)}</td>}
                  <td className="whitespace-nowrap text-right tabular-nums">{litres(r.consumptionLitres)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums text-ink-3">{litres(r.expectedLitres)}</td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={4} className="py-10 text-center text-ink-3">{show === 'high' ? 'No hours far above normal' : 'No readings yet'}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-[13px] text-ink-3">
            <span className="mr-2 tabular-nums">Page {page} of {pages}</span>
            <button aria-label="Previous page" className="btn-quiet w-9 px-0" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.5} /></button>
            <button aria-label="Next page" className="btn-quiet w-9 px-0" disabled={page === pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.5} /></button>
          </div>
        )}
      </section>
    </div>
  );
};
