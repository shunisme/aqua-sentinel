import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLeaks } from '../../hooks/useLeaks';
import { DEMO_DEVICES, LEVEL_RAW_DRY, rawFromLevelPct } from '../../services/sensorFeed';

/** The sample sensor that gets wet. It belongs to a building with no other open problem. */
const SENSOR = DEMO_DEVICES.find((d) => d.device_id === 'esp-5d80c2')!;

const STAGES = ['Find the leak', 'Send a plumber', 'Record what is wrong', 'Record the repair'];

/** Where to click next: the `data-guide` name of an element, and what to say beside it. */
type Hint = [target: string, text: string];

const GAP = 14;
const EDGE = 12;

const find = (name: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-guide="${name}"]`)].find((el) => el.getClientRects().length > 0) ?? null;

/** How long to wait after the last key before pointing at the next field. */
const TYPING_PAUSE_MS = 1500;

/**
 * Walks through one leak from alert to repair. The user presses the real
 * buttons, and the step is worked out from what has been done and what is on
 * screen, so taking another route never breaks it.
 */
export const DemoGuide: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { alerts, buildings, currentUser, currentPage, switchRole, setCurrentPage, setSelectedAlertId, addLocalReading, forgetLocalDevice } = useApp();
  const [run, setRun] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [hint, setHint] = useState<Hint | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  // One wet reading starts the story, the same as a real board would. A story that
  // was stopped halfway is cleared first, or the new alert would join its job.
  useEffect(() => {
    if (currentUser.role !== 'admin') switchRole('admin');
    setSelectedAlertId(null);
    setCurrentPage('sensors');
    forgetLocalDevice(SENSOR.device_id);
    addLocalReading({ deviceId: SENSOR.device_id, buildingId: SENSOR.building_id, wet: false, level: LEVEL_RAW_DRY });
    const id = window.setTimeout(() => addLocalReading({ deviceId: SENSOR.device_id, buildingId: SENSOR.building_id, wet: true, level: rawFromLevelPct(78) }), 900);
    setStartedAt(Date.now());
    return () => window.clearTimeout(id);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps

  const alert = alerts.find((a) => a.deviceId === SENSOR.device_id && Date.parse(a.detectedAt) >= startedAt);
  const leak = useLeaks().find((l) => alert && l.alerts.includes(alert));
  const job = leak?.job;
  const ended = leak?.stage === 'done';
  const repaired = !!job?.repair;
  const stage = ended ? 4 : !job ? (currentPage === 'alerts' ? 1 : 0) : leak?.stage === 'repair' ? 3 : 2;

  // With the pipe fixed, the sensor dries out.
  useEffect(() => {
    if (repaired) addLocalReading({ deviceId: SENSOR.device_id, buildingId: SENSOR.building_id, wet: false, level: LEVEL_RAW_DRY });
  }, [repaired, addLocalReading]);

  const place = buildings.find((b) => b.id === SENSOR.building_id)?.name ?? 'the building';

  const typed = useRef(new Map<string, { value: string; at: number }>());
  /** Whether a field is still empty, or the person is in the middle of typing in it. */
  const unfinished = (name: string) => {
    const el = find(name) as HTMLInputElement | null;
    if (!el) return false;
    if (!el.value.trim()) return true;
    if (typed.current.get(name)?.value !== el.value) typed.current.set(name, { value: el.value, at: performance.now() });
    return document.activeElement === el && performance.now() - typed.current.get(name)!.at < TYPING_PAUSE_MS;
  };

  /** The first of these that is on screen is the next thing to do. */
  const nextHint = (): Hint | null => {
    if (!leak || ended) return null;
    const options: Hint[] = [];
    if (!job) {
      options.push(
        [`send-${leak.buildingId}`, 'The form is filled in from the alert. Change the plumber if you like, then press Send.'],
        [`step-${leak.id}`, 'The next step is always the first button here. Press Send a plumber.'],
      );
    } else {
      options.push(
        unfinished('field-cause')
          ? ['field-cause', 'You are the plumber now. Type what is causing the leak, such as "Corroded pipe joint".']
          : [`findings-${job.id}`, 'Press Save findings.'],
        unfinished('field-work')
          ? ['field-work', 'Type what you did, such as "Replaced the joint".']
          : unfinished('field-cost')
          ? ['field-cost', 'Type what it cost in ringgit, such as 45.']
          : [`repair-${job.id}`, 'Press Mark solved to finish the job.'],
        [`step-${leak.id}`, leak.stage === 'repair' ? 'The cause is known. Press Record repair.' : job.status === 'Inspecting' ? 'You found the leak. Press Add findings.' : 'The plumber has arrived. Press Start inspection.'],
      );
    }
    options.push(
      ['panel-close', 'This is a different one. Close it first.'],
      [`leak-${leak.id}`, job ? 'This is the leak you are working on. Open it.' : 'This is the new leak, at the top because it is critical. Open it.'],
      ['tab-open', 'The leak is in the open list.'],
      ['nav-alerts', job ? 'Open Leaks and repairs to carry on.' : `A sensor in ${place} just got wet. Open Leaks and repairs.`],
    );
    options.push(['menu', 'Open the menu.']);
    return options.find(([name]) => find(name)) ?? null;
  };
  const next = useRef(nextHint);
  next.current = nextHint;

  // Follow the element every frame, since panels slide and lists scroll.
  useLayoutEffect(() => {
    let frame = 0;
    let target = '';
    let changedAt = 0;
    let box: number[] | null = null;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const follow = (now: number) => {
      frame = requestAnimationFrame(follow);
      const h = next.current();
      const el = h && find(h[0]);
      const c = card.current;
      const r = ring.current;
      if (!c || !r) return;
      if ((h?.[1] ?? '') + (h?.[0] ?? '') !== target) {
        target = (h?.[1] ?? '') + (h?.[0] ?? '');
        changedAt = now;
        setHint(h);
        el?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
      }
      const W = document.documentElement.clientWidth;
      const H = window.innerHeight;
      const { offsetWidth: cw, offsetHeight: ch } = c;
      if (!el) {
        box = null;
        r.style.opacity = '0';
        c.style.transform = `translate(${W - cw - Math.min(24, EDGE * 2)}px, ${H - ch - 24}px)`;
        return;
      }
      const b = el.getBoundingClientRect();
      const goal = [b.left - 4, b.top - 4, b.width + 8, b.height + 8];
      const ease = calm || now - changedAt > 450 ? 1 : 0.22;
      box = box ? box.map((v, i) => v + (goal[i] - v) * ease) : goal;
      const [x, y, w, h2] = box;
      r.style.opacity = '1';
      r.style.transform = `translate(${x}px, ${y}px)`;
      r.style.width = `${w}px`;
      r.style.height = `${h2}px`;

      // Beside the element where there is room, otherwise below or above it.
      const clampX = (v: number) => Math.max(EDGE, Math.min(W - cw - EDGE, v));
      const clampY = (v: number) => Math.max(EDGE, Math.min(H - ch - EDGE, v));
      let cx: number;
      let cy: number;
      if (x + w + GAP + cw + EDGE <= W) [cx, cy] = [x + w + GAP, clampY(y + h2 / 2 - ch / 2)];
      else if (x - GAP - cw >= EDGE) [cx, cy] = [x - GAP - cw, clampY(y + h2 / 2 - ch / 2)];
      else if (y + h2 + GAP + ch + EDGE <= H) [cx, cy] = [clampX(x), y + h2 + GAP];
      else [cx, cy] = [clampX(x), clampY(y - GAP - ch)];
      c.style.transform = `translate(${cx}px, ${cy}px)`;
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, []);

  return createPortal(
    <div className="print:hidden">
      <div ref={ring} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[60] rounded-xl border-2 border-water opacity-0" />
      <section ref={card} aria-label="Demo guide" className="fixed left-0 top-0 z-[60] w-[min(300px,calc(100vw-24px))] rounded-xl border border-line bg-surface dark:bg-raised p-4 text-sm shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[13px] text-ink-3">{ended ? 'Demo finished' : `Step ${stage + 1} of ${STAGES.length}`}</p>
            <h2 className="mt-0.5 text-base">{ended ? (repaired ? 'The leak is fixed' : 'Closed without a repair') : STAGES[stage]}</h2>
          </div>
          <button onClick={onClose} aria-label="Stop the demo" className="-mr-2 -mt-1 flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-2 hover:bg-page hover:text-ink">
            <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>
        <p role="status" className="mt-2 leading-6 text-ink-2">
          {ended
            ? repaired
              ? 'The sensor is dry again, and the whole story is under Closed.'
              : 'Run it again and record a leak to see the repair steps.'
            : hint?.[1] ?? (alert ? 'One moment' : 'Watch the list. A sensor is about to get wet.')}
        </p>
        {ended && (
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={onClose}>Finish</button>
            <button className="btn-quiet" onClick={() => setRun(run + 1)}>Run again</button>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
};
