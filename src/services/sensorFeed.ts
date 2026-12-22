import type { SensorReading } from '../types';

/**
 * Turns ESP32 readings into device state for the Sensors page.
 *
 * The board (firmware/aqua_sentinel_node) posts on boot, when wet/dry changes,
 * when the level moves by 10 points, and otherwise every HEARTBEAT_INTERVAL_S.
 * Readings reach the app through AppContext (services/sensorReadings.ts).
 * Without a signed-in Supabase session the page runs on simulated boards.
 */

/** HEARTBEAT_INTERVAL_MS in the firmware config. */
export const HEARTBEAT_INTERVAL_S = 300;
/** Two missed heartbeats, plus a minute for retries. */
export const OFFLINE_AFTER_S = 2 * HEARTBEAT_INTERVAL_S + 60;
/** WET_LEVEL_THRESHOLD in the firmware config. */
export const WET_THRESHOLD = 30;
export const HISTORY_HOURS = 24;

/**
 * The board sends the raw ADC value, which reads HIGH when dry and LOW when
 * wet. These match LEVEL_RAW_DRY and LEVEL_RAW_WET in config.example.h, so
 * change them here too if you calibrate a board differently.
 */
export const LEVEL_RAW_DRY = 4095;
export const LEVEL_RAW_WET = 1200;

