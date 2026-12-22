import React, { useMemo, useState } from 'react';
import {
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { useSensorFeed } from '../../hooks/useSensorFeed';
import {
  HISTORY_HOURS,
  OFFLINE_AFTER_S,
  SensorDevice,
  SensorEvent,
  SensorStatus,
  WET_THRESHOLD,
} from '../../services/sensorFeed';

interface SensorsPageProps {
  onOpenCreateInspection: (buildingId?: string, alertId?: string) => void;
}

/* ---------- formatting ---------- */

const clock = (t: number) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const clockSeconds = (t: number) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Heartbeat age, the signature detail: "8 s", "4 min", "2 h". */
export const age = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h`;
};

const duration = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
};

const STATUS_LABEL: Record<SensorStatus, string> = {
  wet: 'Water detected',
  dry: 'Dry',
  offline: 'Offline',
};

const STATUS_DOT: Record<SensorStatus, string> = {
  wet: 'bg-wet',
  dry: 'bg-ok',
  offline: 'bg-ink-3',
};

const EVENT_TEXT: Record<SensorEvent['kind'], string> = {
  wet: 'Water detected',
  dry: 'Dried out',
  offline: 'Stopped reporting',
  online: 'Back online',
};

const EVENT_DOT: Record<SensorEvent['kind'], string> = {
  wet: 'bg-wet',
  dry: 'bg-ok',
  offline: 'bg-ink-3',
  online: 'bg-ink-3',
};

const StatusDot: React.FC<{ className: string }> = ({ className }) => (
  <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${className}`} aria-hidden="true" />
);

/* ---------- page ---------- */

