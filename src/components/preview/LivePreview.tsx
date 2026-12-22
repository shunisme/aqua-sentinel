import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LeakSimulation, LeakSize, LiveReading, PREVIEW_WET_AT, PreviewSnapshot, TRACE_SECONDS } from './leakSimulation';
import { useUsbBoard } from '../../services/usbBoard';
import { ConnectPanel } from './ConnectPanel';
import type { LabelName, LeakScene, ViewName } from './LeakScene';

interface LivePreviewProps {
  /** Follow a real sensor instead of the simulated leak. */
  live?: LiveReading | null;
  liveName?: string;
  className?: string;
}

const SIZES: Array<[LeakSize, string]> = [
  ['drip', 'Drip'],
  ['steady', 'Steady'],
  ['burst', 'Burst'],
];

const VIEW_NAMES: Array<[ViewName, string]> = [
  ['all', 'All'],
  ['joint', 'Pipe'],
  ['sensor', 'Sensor'],
  ['board', 'ESP32'],
  ['dashboard', 'Dashboard'],
];

const LABELS: Array<{ id: LabelName; title: string; dx: number; dy: number }> = [
  { id: 'joint', title: 'Pipe joint', dx: -150, dy: -34 },
  { id: 'sensor', title: 'Water sensor', dx: 40, dy: 56 },
  { id: 'board', title: 'ESP32', dx: 44, dy: 40 },
  { id: 'dashboard', title: 'Dashboard', dx: 64, dy: -54 },
];

