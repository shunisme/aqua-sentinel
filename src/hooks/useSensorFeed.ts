import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { fetchRegisteredDevices } from '../services/sensorReadings';
import {
  DEMO_REGISTRY,
  HISTORY_HOURS,
  RegisteredDevice,
  SensorReadingRow,
  SensorSnapshot,
  buildDemoHistory,
  deriveSnapshot,
  nextDemoRows,
  rowFromReading,
} from '../services/sensorFeed';

export interface SensorFeed extends SensorSnapshot {
  /** 'live' reads the boards in Supabase, 'demo' runs simulated ones. */
  source: 'live' | 'demo';
  now: number;
  lastRowAt: number | null;
}

const DEMO_CHECK_MS = 60 * 1000;

/** Device state for the Sensors page, from the one feed held in AppContext. */
export function useSensorFeed(): SensorFeed {
  const { sensorReadings, sensorFeedStatus } = useApp();
  const live = sensorFeedStatus !== 'closed';

  const [now, setNow] = useState(() => Date.now());
  const [registered, setRegistered] = useState<RegisteredDevice[]>([]);
  const [anchor] = useState(() => Date.now());
  const [demoRows, setDemoRows] = useState<SensorReadingRow[]>([]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    fetchRegisteredDevices().then((d) => !cancelled && setRegistered(d));
    return () => {
      cancelled = true;
    };
  }, [live]);

  useEffect(() => {
    if (live) return;
    setDemoRows(buildDemoHistory(anchor));
    const id = window.setInterval(() => {
      const t = Date.now();
      setDemoRows((prev) => {
        const cutoff = t - HISTORY_HOURS * 3600 * 1000;
        return [...prev.filter((r) => Date.parse(r.timestamp) >= cutoff), ...nextDemoRows(prev, t, anchor)];
      });
    }, DEMO_CHECK_MS);
    return () => window.clearInterval(id);
  }, [live, anchor]);

  const rows = useMemo(
    () => (live ? sensorReadings.map(rowFromReading) : demoRows),
    [live, sensorReadings, demoRows]
  );

  const coarseNow = Math.floor(now / 5000) * 5000;
  const snapshot = useMemo(
    () => deriveSnapshot(rows, live ? registered : DEMO_REGISTRY, coarseNow),
    [rows, live, registered, coarseNow]
  );

  const lastRowAt = useMemo(
    () => snapshot.devices.reduce<number | null>((max, d) => (max === null || d.lastSeen > max ? d.lastSeen : max), null),
    [snapshot]
  );

  return { ...snapshot, source: live ? 'live' : 'demo', now, lastRowAt };
}
