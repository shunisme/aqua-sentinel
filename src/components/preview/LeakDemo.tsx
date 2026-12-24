import React, { useState } from 'react';
import { LeakSimulation, LeakSize, PreviewSnapshot } from './leakSimulation';
import { PreviewModel, WaterLevel } from './PreviewModel';

const SIZES: Array<[LeakSize, string]> = [
  ['drip', 'Drip'],
  ['steady', 'Steady'],
  ['burst', 'Burst'],
];

/** A made-up leak to play with. It never shows a real board, that is what the live preview is for. */
export const LeakDemo: React.FC = () => {
  const [sim] = useState(() => new LeakSimulation());
  return (
    <PreviewModel
      sim={sim}
      controls={(snap, act) => (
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
      side={(snap) => (
        <>
          <Story snap={snap} />
          <WaterLevel snap={snap} />
        </>
      )}
    />
  );
};

/** The four things that happen between the drip and the alert. */
const Story: React.FC<{ snap: PreviewSnapshot }> = ({ snap }) => {
  const steps = [
    {
      done: snap.leaking || snap.volume > 0,
      title: 'The joint leaks',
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
    <>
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
      <p className="sr-only" role="status">{snap.dashboardWet ? 'Dashboard: water detected' : 'Dashboard: dry'}</p>
    </>
  );
};
