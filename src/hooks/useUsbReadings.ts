import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { HEARTBEAT_INTERVAL_S, rawFromLevelPct } from '../services/sensorFeed';
import { useUsbBoard, type UsbReading } from '../services/usbBoard';

export const USB_DEVICE_ID = 'usb-board';
const BUILDING_KEY = 'aqua_sentinel_usb_building';

export const loadUsbBuilding = () => localStorage.getItem(BUILDING_KEY);
export const saveUsbBuilding = (id: string) => localStorage.setItem(BUILDING_KEY, id);

/** Passes a USB board's readings to the dashboard by the firmware's own rules for when a reading is worth sending. */
export function useUsbReadings() {
  const { buildings, addLocalReading } = useApp();
  const { reading } = useUsbBoard();
  const sent = useRef<(UsbReading & { at: number }) | null>(null);

  useEffect(() => {
    if (!reading) {
      sent.current = null;
      return;
    }
    const last = sent.current;
    const now = Date.now();
    const due = !last || reading.wet !== last.wet || (Math.abs(reading.level - last.level) >= 10 && now - last.at >= 5000) || now - last.at >= HEARTBEAT_INTERVAL_S * 1000;
    if (!due) return;
    sent.current = { ...reading, at: now };
    const saved = loadUsbBuilding();
    const buildingId = buildings.find((b) => b.id === saved)?.id ?? buildings[0]?.id;
    if (buildingId) addLocalReading({ deviceId: USB_DEVICE_ID, buildingId, wet: reading.wet, level: rawFromLevelPct(reading.level) });
  }, [reading, buildings, addLocalReading]);
}
