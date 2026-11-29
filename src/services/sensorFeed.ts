import { getSupabase, isSupabaseConfigured } from './supabase';

/**
 * Sensor feed for the ESP leak sensors.
 *
 * Each sensor posts one row to the Supabase table `sensor_readings` every
 * HEARTBEAT_INTERVAL_S seconds (see supabase/sensor_readings.sql). A row is
 * both a reading and a heartbeat: a sensor with no row for OFFLINE_AFTER_S
 * seconds is shown as offline.
 *
 * When Supabase is not configured, or the table does not exist yet, the
 * dashboard runs on a simulated feed built from the demo buildings so the
 * screen can be tried without hardware.
 */

export const HEARTBEAT_INTERVAL_S = 30;
export const OFFLINE_AFTER_S = 120;
/** Level is the water sensor reading scaled to 0–100 by the firmware. */
export const WET_THRESHOLD = 40;
export const HISTORY_HOURS = 24;

export interface SensorReadingRow {
  device_id: string;
  building_id: string;
  wet: boolean;
  /** 0–100, or the raw 0–4095 ADC value, which is scaled on load. */
  level: number;
  timestamp: string;
  rssi?: number | null;
}

export interface SensorDeviceMeta {
  device_id: string;
  label?: string | null;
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
  rssi: number | null;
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
  labels: Record<string, string>,
  now: number
): SensorSnapshot {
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
      rssi: last.rssi ?? null,
      lastSeen,
      wetSince: last.wet ? wetSince : null,
      series,
    });
  });

  const rank: Record<SensorStatus, number> = { wet: 0, offline: 1, dry: 2 };
  devices.sort((a, b) => rank[a.status] - rank[b.status] || a.buildingId.localeCompare(b.buildingId) || a.id.localeCompare(b.id));
  events.sort((a, b) => b.at - a.at);

  return { devices, events: events.filter((e) => e.at <= now) };
}

/* ------------------------------------------------------------------ */
/* Supabase source                                                     */
/* ------------------------------------------------------------------ */

/**
 * Boards may send the raw ESP32 ADC value (0–4095) instead of 0–100, and
 * may leave level empty. Normalise both so the dashboard has one scale.
 */
export function normaliseRow(row: SensorReadingRow): SensorReadingRow {
  const raw = row.level === null || row.level === undefined ? (row.wet ? 100 : 0) : Number(row.level);
  const level = raw > 100 ? (raw / 4095) * 100 : raw;
  return { ...row, level: Math.max(0, Math.min(100, level)) };
}

export interface SupabaseLoadResult {
  ok: boolean;
  rows: SensorReadingRow[];
  labels: Record<string, string>;
  error?: string;
}

export async function loadFromSupabase(): Promise<SupabaseLoadResult> {
  if (!isSupabaseConfigured()) return { ok: false, rows: [], labels: {}, error: 'Supabase is not connected' };
  const client = getSupabase();
  if (!client) return { ok: false, rows: [], labels: {}, error: 'Supabase is not connected' };

  const since = new Date(Date.now() - HISTORY_HOURS * 3600 * 1000).toISOString();
  const { data, error } = await client
    .from('sensor_readings')
    .select('*')
    .gte('timestamp', since)
    .order('timestamp', { ascending: true })
    .limit(50000);

  if (error) return { ok: false, rows: [], labels: {}, error: error.message };

  // Optional table with human labels for each device. Missing table is fine.
  const labels: Record<string, string> = {};
  const meta = await client.from('sensor_devices').select('device_id,label');
  if (!meta.error && meta.data) {
    for (const m of meta.data as SensorDeviceMeta[]) {
      if (m.label) labels[m.device_id] = m.label;
    }
  }

  return { ok: true, rows: ((data || []) as SensorReadingRow[]).map(normaliseRow), labels };
}

export function subscribeToSupabase(onRow: (row: SensorReadingRow) => void): () => void {
  const client = getSupabase();
  if (!client) return () => {};
  const channel = client
    .channel('sensor_readings_live')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sensor_readings' }, (payload) => {
      onRow(normaliseRow(payload.new as SensorReadingRow));
    })
    .subscribe();
  return () => {
    client.removeChannel(channel);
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
  rssi: number;
  /** Hours ago the sensor got wet and stayed wet. */
  wetForHours?: number;
  /** A past wet episode that dried: [startHoursAgo, endHoursAgo]. */
  episode?: [number, number];
  /** Minutes ago the sensor stopped reporting. */
  offlineForMinutes?: number;
}

