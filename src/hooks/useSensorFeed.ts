import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_LABELS,
  HEARTBEAT_INTERVAL_S,
  HISTORY_HOURS,
  SensorReadingRow,
  SensorSnapshot,
  buildDemoHistory,
  deriveSnapshot,
  loadFromSupabase,
  nextDemoRows,
  subscribeToSupabase,
} from '../services/sensorFeed';

export type FeedSource = 'loading' | 'supabase' | 'demo';

export interface SensorFeed extends SensorSnapshot {
  source: FeedSource;
  /** Why the demo feed is in use, when it is. */
  sourceNote: string | null;
  now: number;
  lastRowAt: number | null;
}

const TICK_MS = 1000;

export function useSensorFeed(): SensorFeed {
  const [source, setSource] = useState<FeedSource>('loading');
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<SensorReadingRow[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const anchorRef = useRef(Date.now());

  // Load history once, from Supabase when it has the table, else simulate.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    loadFromSupabase().then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setRows(res.rows);
        setLabels(res.labels);
        setSource('supabase');
        unsubscribe = subscribeToSupabase((row) => {
          setRows((prev) => [...prev, row]);
        });
      } else {
        const anchor = Date.now();
        anchorRef.current = anchor;
        setRows(buildDemoHistory(anchor));
        setLabels(DEMO_LABELS);
        setSource('demo');
        setSourceNote(
          res.error === 'Supabase is not connected'
            ? 'Simulated sensors. Connect Supabase in Settings to read sensor_readings'
            : `Simulated sensors. sensor_readings could not be read: ${res.error}`
        );
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Clock for heartbeat ages, and simulated heartbeats in demo mode.
  useEffect(() => {
    let lastBeat = Date.now();
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (source === 'demo' && t - lastBeat >= HEARTBEAT_INTERVAL_S * 1000) {
        lastBeat = t;
        setRows((prev) => {
          const cutoff = t - HISTORY_HOURS * 3600 * 1000;
          const kept = prev[0] && Date.parse(prev[0].timestamp) < cutoff
            ? prev.filter((r) => Date.parse(r.timestamp) >= cutoff)
            : prev;
          return [...kept, ...nextDemoRows(t, anchorRef.current)];
        });
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [source]);

  // Recompute device state only when rows change or every few seconds.
  const coarseNow = Math.floor(now / 5000) * 5000;
  const snapshot = useMemo(
    () => deriveSnapshot(rows, labels, coarseNow),
    [rows, labels, coarseNow]
  );

  const lastRowAt = useMemo(() => {
    let max = 0;
    for (const r of rows) {
      const t = Date.parse(r.timestamp);
      if (t > max) max = t;
    }
    return max || null;
  }, [rows]);

  return { ...snapshot, source, sourceNote, now, lastRowAt };
}
