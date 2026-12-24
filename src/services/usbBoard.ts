import { useSyncExternalStore } from 'react';
import { LEVEL_RAW_DRY, LEVEL_RAW_WET, WET_THRESHOLD } from './sensorFeed';

/**
 * An ESP32 plugged into this computer, read through the browser's Web Serial API.
 *
 * It understands the lines both sketches in firmware/ print, such as
 * "[live] wet=true level=42% raw=2880", and a bare raw number per line, so
 * Serial.println(analogRead(34)) is enough. The connection lives outside React
 * so it survives a change of page.
 */

const BAUD_RATE = 115200;
/** WET_DEBOUNCE_MS in the firmware. Used when the board sends only raw numbers. */
const SETTLE_MS = 2000;
const CALIBRATION_KEY = 'aqua_sentinel_usb_calibration';

export interface UsbReading {
  wet: boolean;
  /** 0 (dry) to 100 (covered). */
  level: number;
  /** Raw ADC value, or null when the board has only a digital sensor. */
  raw: number | null;
}

export interface UsbBoard {
  status: 'off' | 'connecting' | 'on';
  /** Null until the first line that holds a reading. */
  reading: UsbReading | null;
  /** When that reading came in. */
  heardAt: number | null;
  /** The board decides wet or dry itself, so it needs no calibration here. */
  decides: boolean;
  error: string | null;
}

interface SerialPortLike {
  readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals?(signals: { dataTerminalReady: boolean; requestToSend: boolean }): Promise<void>;
}
type SerialNavigator = Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } };

export const usbSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator;

export interface ParsedLine {
  wet: boolean | null;
  level: number | null;
  raw: number | null;
}

/** What one line of serial output says about the sensor, or null when it says nothing. */
export function parseLine(line: string): ParsedLine | null {
  const text = line.trim();
  if (/^\d{1,4}$/.test(text)) return Number(text) <= 4095 ? { wet: null, level: null, raw: Number(text) } : null;
  // The queue and upload logs repeat older readings.
  if (/^\[(http|queue|wifi)\]/.test(text)) return null;
  const field = (name: string, value: string) => text.match(new RegExp(`\\b${name}"?\\s*[=:]\\s*(${value})\\b`, 'i'))?.[1] ?? null;
  const wet = field('wet', 'true|false|1|0');
  const raw = field('raw', '\\d{1,4}');
  const level = field('level', '\\d{1,3}');
  if (wet === null && raw === null) return null;
  return { wet: wet === null ? null : /true|1/i.test(wet), level: level === null ? null : Math.min(100, Number(level)), raw: raw === null ? null : Math.min(4095, Number(raw)) };
}

function loadCalibration() {
  try {
    const c = JSON.parse(localStorage.getItem(CALIBRATION_KEY) || 'null');
    if (Number.isFinite(c?.dry) && Number.isFinite(c?.wet) && c.dry !== c.wet) return c as { dry: number; wet: number };
  } catch {
    // Fall through to the firmware's own values.
  }
  return { dry: LEVEL_RAW_DRY, wet: LEVEL_RAW_WET };
}

let calibration = loadCalibration();
let state: UsbBoard = { status: 'off', reading: null, heardAt: null, decides: false, error: null };
let port: SerialPortLike | null = null;
let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
let candidate: { wet: boolean; since: number } | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<UsbBoard>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function take(line: string) {
  const p = parseLine(line);
  if (!p) return;
  const fromRaw = p.raw === null ? null : Math.max(0, Math.min(100, ((p.raw - calibration.dry) / (calibration.wet - calibration.dry)) * 100));

  if (p.wet !== null) {
    set({ decides: true, heardAt: Date.now(), reading: { wet: p.wet, level: p.level ?? fromRaw ?? (p.wet ? 100 : 0), raw: p.raw } });
    return;
  }
  if (state.decides || fromRaw === null) return;
  const reads = fromRaw >= WET_THRESHOLD;
  const now = Date.now();
  if (!candidate || candidate.wet !== reads) candidate = { wet: reads, since: now };
  const before = state.reading?.wet;
  const wet = before === undefined || now - candidate.since >= SETTLE_MS ? reads : before;
  set({ heardAt: now, reading: { wet, level: fromRaw, raw: p.raw } });
}

async function readAll(from: SerialPortLike) {
  const decoder = new TextDecoder();
  let rest = '';
  // A framing error ends one stream and the port offers a new one.
  while (from.readable && port === from) {
    reader = from.readable.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        const lines = (rest + decoder.decode(value, { stream: true })).split(/\r?\n/);
        rest = (lines.pop() ?? '').slice(-500);
        lines.forEach(take);
      }
    } catch (err) {
      if ((err as DOMException).name === 'NetworkError') throw err;
    } finally {
      reader.releaseLock();
      reader = null;
    }
  }
}

/** Has to run from a click, because the browser asks which port to use. */
export async function connectUsb() {
  const { serial } = navigator as SerialNavigator;
  if (!serial || state.status !== 'off') return;
  set({ status: 'connecting', error: null, reading: null, heardAt: null, decides: false });
  candidate = null;
  let chosen: SerialPortLike;
  try {
    chosen = await serial.requestPort();
  } catch (err) {
    const cancelled = (err as DOMException).name === 'NotFoundError';
    set({ status: 'off', error: cancelled ? null : 'The browser blocked access to USB. Check the site permissions and try again.' });
    return;
  }
  try {
    await chosen.open({ baudRate: BAUD_RATE });
  } catch {
    set({ status: 'off', error: 'The port is busy. Close the Serial Monitor in Arduino IDE and try again.' });
    return;
  }
  // Both lines low, or some boards are held in reset while the port is open.
  await chosen.setSignals?.({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
  port = chosen;
  set({ status: 'on' });

  let lost = false;
  try {
    await readAll(chosen);
    lost = port === chosen;
  } catch {
    lost = true;
  }
  if (port === chosen) port = null;
  await chosen.close().catch(() => {});
  set({ status: 'off', reading: null, heardAt: null, error: lost ? 'The board was unplugged.' : null });
}

export async function disconnectUsb() {
  port = null;
  await reader?.cancel().catch(() => {});
}

/** Takes the current reading as fully dry or fully wet, for sensors that differ from ours. */
export function calibrateUsb(as: 'dry' | 'wet') {
  const raw = state.reading?.raw;
  if (raw === null || raw === undefined) return;
  const next = { ...calibration, [as]: raw };
  if (next.dry === next.wet) return;
  calibration = next;
  localStorage.setItem(CALIBRATION_KEY, JSON.stringify(calibration));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useUsbBoard = () => useSyncExternalStore(subscribe, () => state);