export const LivePreview: React.FC<LivePreviewProps> = ({ live: wifi = null, liveName: wifiName, className = '' }) => {
  const usb = useUsbBoard();
  const onUsb = usb.status === 'on';
  // A board on the cable is what the person is holding, so it comes first.
  const live = usb.reading ?? wifi;
  const liveName = usb.reading ? 'your ESP32' : wifiName;
  const [connecting, setConnecting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<LeakScene | null>(null);
  const labelRefs = useRef<Partial<Record<LabelName, HTMLDivElement | null>>>({});
  const [sim] = useState(() => new LeakSimulation());
  const [snap, setSnap] = useState<PreviewSnapshot>(() => sim.snapshot());
  const [scene, setScene] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<ViewName>('all');
  const [xray, setXray] = useState(false);

  useEffect(() => sim.follow(live), [sim, live?.wet, live?.level]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load three.js only once the section is close, and run only while it is on screen.
  useEffect(() => {
    const root = rootRef.current!;
    const stage = stageRef.current!;
    let cancelled = false;
    let requested = false;
    let frame = 0;
    let last = 0;
    let sinceSnap = 0;
    let visible = false;
    let autoStarted = false;
    let failed = false;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const placeLabels = (s: LeakScene) => {
      for (const { id, dx, dy } of LABELS) {
        const el = labelRefs.current[id];
        if (!el) continue;
        const p = s.project(id);
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
        el.style.setProperty('--dx', `${dx}px`);
        el.style.setProperty('--dy', `${dy}px`);
      }
    };

    const advance = (dt: number) => {
      const s = sceneRef.current;
      if (s) s.step(dt);
      else sim.step(dt);
      sinceSnap += dt;
      if (sinceSnap >= 0.1) {
        sinceSnap = 0;
        setSnap(sim.snapshot());
      }
    };
    const draw = () => {
      const s = sceneRef.current;
      if (!s) return;
      s.render();
      placeLabels(s);
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const passed = (now - last) / 1000 || 0;
      const dt = Math.min(0.05, passed);
      last = now;
      if (!sceneRef.current && !failed) return;
      if (!autoStarted && !calm && sim.t > 2.4) {
        autoStarted = true;
        if (!sim.live && sim.volume === 0) sim.start();
      }
      sceneRef.current?.keepUp(passed);
      advance(dt);
      draw();
    };
    const setRunning = (on: boolean) => {
      cancelAnimationFrame(frame);
      if (!on) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    };

    const load = () => {
      if (requested) return;
      requested = true;
      import('./LeakScene')
        .then(({ LeakScene }) => {
          if (cancelled) return;
          const s = new LeakScene(stage, sim, calm);
          sceneRef.current = s;
          setScene('ready');
          if (import.meta.env.DEV) {
            Object.assign(window, { __preview: { sim, scene: s, stop: () => setRunning(false), advance, draw, snap: () => setSnap(sim.snapshot()) } });
          }
        })
        .catch((err) => {
          console.warn('3D preview unavailable:', err);
          failed = true;
          if (!cancelled) setScene('failed');
        });
    };

    const near = new IntersectionObserver(([e]) => e.isIntersecting && load(), { rootMargin: '600px' });
    const onScreen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      setRunning(visible && !document.hidden);
    });
    const onHide = () => setRunning(visible && !document.hidden);
    const size = new ResizeObserver(() => {
      sceneRef.current?.resize();
      draw();
    });
    near.observe(root);
    onScreen.observe(root);
    size.observe(stage);
    document.addEventListener('visibilitychange', onHide);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      near.disconnect();
      onScreen.disconnect();
      size.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [sim]);

  const act = (fn: () => void) => () => {
    fn();
    setSnap(sim.snapshot());
  };

  const following = snap.live;
  const steps = [
    {
      done: snap.leaking || snap.volume > 0,
      title: following ? 'Water at the sensor' : 'The joint leaks',
      text: snap.leaking ? 'Water is running into the tray' : snap.volume > 0 ? 'The valve is closed, the tray is still wet' : 'No water in the tray',
    },
    {
      done: snap.touching,
      title: 'Water reaches the sensor',
      text: snap.touching ? `Raw reading fell from 4095 to ${snap.raw}` : 'Raw reading is 4095, which means dry',
    },
    {
      done: snap.wet,
      title: 'The ESP32 makes sure',
      text:
        snap.settling !== null
          ? `Reads ${snap.wet ? 'dry' : 'wet'}, waiting ${snap.settling.toFixed(1)} s to be sure`
          : snap.wet
          ? 'Wet for 2 s, status light on'
          : 'Checks the sensor five times a second',
    },
    {
      done: snap.dashboardWet,
      title: 'The dashboard raises the alert',
      text: snap.dashboardWet ? 'Critical, water detected' : 'Shows the sensor as dry',
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <div ref={rootRef} className={`overflow-hidden rounded-xl border border-line bg-surface ${className}`}>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
        <div className="relative bg-gradient-to-b from-[var(--stage-top)] to-[var(--stage-bottom)]">
          <div ref={stageRef} className="h-[380px] w-full cursor-grab active:cursor-grabbing sm:h-[540px] lg:h-[640px]" />
          <span className="sr-only">
            3D model of a sink cabinet. A copper pipe can leak into a tray holding a water sensor, which is wired to an ESP32 that updates a dashboard.
          </span>

          {scene === 'ready' && (
            <div className="pointer-events-none absolute inset-0 hidden overflow-hidden md:block" aria-hidden="true">
              {LABELS.map((l) => (
                <div
                  key={l.id}
                  ref={(el) => (labelRefs.current[l.id] = el)}
                  className={`absolute left-0 top-0 transition-opacity duration-200 ${view === 'all' ? 'opacity-100' : 'opacity-0'}`}
                >
                  <svg className="absolute left-0 top-0 overflow-visible" width="1" height="1">
                    <line x1="0" y1="0" x2={l.dx} y2={l.dy} className="stroke-ink" strokeWidth="1" />
                    <circle r="3" className="fill-surface stroke-ink" strokeWidth="1.5" />
                  </svg>
                  <div
                    className="absolute whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[13px] leading-4 text-on-ink"
                    style={{ left: l.dx, top: l.dy, transform: `translate(${l.dx < 0 ? '-100%' : '0'}, -50%)` }}
                  >
                    {l.title}
                  </div>
                </div>
              ))}
            </div>
          )}

          {scene !== 'ready' && (
            <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-ink-2">
              {scene === 'loading' ? 'Loading the 3D model' : 'This browser cannot show the 3D model. The controls and readings still work.'}
            </div>
          )}

          <div className="absolute left-3 top-3 flex max-w-[calc(100%-24px)] gap-1 overflow-x-auto rounded-lg bg-surface/90 p-1" role="group" aria-label="Camera">
            {VIEW_NAMES.map(([id, name]) => (
              <button
                key={id}
                aria-pressed={view === id}
                onClick={() => {
                  setView(id);
                  sceneRef.current?.look(id);
                }}
                className={`h-8 cursor-pointer whitespace-nowrap rounded-md px-2.5 text-[13px] ${view === id ? 'bg-ink text-on-ink' : 'text-ink-2 hover:text-ink'}`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
          {following ? (
            <p className="text-sm text-ink-2">{onUsb ? 'Wet your sensor and watch the model follow' : 'Following a real board. Pick the simulated leak to run one yourself.'}</p>
          ) : (
            <>
              {snap.leaking ? (
                <button className="btn-primary" onClick={act(() => sim.closeValve())}>Close the valve</button>
              ) : (
                <button className="btn-primary" onClick={act(() => sim.start())}>Start the leak</button>
              )}
              <button className="btn-quiet" disabled={snap.volume === 0} onClick={act(() => sim.wipe())}>Dry the tray</button>
              <div className="segmented" role="group" aria-label="Leak size">
                {SIZES.map(([id, name]) => (
                  <button key={id} aria-pressed={snap.size === id} onClick={act(() => (sim.size = id))}>{name}</button>
                ))}
              </div>
            </>
          )}
          <label className="flex h-9 cursor-pointer items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-water"
              checked={xray}
              disabled={scene !== 'ready'}
              onChange={(e) => {
                setXray(e.target.checked);
                if (sceneRef.current) sceneRef.current.xray = e.target.checked;
              }}
            />
            See inside the pipe
          </label>
          <button className="btn-quiet sm:ml-auto" onClick={() => setConnecting(true)}>{onUsb ? 'Your ESP32' : 'Connect your ESP32'}</button>
        </div>
        </div>

        <div className="flex flex-col border-t border-line lg:border-l lg:border-t-0">
          <ol className="px-5 pt-5">
            {steps.map((s, i) => (
              <li key={s.title} className="relative flex gap-3 pb-4 last:pb-5">
                {i < steps.length - 1 && <span className={`absolute left-[7px] top-5 h-[calc(100%-16px)] w-0.5 ${steps[i + 1].done ? 'bg-water' : 'bg-line'}`} aria-hidden="true" />}
                <span
                  className={`relative mt-0.5 h-4 w-4 flex-shrink-0 rounded-full border-2 ${
                    s.done ? (i === 3 ? 'border-wet bg-wet' : 'border-water bg-water') : i === current ? 'border-water bg-surface' : 'border-line bg-surface'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className={`text-sm leading-5 ${s.done || i === current ? 'font-medium text-ink' : 'text-ink-2'}`}>{s.title}</p>
                  <p className="text-[13px] leading-5 text-ink-3 tabular-nums">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="flex flex-1 flex-col border-t border-line px-5 py-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">Water level</span>
              <span className="tabular-nums">
                {Math.round(snap.level)}%<span className={`ml-2 ${snap.wet ? 'text-wet' : 'text-ink-3'}`}>{snap.wet ? 'wet' : 'dry'}</span>
              </span>
            </div>
            <Trace snap={snap} />
          </div>

          {following && (
            <p className="border-t border-line px-5 py-4 text-[13px] leading-5 text-ink-2">Following {liveName}. The water in the model matches its latest reading.</p>
          )}
        </div>
      </div>

      {connecting && <ConnectPanel onClose={() => setConnecting(false)} />}
      <p className="sr-only" role="status">{snap.dashboardWet ? 'Dashboard: water detected' : 'Dashboard: dry'}</p>
    </div>
  );
};

/** Level over the last 40 seconds, with the line where the sensor trips. */
const Trace: React.FC<{ snap: PreviewSnapshot }> = ({ snap }) => {
  const W = 300;
  const H = 72;
  const d = useMemo(() => {
    const start = snap.t - TRACE_SECONDS;
    return snap.trace.map(([t, v], i) => `${i ? 'L' : 'M'}${(((t - start) / TRACE_SECONDS) * W).toFixed(1)} ${(H - 2 - (v / 100) * (H - 4)).toFixed(1)}`).join('');
  }, [snap]);
  const wetY = H - 2 - (PREVIEW_WET_AT / 100) * (H - 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-3 h-[72px] w-full lg:h-auto lg:min-h-[72px] lg:max-h-60 lg:flex-1 lg:basis-0" role="img" aria-label="Water level over the last 40 seconds">
      <line x1="0" x2={W} y1={H - 1} y2={H - 1} className="stroke-line" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2={W} y1={wetY} y2={wetY} className="stroke-ink-3" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" className={snap.wet ? 'stroke-wet' : 'stroke-water'} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};