export const DEMO_DEVICES: DemoDevice[] = [
  { device_id: 'esp-3c61a8', building_id: 'BLD-102', label: 'Riser cupboard, level 3', baseLevel: 4, rssi: -61, wetForHours: 3.2 },
  { device_id: 'esp-3c61b2', building_id: 'BLD-102', label: 'Pump room floor', baseLevel: 3, rssi: -58 },
  { device_id: 'esp-3c62f0', building_id: 'BLD-102', label: 'Bathroom block B, level 2', baseLevel: 6, rssi: -70 },
  { device_id: 'esp-7a1e04', building_id: 'BLD-109', label: 'Balance tank room', baseLevel: 7, rssi: -66, wetForHours: 0.8 },
  { device_id: 'esp-7a1e19', building_id: 'BLD-109', label: 'Filter plant sump', baseLevel: 9, rssi: -73 },
  { device_id: 'esp-91c4d3', building_id: 'BLD-106', label: 'Cleanroom chiller tray', baseLevel: 5, rssi: -55, episode: [9.5, 7] },
  { device_id: 'esp-91c4e8', building_id: 'BLD-106', label: 'RO water plant', baseLevel: 4, rssi: -62 },
  { device_id: 'esp-0b2a71', building_id: 'BLD-101', label: 'Basement plant room', baseLevel: 3, rssi: -68 },
  { device_id: 'esp-0b2a9c', building_id: 'BLD-101', label: 'Washroom riser, level 1', baseLevel: 2, rssi: -77, offlineForMinutes: 47 },
  { device_id: 'esp-5d80c2', building_id: 'BLD-103', label: 'Lab services corridor', baseLevel: 4, rssi: -64 },
  { device_id: 'esp-5d80d7', building_id: 'BLD-103', label: 'Roof tank room', baseLevel: 5, rssi: -71 },
  { device_id: 'esp-5d8102', building_id: 'BLD-103', label: 'Cooling tower basin', baseLevel: 8, rssi: -69 },
];

export const DEMO_LABELS: Record<string, string> = Object.fromEntries(
  DEMO_DEVICES.map((d) => [d.device_id, d.label])
);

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

function demoLevel(d: DemoDevice, t: number, now: number): number {
  const hoursAgo = (now - t) / 3600000;
  const slot = Math.floor(t / (HEARTBEAT_INTERVAL_S * 1000));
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
  const slot = Math.floor(t / (HEARTBEAT_INTERVAL_S * 1000));
  return {
    device_id: d.device_id,
    building_id: d.building_id,
    wet: level >= WET_THRESHOLD,
    level,
    timestamp: new Date(t).toISOString(),
    rssi: d.rssi + Math.round((noise(d.device_id, slot + 3) - 0.5) * 6),
  };
}

/**
 * The simulated history: one row a minute for older data, which stays under
 * the offline gap, and one per heartbeat for the last half hour.
 */
export function buildDemoHistory(now: number): SensorReadingRow[] {
  const rows: SensorReadingRow[] = [];
  const start = now - HISTORY_HOURS * 3600 * 1000;
  const coarse = 60 * 1000;
  const fine = HEARTBEAT_INTERVAL_S * 1000;
  const fineFrom = now - 30 * 60 * 1000;

  for (const d of DEMO_DEVICES) {
    const stopAt = d.offlineForMinutes ? now - d.offlineForMinutes * 60 * 1000 : now;
    for (let t = Math.ceil(start / coarse) * coarse; t < fineFrom; t += coarse) {
      if (t <= stopAt) rows.push(demoRow(d, t, now));
    }
    for (let t = Math.ceil(fineFrom / fine) * fine; t <= now; t += fine) {
      if (t <= stopAt) rows.push(demoRow(d, t, now));
    }
  }
  return rows;
}

/** One heartbeat from every simulated sensor that is still online. */
export function nextDemoRows(now: number, historyEnd: number): SensorReadingRow[] {
  return DEMO_DEVICES.filter((d) => !d.offlineForMinutes).map((d) => demoRow(d, now, historyEnd));
}
