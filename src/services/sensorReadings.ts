import type { RealtimeChannel } from '@supabase/supabase-js';
import { SensorReading } from '../types';
import { getSupabase } from './supabase';

/**
 * Live ESP water-sensor readings stored in Supabase (public.sensor_readings).
 * See supabase/migrations/20261129000000_sensor_readings.sql for the schema,
 * RLS policies and the ingest RPC the firmware calls.
 *
 * Reading requires a signed-in Supabase user; guest/demo sessions get nothing.
 */

interface SensorReadingRow {
  id: number | string;
  device_id: string;
  building_id: string;
  wet: boolean;
  level: number | null;
  timestamp: string;
}

const COLUMNS = 'id, device_id, building_id, wet, level, timestamp';

export const mapSensorReadingRow = (row: SensorReadingRow): SensorReading => ({
  id: String(row.id),
  deviceId: row.device_id,
  buildingId: row.building_id,
  wet: Boolean(row.wet),
  level: row.level ?? null,
  timestamp: new Date(row.timestamp).toISOString(),
});

export interface FetchSensorReadingsOptions {
  /** Only readings newer than this many hours. Default 24. */
  sinceHours?: number;
  /** Restrict to one building. */
  buildingId?: string;
  /** Max rows. Default 1000. */
  limit?: number;
}

/**
 * Load recent readings, oldest first.
 */
export const fetchRecentSensorReadings = async (
  options: FetchSensorReadingsOptions = {}
): Promise<{ readings: SensorReading[]; error: string | null }> => {
  const client = getSupabase();
  if (!client) return { readings: [], error: 'Supabase is not configured.' };

  const { sinceHours = 24, buildingId, limit = 1000 } = options;
  const since = new Date(Date.now() - sinceHours * 3600_000).toISOString();

  let query = client
    .from('sensor_readings')
    .select(COLUMNS)
    .gte('timestamp', since)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (buildingId) query = query.eq('building_id', buildingId);

  const { data, error } = await query;
  if (error) return { readings: [], error: error.message };

  const readings = ((data || []) as SensorReadingRow[]).map(mapSensorReadingRow).reverse();
  return { readings, error: null };
};

export type SensorSubscriptionStatus = 'connecting' | 'live' | 'error' | 'closed';

export interface SubscribeSensorReadingsOptions {
  /** Restrict to one building (server-side filter). */
  buildingId?: string;
  onStatus?: (status: SensorSubscriptionStatus, error?: string) => void;
}

/**
 * Stream new readings as the ESP boards insert them.
 * Returns an unsubscribe function. Safe to call when Supabase is not
 * configured (returns a no-op).
 */
export const subscribeToSensorReadings = (
  onReading: (reading: SensorReading) => void,
  options: SubscribeSensorReadingsOptions = {}
): (() => void) => {
  const client = getSupabase();
  if (!client) {
    options.onStatus?.('closed', 'Supabase is not configured.');
    return () => {};
  }

  const channelName = `sensor_readings:${options.buildingId || 'all'}:${Math.random().toString(36).slice(2, 8)}`;
  options.onStatus?.('connecting');

  const channel: RealtimeChannel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'sensor_readings',
        ...(options.buildingId ? { filter: `building_id=eq.${options.buildingId}` } : {}),
      },
      (payload) => {
        if (payload.new) onReading(mapSensorReadingRow(payload.new as SensorReadingRow));
      }
    )
    .subscribe((status, err) => {
      if (status === 'SUBSCRIBED') options.onStatus?.('live');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') options.onStatus?.('error', err?.message || status);
      else if (status === 'CLOSED') options.onStatus?.('closed');
    });

  return () => {
    client.removeChannel(channel);
  };
};

/**
 * Latest reading per device, e.g. for a "sensors" status panel.
 */
export const latestReadingPerDevice = (readings: SensorReading[]): SensorReading[] => {
  const latest = new Map<string, SensorReading>();
  for (const r of readings) {
    const prev = latest.get(r.deviceId);
    if (!prev || new Date(r.timestamp).getTime() >= new Date(prev.timestamp).getTime()) {
      latest.set(r.deviceId, r);
    }
  }
  return Array.from(latest.values());
};