export const SensorsPage: React.FC<SensorsPageProps> = ({ onOpenCreateInspection }) => {
  const { buildings, alerts, setCurrentPage } = useApp();
  const feed = useSensorFeed();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name || id;

  const wet = feed.devices.filter((d) => d.status === 'wet');
  const offline = feed.devices.filter((d) => d.status === 'offline');
  const online = feed.devices.length - offline.length;
  const openAlerts = alerts.filter((a) => a.status !== 'Resolved' && a.status !== 'False Positive');
  const criticalAlerts = openAlerts.filter((a) => a.severity === 'Critical').length;
  const buildingsCovered = new Set(feed.devices.map((d) => d.buildingId)).size;

  const selected: SensorDevice | undefined =
    feed.devices.find((d) => d.id === selectedId) || wet[0] || feed.devices[0];

  if (feed.devices.length === 0) {
    return (
      <div className="bg-white border border-line rounded-xl p-8 space-y-2 max-w-xl">
        <h2 className="text-base font-medium text-ink">No sensor readings in the last {HISTORY_HOURS} hours</h2>
        <p className="text-sm leading-6 text-ink-2">
          Register a board in the devices table, put the same ID and key in its config.h, then power it on. It posts as soon as it joins the Wi-Fi.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Feed status */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-ink-3">
        <span className="flex items-center gap-2">
          <StatusDot className={feed.source === 'live' ? 'bg-ok' : 'bg-ink-3'} />
          {feed.source === 'live' ? 'Live from your boards' : 'Simulated boards. Sign in with Supabase to see your own'}
        </span>
        <span className="tabular-nums text-[13px]">
          {feed.lastRowAt ? `Last message ${clockSeconds(feed.lastRowAt)}` : 'No message yet'}
        </span>
      </div>

      {/* Sensors reporting water */}
      {wet.length > 0 ? (
        <section className="bg-white border border-line rounded-xl">
          <header className="px-5 pt-5 pb-3 flex items-baseline justify-between gap-4">
            <h2 className="text-base font-medium text-ink">
              {wet.length === 1 ? '1 sensor is reporting water' : `${wet.length} sensors are reporting water`}
            </h2>
            <button
              onClick={() => setCurrentPage('alerts')}
              className="text-[13px] text-water hover:text-water-deep cursor-pointer"
            >
              Leak alerts
            </button>
          </header>
          <ul className="divide-y divide-raised">
            {wet.map((d) => (
              <li key={d.id} className="px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-64">
                  <StatusDot className={STATUS_DOT.wet} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{d.label}</p>
                    <p className="text-[13px] text-ink-3 truncate">{buildingName(d.buildingId)}</p>
                  </div>
                </div>
                <div className="text-[13px] text-ink-2 w-40">
                  Wet for <span className="text-ink tabular-nums">{d.wetSince ? duration(feed.now - d.wetSince) : 'under a minute'}</span>
                </div>
                <div className="tabular-nums text-[13px] text-ink-3 w-24">
                  Level {Math.round(d.level)}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedId(d.id)}
                    className="h-8 px-3 rounded-lg text-[13px] text-ink border border-line hover:bg-page cursor-pointer"
                  >
                    Show trace
                  </button>
                  <button
                    onClick={() => onOpenCreateInspection(d.buildingId)}
                    className="h-8 px-3 rounded-lg text-[13px] font-medium text-white bg-ink hover:bg-ink-2 cursor-pointer"
                  >
                    Dispatch inspection
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="bg-white border border-line rounded-xl px-5 py-4 flex items-center gap-3 text-sm text-ink-2">
          <StatusDot className={STATUS_DOT.dry} />
          Every sensor that is online reads dry
        </section>
      )}

      {/* Figures */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Figure label="Sensors online" value={`${online}`} suffix={`of ${feed.devices.length}`} note={`${buildingsCovered} buildings covered`} />
        <Figure
          label="Reporting water"
          value={`${wet.length}`}
          note={
            wet.length
              ? `Longest wet for ${duration(Math.max(...wet.map((d) => feed.now - (d.wetSince || feed.now))))}`
              : 'None right now'
          }
        />
        <Figure
          label="Not reporting"
          value={`${offline.length}`}
          note={offline.length ? `Silent for ${age(feed.now - Math.min(...offline.map((d) => d.lastSeen)))}` : `Offline after ${OFFLINE_AFTER_S / 60} min of silence`}
        />
        <Figure
          label="Open leak alerts"
          value={`${openAlerts.length}`}
          note={`${criticalAlerts} critical, from meter readings`}
          onClick={() => setCurrentPage('alerts')}
        />
      </div>

      {/* Trace and events */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {selected && (
          <section className="xl:col-span-2 bg-white border border-line rounded-xl p-5">
            <header className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-base font-medium text-ink">Water level, last {HISTORY_HOURS} hours</h2>
                <p className="text-[13px] text-ink-3 mt-1 truncate">
                  {selected.label}, {buildingName(selected.buildingId)}
                </p>
              </div>
              <label className="flex items-center gap-2 text-[13px] text-ink-3">
                <span className="sr-only">Sensor</span>
                <select
                  value={selected.id}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="h-8 max-w-[240px] rounded-lg border border-line bg-white px-2 text-[13px] text-ink cursor-pointer focus:outline-none focus:ring-2 focus:ring-water/30"
                >
                  {feed.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            </header>
            <LevelTrace device={selected} now={feed.now} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3 text-[13px] text-ink-3">
              <span className="flex items-center gap-2">
                <span className="w-4 h-0.5 bg-water rounded-full" />
                Level, %
              </span>
              <span className="flex items-center gap-2">
                <span className="w-4 border-t border-dashed border-ink-3" />
                Counts as wet, {WET_THRESHOLD}%
              </span>
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-wet/10 border border-wet/20" />
                Water detected
              </span>
            </div>
          </section>
        )}

        <section className="bg-white border border-line rounded-xl">
          <header className="px-5 pt-5 pb-3">
            <h2 className="text-base font-medium text-ink">Events</h2>
            <p className="text-[13px] text-ink-3 mt-1">Changes in sensor state, newest first</p>
          </header>
          {feed.events.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-ink-3">No changes in the last {HISTORY_HOURS} hours</p>
          ) : (
            <ol className="px-5 pb-4 max-h-[360px] overflow-y-auto">
              {feed.events.slice(0, 30).map((e) => {
                const device = feed.devices.find((d) => d.id === e.deviceId);
                return (
                  <li key={e.id}>
                    <button
                      onClick={() => setSelectedId(e.deviceId)}
                      className="w-full grid grid-cols-[44px_8px_1fr] items-center gap-3 py-2 text-left rounded-md hover:bg-page cursor-pointer"
                    >
                      <span className="tabular-nums text-[13px] text-ink-3">{clock(e.at)}</span>
                      <StatusDot className={EVENT_DOT[e.kind]} />
                      <span className="min-w-0">
                        <span className="block text-[13px] text-ink truncate">{EVENT_TEXT[e.kind]}</span>
                        <span className="block text-[13px] text-ink-3 truncate">
                          {device?.label || e.deviceId}, {buildingName(e.buildingId)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* Device table */}
      <section className="bg-white border border-line rounded-xl overflow-hidden">
        <header className="px-5 pt-5 pb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-base font-medium text-ink">Sensors</h2>
          <span className="tabular-nums text-[13px] text-ink-3">{feed.devices.length} devices</span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3 border-y border-line bg-page">
                <th className="font-normal px-5 py-2">Sensor</th>
                <th className="font-normal px-3 py-2">Building</th>
                <th className="font-normal px-3 py-2">Status</th>
                <th className="font-normal px-3 py-2 w-44">Level</th>
                <th className="font-normal px-5 py-2 text-right">Last message</th>
              </tr>
            </thead>
            <tbody>
              {feed.devices.map((d) => {
                const isSelected = selected?.id === d.id;
                return (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedId(d.id)}
                    className={`border-b border-raised last:border-b-0 cursor-pointer ${
                      isSelected ? 'bg-raised' : 'hover:bg-page'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <p className="text-ink">{d.label}</p>
                      <p className="tabular-nums text-[13px] text-ink-3">{d.id}</p>
                    </td>
                    <td className="px-3 py-3 text-ink-2 max-w-[240px] truncate">{buildingName(d.buildingId)}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-2 text-ink">
                        <StatusDot className={STATUS_DOT[d.status]} />
                        {STATUS_LABEL[d.status]}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-1 flex-1 rounded-full bg-raised">
                          <div
                            className={`absolute inset-y-0 left-0 rounded-full ${
                              d.status === 'offline' ? 'bg-line' : d.wet ? 'bg-wet' : 'bg-water'
                            }`}
                            style={{ width: `${Math.max(2, d.level)}%` }}
                          />
                          <div
                            className="absolute -top-1 -bottom-1 w-px bg-ink-3"
                            style={{ left: `${WET_THRESHOLD}%` }}
                            aria-hidden="true"
                          />
                        </div>
                        <span className="tabular-nums text-[13px] text-ink w-6 text-right">{Math.round(d.level)}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-[13px]">
                      <span className={d.status === 'offline' ? 'text-ink' : 'text-ink-3'}>
                        {age(feed.now - d.lastSeen)} ago
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

/* ---------- figure card ---------- */

const Figure: React.FC<{
  label: string;
  value: string;
  suffix?: string;
  note: string;
  onClick?: () => void;
}> = ({ label, value, suffix, note, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`text-left bg-white border border-line rounded-xl p-5 ${
        onClick ? 'hover:border-line cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-water/30' : ''
      }`}
    >
      <p className="text-[13px] text-ink-3">{label}</p>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="text-[32px] leading-none font-medium text-ink tabular-nums">{value}</span>
        {suffix && <span className="text-sm text-ink-3">{suffix}</span>}
      </p>
      <p className="mt-3 text-[13px] text-ink-3">{note}</p>
    </Tag>
  );
};

/* ---------- level trace ---------- */

interface TracePoint {
  t: number;
  level: number | null;
  wet: boolean;
}

const LevelTrace: React.FC<{ device: SensorDevice; now: number }> = ({ device, now }) => {
  const minuteNow = Math.floor(now / 60000) * 60000;
  const start = minuteNow - HISTORY_HOURS * 3600 * 1000;

  const { data, wetRuns } = useMemo(() => {
    const points: TracePoint[] = [];
    const runs: Array<[number, number]> = [];
    let runStart: number | null = null;
    let prevT: number | null = null;

    // Two-minute buckets keep the trace light; the highest level in each
    // bucket is kept so short wet spikes still show.
    const bucketMs = 2 * 60 * 1000;
    const sampled: typeof device.series = [];
    for (const p of device.series) {
      if (p.t < start) continue;
      const last = sampled[sampled.length - 1];
      if (last && Math.floor(last.t / bucketMs) === Math.floor(p.t / bucketMs)) {
        if (p.level > last.level) sampled[sampled.length - 1] = { ...p, t: last.t };
        else if (p.wet && !last.wet) last.wet = true;
      } else {
        sampled.push({ ...p });
      }
    }

    for (const p of sampled) {
      // Break the line where the sensor went silent.
      if (prevT !== null && p.t - prevT > OFFLINE_AFTER_S * 1000) {
        points.push({ t: prevT + 1, level: null, wet: false });
      }
      points.push({ t: p.t, level: p.level, wet: p.wet });
      if (p.wet && runStart === null) runStart = p.t;
      if (!p.wet && runStart !== null) {
        runs.push([runStart, p.t]);
        runStart = null;
      }
      prevT = p.t;
    }
    if (runStart !== null) runs.push([runStart, prevT ?? minuteNow]);
    return { data: points, wetRuns: runs };
  }, [device.series, start, minuteNow]);

  const ticks = useMemo(() => {
    const out: number[] = [];
    const step = 4 * 3600 * 1000;
    const first = Math.ceil(start / step) * step;
    for (let t = first; t <= minuteNow; t += step) out.push(t);
    return out;
  }, [start, minuteNow]);

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="#EAEDED" vertical={false} />
          {wetRuns.map(([a, b]) => (
            <ReferenceArea key={a} x1={a} x2={b} y1={0} y2={100} fill="#C2301C" fillOpacity={0.07} stroke="none" ifOverflow="hidden" />
          ))}
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={[start, minuteNow]}
            ticks={ticks}
            tickFormatter={clock}
            tick={{ fontSize: 11, fill: '#626C71', fontFamily: 'Archivo Variable, sans-serif' }}
            tickLine={false}
            axisLine={{ stroke: '#DDE1E2' }}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={{ fontSize: 11, fill: '#626C71', fontFamily: 'Archivo Variable, sans-serif' }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine y={WET_THRESHOLD} stroke="#626C71" strokeDasharray="4 4" strokeWidth={1} />
          <Tooltip
            cursor={{ stroke: '#626C71', strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const p = payload[0].payload as TracePoint;
              if (p.level === null) return null;
              return (
                <div className="bg-white border border-line rounded-lg px-3 py-2 shadow-[0_8px_24px_rgba(15,23,42,0.08)] text-[13px]">
                  <p className="tabular-nums text-ink-3">{clock(p.t)}</p>
                  <p className="mt-1 text-ink">
                    Level <span className="tabular-nums">{Math.round(p.level)}</span>
                    <span className="text-ink-3">, {p.wet ? 'water detected' : 'dry'}</span>
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="level"
            stroke="#0B6B8F"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: '#0B6B8F', stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