export function levelPctFromRaw(raw: number): number {
  const pct = ((raw - LEVEL_RAW_DRY) / (LEVEL_RAW_WET - LEVEL_RAW_DRY)) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function rawFromLevelPct(pct: number): number {
  return Math.round(LEVEL_RAW_DRY + (pct / 100) * (LEVEL_RAW_WET - LEVEL_RAW_DRY));
}

export interface SensorReadingRow {
  device_id: string;
  building_id: string;
  wet: boolean;
  /** 0 (dry) to 100 (covered). */
  level: number;
  timestamp: string;
}

/** A row of public.devices, as far as signed-in users can read it. */
export interface RegisteredDevice {
  device_id: string;
  building_id: string;
  label: string | null;
  last_seen_at: string | null;
}

export type SensorStatus = 'wet' | 'dry' | 'offline';

export interface SensorPoint {
  t: number;
  level: number;
  wet: boolean;
}

export interface SensorDevice {
  id: string;
  buildingId: string;
  label: string;
  status: SensorStatus;
  wet: boolean;
  level: number;
  lastSeen: number;
  /** Start of the current wet run, when the sensor is wet now. */
  wetSince: number | null;
  series: SensorPoint[];
}

export type SensorEventKind = 'wet' | 'dry' | 'offline' | 'online';

export interface SensorEvent {
  id: string;
  deviceId: string;
  buildingId: string;
  kind: SensorEventKind;
  at: number;
}

export interface SensorSnapshot {
  devices: SensorDevice[];
  events: SensorEvent[];
}

/* ------------------------------------------------------------------ */
/* Deriving device state from raw rows                                 */
/* ------------------------------------------------------------------ */

export function deriveSnapshot(
  rows: SensorReadingRow[],
  registered: RegisteredDevice[],
  now: number
): SensorSnapshot {
  const labels: Record<string, string> = {};
  for (const d of registered) if (d.label) labels[d.device_id] = d.label;

  const byDevice = new Map<string, SensorReadingRow[]>();
  for (const row of rows) {
    const list = byDevice.get(row.device_id);
    if (list) list.push(row);
    else byDevice.set(row.device_id, [row]);
  }

  const devices: SensorDevice[] = [];
  const events: SensorEvent[] = [];
  const gapMs = OFFLINE_AFTER_S * 1000;

  byDevice.forEach((list, deviceId) => {
    list.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    const last = list[list.length - 1];
    const series: SensorPoint[] = [];
    let wetSince: number | null = null;
    let prev: SensorReadingRow | null = null;

    for (const row of list) {
      const t = Date.parse(row.timestamp);
      if (prev) {
        const prevT = Date.parse(prev.timestamp);
        if (t - prevT > gapMs) {
          events.push({ id: `${deviceId}-off-${prevT}`, deviceId, buildingId: row.building_id, kind: 'offline', at: prevT + gapMs });
          events.push({ id: `${deviceId}-on-${t}`, deviceId, buildingId: row.building_id, kind: 'online', at: t });
        }
        if (row.wet && !prev.wet) {
          events.push({ id: `${deviceId}-wet-${t}`, deviceId, buildingId: row.building_id, kind: 'wet', at: t });
        } else if (!row.wet && prev.wet) {
          events.push({ id: `${deviceId}-dry-${t}`, deviceId, buildingId: row.building_id, kind: 'dry', at: t });
        }
      } else if (row.wet) {
        events.push({ id: `${deviceId}-wet-${t}`, deviceId, buildingId: row.building_id, kind: 'wet', at: t });
      }
      if (row.wet && (!prev || !prev.wet)) wetSince = t;
      if (!row.wet) wetSince = null;
      series.push({ t, level: row.level, wet: row.wet });
      prev = row;
    }

    const lastSeen = Date.parse(last.timestamp);
    const offline = now - lastSeen > gapMs;
    if (offline) {
      events.push({ id: `${deviceId}-off-${lastSeen}`, deviceId, buildingId: last.building_id, kind: 'offline', at: lastSeen + gapMs });
    }

    devices.push({
      id: deviceId,
      buildingId: last.building_id,
      label: labels[deviceId] || deviceId,
      status: offline ? 'offline' : last.wet ? 'wet' : 'dry',
      wet: last.wet,
      level: last.level,
      lastSeen,
      wetSince: last.wet ? wetSince : null,
      series,
    });
  });

  // Boards that have been silent for the whole window still need to be seen.
  for (const d of registered) {
    if (byDevice.has(d.device_id) || !d.last_seen_at) continue;
    devices.push({
      id: d.device_id,
      buildingId: d.building_id,
      label: d.label || d.device_id,
      status: 'offline',
      wet: false,
      level: 0,
      lastSeen: Date.parse(d.last_seen_at),
      wetSince: null,
      series: [],
    });
  }

  const rank: Record<SensorStatus, number> = { wet: 0, offline: 1, dry: 2 };
  devices.sort((a, b) => rank[a.status] - rank[b.status] || a.buildingId.localeCompare(b.buildingId) || a.id.localeCompare(b.id));
  events.sort((a, b) => b.at - a.at);

  return { devices, events: events.filter((e) => e.at <= now) };
}

/** Digital-only boards send no level, so wet reads as covered. */
export function rowFromReading(r: SensorReading): SensorReadingRow {
  return {
    device_id: r.deviceId,
    building_id: r.buildingId,
    wet: r.wet,
    level: r.level === null ? (r.wet ? 100 : 0) : levelPctFromRaw(r.level),
    timestamp: r.timestamp,
  };
}

/* ------------------------------------------------------------------ */
/* Simulated source                                                    */
/* ------------------------------------------------------------------ */

interface DemoDevice {
  device_id: string;
  building_id: string;
  label: string;
  baseLevel: number;
  /** Hours ago the sensor got wet and stayed wet. */
  wetForHours?: number;
  /** A past wet episode that dried: [startHoursAgo, endHoursAgo]. */
  episode?: [number, number];
  /** Minutes ago the sensor stopped reporting. */
  offlineForMinutes?: number;
}

export const DEMO_DEVICES: DemoDevice[] = [
  { device_id: 'esp-3c61a8', building_id: 'BLD-102', label: 'Riser cupboard, level 3', baseLevel: 4, wetForHours: 3.2 },
  { device_id: 'esp-3c61b2', building_id: 'BLD-102', label: 'Pump room floor', baseLevel: 3 },
  { device_id: 'esp-3c62f0', building_id: 'BLD-102', label: 'Bathroom block B, level 2', baseLevel: 6 },
  { device_id: 'esp-7a1e04', building_id: 'BLD-109', label: 'Balance tank room', baseLevel: 7, wetForHours: 0.8 },
  { device_id: 'esp-7a1e19', building_id: 'BLD-109', label: 'Filter plant sump', baseLevel: 9 },
  { device_id: 'esp-91c4d3', building_id: 'BLD-106', label: 'Cleanroom chiller tray', baseLevel: 5, episode: [9.5, 7] },
  { device_id: 'esp-91c4e8', building_id: 'BLD-106', label: 'RO water plant', baseLevel: 4 },
  { device_id: 'esp-0b2a71', building_id: 'BLD-101', label: 'Basement plant room', baseLevel: 3 },
  { device_id: 'esp-0b2a9c', building_id: 'BLD-101', label: 'Washroom riser, level 1', baseLevel: 2, offlineForMinutes: 95 },
  { device_id: 'esp-5d80c2', building_id: 'BLD-103', label: 'Lab services corridor', baseLevel: 4 },
  { device_id: 'esp-5d80d7', building_id: 'BLD-103', label: 'Roof tank room', baseLevel: 5 },
  { device_id: 'esp-5d8102', building_id: 'BLD-103', label: 'Cooling tower basin', baseLevel: 8 },
];

export const DEMO_REGISTRY: RegisteredDevice[] = DEMO_DEVICES.map((d) => ({
  device_id: d.device_id,
  building_id: d.building_id,
  label: d.label,
  last_seen_at: null,
}));

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic noise in [0, 1) for a device and time slot. */
function noise(deviceId: string, slot: number): number {
  let x = hashString(deviceId) ^ Math.imul(slot, 2654435761);
  x ^= x >>> 15;
  x = Math.imul(x, 2246822507);
  x ^= x >>> 13;
  x = Math.imul(x, 3266489909);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const DEMO_CHECK_MS = 60 * 1000;

function demoLevel(d: DemoDevice, t: number, now: number): number {
  const hoursAgo = (now - t) / 3600000;
  const slot = Math.floor(t / DEMO_CHECK_MS);
  const jitter = (noise(d.device_id, slot) - 0.5) * 3;
  let level = d.baseLevel + jitter;

  const wetCurve = (sinceHours: number) => {
    // Water spreads over the sensor pad in about 20 minutes, then holds.
    const rise = Math.min(1, sinceHours / 0.35);
    if (rise < 1) return 12 + rise * 60;
    return 72 + (noise(d.device_id, slot + 7) - 0.5) * 8;
  };

  if (d.wetForHours !== undefined && hoursAgo <= d.wetForHours) {
    level = wetCurve(d.wetForHours - hoursAgo);
  }
  if (d.episode && hoursAgo <= d.episode[0] && hoursAgo >= d.episode[1]) {
    level = wetCurve(d.episode[0] - hoursAgo);
  }
  if (d.episode && hoursAgo < d.episode[1] && hoursAgo > d.episode[1] - 0.5) {
    // Drying out after the episode, over half an hour.
    level = Math.max(level, 70 * (1 - (d.episode[1] - hoursAgo) / 0.5));
  }
  return Math.max(0, Math.min(100, Math.round(level * 10) / 10));
}

function demoRow(d: DemoDevice, t: number, now: number): SensorReadingRow {
  const level = demoLevel(d, t, now);
  return {
    device_id: d.device_id,
    building_id: d.building_id,
    wet: level >= WET_THRESHOLD,
    level,
    timestamp: new Date(t).toISOString(),
  };
}

/** The firmware's rule for when a reading is worth sending. */
function shouldPost(row: SensorReadingRow, last: SensorReadingRow | undefined): boolean {
  if (!last || row.wet !== last.wet || Math.abs(row.level - last.level) >= 10) return true;
  return Date.parse(row.timestamp) - Date.parse(last.timestamp) >= HEARTBEAT_INTERVAL_S * 1000;
}

export function buildDemoHistory(now: number): SensorReadingRow[] {
  const rows: SensorReadingRow[] = [];
  DEMO_DEVICES.forEach((d, i) => {
    const stopAt = now - (d.offlineForMinutes ?? 0) * 60 * 1000;
    let last: SensorReadingRow | undefined;
    // Boards boot at different moments, so their heartbeats are staggered.
    for (let t = now - HISTORY_HOURS * 3600 * 1000 + i * 23 * 1000; t <= stopAt; t += DEMO_CHECK_MS) {
      const row = demoRow(d, t, now);
      if (shouldPost(row, last)) {
        rows.push(row);
        last = row;
      }
    }
  });
  return rows;
}

/** What the simulated boards that are still online send at this moment, if anything. */
export function nextDemoRows(rows: SensorReadingRow[], now: number, historyEnd: number): SensorReadingRow[] {
  const last = new Map<string, SensorReadingRow>();
  for (const r of rows) last.set(r.device_id, r);
  return DEMO_DEVICES.filter((d) => !d.offlineForMinutes)
    .map((d) => demoRow(d, now, historyEnd))
    .filter((r) => shouldPost(r, last.get(r.device_id)));
}
