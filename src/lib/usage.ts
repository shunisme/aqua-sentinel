import type { MeterReading } from '../types';

export interface UsagePoint {
  /** "2026-10-12" for a day, "2026-10-12T21" for an hour. */
  key: string;
  used: number;
  normal: number;
}

const HOUR = 3600 * 1000;
const time = (r: MeterReading) => new Date(r.timestamp).getTime();

/** The last day or days up to the newest reading. More than one day starts at midnight, so no bar or point is a part day at the start. */
export function lastDays(readings: MeterReading[], days: number): MeterReading[] {
  if (readings.length === 0) return [];
  const newest = readings.reduce((a, b) => (time(b) > time(a) ? b : a));
  if (days === 1) return readings.filter((r) => time(r) > time(newest) - 24 * HOUR);
  const first = new Date(`${newest.timestamp.slice(0, 10)}T00:00:00Z`);
  first.setUTCDate(first.getUTCDate() - (days - 1));
  const from = first.toISOString().slice(0, 10);
  return readings.filter((r) => r.timestamp.slice(0, 10) >= from);
}

export function groupUsage(readings: MeterReading[], by: 'hour' | 'day'): UsagePoint[] {
  const points = new Map<string, UsagePoint>();
  for (const r of readings) {
    const key = r.timestamp.slice(0, by === 'day' ? 10 : 13);
    const p = points.get(key) ?? { key, used: 0, normal: 0 };
    p.used += r.consumptionLitres;
    p.normal += r.expectedLitres;
    points.set(key, p);
  }
  return [...points.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** An hour worth looking at: marked by a detection rule, or at least half again over normal by an amount that matters. */
export const isHighHour = (r: MeterReading) =>
  !!r.isAnomalous || (r.consumptionLitres >= r.expectedLitres * 1.5 && r.consumptionLitres - r.expectedLitres >= 50);
