import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ComposedChart, CartesianGrid, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../../context/AppContext';
import { useSensorFeed } from '../../hooks/useSensorFeed';
import type { Tone } from '../../lib/labels';
import { HISTORY_HOURS, OFFLINE_AFTER_S, SensorDevice, SensorEvent, SensorStatus, WET_THRESHOLD } from '../../services/sensorFeed';
import { DetailPanel, Facts } from '../common/DetailPanel';
import { Status } from '../common/Status';

interface SensorsPageProps {
  onOpenCreateInspection: (buildingId?: string, alertId?: string) => void;
}

const HOUR = 3600 * 1000;
const TONE: Record<SensorStatus, Tone> = { wet: 'wet', dry: 'ok', offline: 'none' };
const ORDER: SensorStatus[] = ['wet', 'offline', 'dry'];
const EVENT_TEXT: Record<SensorEvent['kind'], string> = {
  wet: 'Water detected',
  dry: 'Dried out',
  offline: 'Stopped reporting',
  online: 'Back online',
};

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "8 s", "4 min", "2 h" */
const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`;
};

function statusText(d: SensorDevice, now: number): string {
  if (d.status === 'offline') return `Offline for ${duration(now - d.lastSeen)}`;
  if (d.status === 'dry') return 'Dry';
  return d.wetSince && now - d.wetSince >= 60_000 ? `Wet for ${duration(now - d.wetSince)}` : 'Wet';
}

export const SensorsPage: React.FC<SensorsPageProps> = ({ onOpenCreateInspection }) => {
  const { buildings } = useApp();
  const feed = useSensorFeed();
  const [show, setShow] = useState<'all' | SensorStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name || id;
  const count = (s: SensorStatus) => feed.devices.filter((d) => d.status === s).length;
  const rows = feed.devices
    .filter((d) => show === 'all' || d.status === show)
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.label.localeCompare(b.label));
  const open = feed.devices.find((d) => d.id === openId);
  const openEvents = open ? feed.events.filter((e) => e.deviceId === open.id).slice(0, 6) : [];

  if (feed.devices.length === 0) {
    return (
      <div className="enterprise-card max-w-xl space-y-2 p-6">
        <h2 className="text-base">No sensor readings in the last {HISTORY_HOURS} hours</h2>
        <p className="text-sm leading-6 text-ink-2">
          Register a board in the devices table, put the same ID and key in its config.h, then power it on. It posts as soon as it joins the Wi-Fi.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented">
          <button aria-pressed={show === 'all'} onClick={() => setShow('all')}>All ({feed.devices.length})</button>
          <button aria-pressed={show === 'wet'} onClick={() => setShow('wet')}>Wet ({count('wet')})</button>
          <button aria-pressed={show === 'offline'} onClick={() => setShow('offline')}>Offline ({count('offline')})</button>
        </div>
        {feed.source === 'demo' && <p className="text-[13px] text-ink-3">Sample sensors</p>}
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table md:table-fixed">
          <thead>
            <tr>
              <th className="md:w-[36%]">Sensor</th>
              <th className="hidden md:table-cell">
                <span className="flex justify-between"><span>{HISTORY_HOURS} hours ago</span><span>Now</span></span>
              </th>
              <th className="md:w-48">Status</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} className="cursor-pointer" onClick={() => setOpenId(d.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{d.label}</button>
                  <p className="mt-0.5 text-[13px] text-ink-3 md:truncate">{buildingName(d.buildingId)}</p>
                </td>
                <td className="hidden md:table-cell"><DayStrip device={d} now={feed.now} /></td>
                <td className="tabular-nums"><Status tone={TONE[d.status]}>{statusText(d, feed.now)}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-10 text-center text-ink-3">{show === 'wet' ? 'No sensor is wet' : 'Every sensor is reporting'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <DetailPanel
          title={open.label}
          note={buildingName(open.buildingId)}
          onClose={() => setOpenId(null)}
          actions={
            open.status === 'dry' ? undefined : (
              <button
                className="btn-primary"
                onClick={() => {
                  setOpenId(null);
                  onOpenCreateInspection(open.buildingId);
                }}
              >
                Dispatch inspection
              </button>
            )
          }
        >
          <Facts
            rows={[
              ['Status', <Status tone={TONE[open.status]}>{statusText(open, feed.now)}</Status>],
              ['Water level', open.status === 'offline' ? 'Unknown' : `${Math.round(open.level)}%`],
              ['Last message', `${duration(feed.now - open.lastSeen)} ago`],
              ['Board', open.id],
            ]}
          />
          <section>
            <h3 className="mb-3 text-sm">Water level, last {HISTORY_HOURS} hours</h3>
            <LevelChart device={open} now={feed.now} />
          </section>
          {openEvents.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm">What changed</h3>
              <ol className="border-t border-line">
                {openEvents.map((e) => (
                  <li key={e.id} className="flex justify-between gap-4 border-b border-line py-3">
                    <Status tone={e.kind === 'wet' ? 'wet' : e.kind === 'dry' ? 'ok' : 'none'}>{EVENT_TEXT[e.kind]}</Status>
                    <span className="tabular-nums text-ink-3">{clock(e.at)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </DetailPanel>
      )}
    </div>
  );
};

type Run = [from: number, to: number];

/** The stretches in which a sensor reported, and those in which it was wet. */
function useRuns(device: SensorDevice, now: number) {
  const minute = Math.floor(now / 60_000) * 60_000;
  const start = minute - HISTORY_HOURS * HOUR;
  return useMemo(() => {
    const online: Run[] = [];
    const wet: Run[] = [];
    let last: { t: number; wet: boolean } | null = null;
    for (const p of device.series) {
      if (p.t < start) continue;
      const joined = last !== null && p.t - last.t <= OFFLINE_AFTER_S * 1000;
      if (joined) online[online.length - 1][1] = p.t;
      else online.push([p.t, p.t]);
      if (joined && last!.wet) wet[wet.length - 1][1] = p.t;
      else if (p.wet) wet.push([p.t, p.t]);
      last = p;
    }
    return { start, end: minute, online, wet };
  }, [device.series, start, minute]);
}

/** One day of a sensor as a pipe: grey while dry, red while wet, empty while silent. */
const DayStrip: React.FC<{ device: SensorDevice; now: number }> = ({ device, now }) => {
  const { start, end, online, wet } = useRuns(device, now);
  const place = ([a, b]: Run, least: number) => ({ left: `${((a - start) / (end - start)) * 100}%`, width: `max(${least}px, ${((b - a) / (end - start)) * 100}%)` });
  return (
    <span
      role="img"
      aria-label={wet.length ? `Wet ${wet.length === 1 ? 'once' : `${wet.length} times`} in the last ${HISTORY_HOURS} hours` : `Not wet in the last ${HISTORY_HOURS} hours`}
      className="relative block h-2 overflow-hidden rounded"
    >
      {online.map((r) => <span key={r[0]} className="absolute inset-y-0 bg-line" style={place(r, 1)} />)}
      {wet.map((r) => <span key={r[0]} className="absolute inset-y-0 bg-wet" style={place(r, 3)} />)}
    </span>
  );
};

const TICK = { fill: 'rgb(var(--ink-3))', fontSize: 12, fontFamily: 'Archivo Variable, sans-serif' };
const BUCKET = 2 * 60_000;

interface LevelPoint {
  t: number;
  level: number | null;
}

const LevelChart: React.FC<{ device: SensorDevice; now: number }> = ({ device, now }) => {
  const { start, end, wet } = useRuns(device, now);

  const points = useMemo(() => {
    const out: LevelPoint[] = [];
    for (const p of device.series) {
      if (p.t < start) continue;
      const last = out[out.length - 1];
      // The highest level in each two minutes is kept, so short wet spikes still show.
      if (last && last.level !== null && Math.floor(last.t / BUCKET) === Math.floor(p.t / BUCKET)) {
        last.level = Math.max(last.level, p.level);
        continue;
      }
      // Break the line where the sensor went silent.
      if (last && p.t - last.t > OFFLINE_AFTER_S * 1000) out.push({ t: last.t + 1, level: null });
      out.push({ t: p.t, level: p.level });
    }
    return out;
  }, [device.series, start]);

  const ticks = [];
  for (let t = Math.ceil(start / (6 * HOUR)) * 6 * HOUR; t <= end; t += 6 * HOUR) ticks.push(t);

  return (
    <div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="rgb(var(--raised))" vertical={false} />
            {wet.map(([a, b]) => <ReferenceArea key={a} x1={a} x2={b} y1={0} y2={100} fill="rgb(var(--wet))" fillOpacity={0.08} stroke="none" ifOverflow="hidden" />)}
            <XAxis dataKey="t" type="number" scale="time" domain={[start, end]} ticks={ticks} tickFormatter={clock} tick={TICK} tickLine={false} tickMargin={8} stroke="rgb(var(--line))" />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={TICK} tickLine={false} axisLine={false} width={48} />
            <ReferenceLine y={WET_THRESHOLD} stroke="rgb(var(--ink-3))" strokeDasharray="3 3" />
            <Tooltip
              isAnimationActive={false}
              content={({ active, payload }) => {
                const p = active ? (payload?.[0]?.payload as LevelPoint | undefined) : undefined;
                if (!p || p.level === null) return null;
                return (
                  <div className="rounded-lg bg-ink px-3 py-2 text-[13px] leading-5 text-on-ink">
                    <p className="text-on-ink/75">{clock(p.t)}</p>
                    <p className="tabular-nums">{Math.round(p.level)}% water</p>
                  </div>
                );
              }}
            />
            <Line type="monotone" dataKey="level" stroke="rgb(var(--water))" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-3"><span className="w-4 border-t border-dashed border-ink-3" />Counts as wet from {WET_THRESHOLD}%</p>
    </div>
  );
};
