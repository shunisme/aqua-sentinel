import React, { useEffect, useState } from 'react';
import { Usb } from 'lucide-react';
import { duration } from '../../lib/dates';
import { useUsbBoard } from '../../services/usbBoard';
import { rawFromLevelPct } from '../../services/sensorFeed';
import { Facts } from '../common/DetailPanel';
import { Status } from '../common/Status';
import { ConnectPanel } from './ConnectPanel';
import { LeakSimulation, LiveReading } from './leakSimulation';
import { PreviewModel, WaterLevel } from './PreviewModel';

/** One real board, whichever way it is connected. */
export interface LiveBoard {
  id: string;
  name: string;
  by: 'USB' | 'Wi-Fi';
  building?: string;
  offline?: boolean;
  /** Null until the board has sent something. */
  reading: (LiveReading & { raw?: number | null }) | null;
  heardAt: number | null;
}

/** A board on the cable talks twice a second, so this much silence means something is wrong. */
const USB_QUIET_MS = 5000;

const NO_BOARDS: LiveBoard[] = [];

/** The 3D model driven by a real ESP32, with what the board says beside it. */
export const LivePreview: React.FC<{ boards?: LiveBoard[] }> = ({ boards = NO_BOARDS }) => {
  const usb = useUsbBoard();
  const [sim] = useState(() => new LeakSimulation('live'));
  const [picked, setPicked] = useState('');
  const [connecting, setConnecting] = useState(false);

  // A board on the cable is what the person is holding, so it comes first.
  const all: LiveBoard[] = usb.status === 'on' ? [{ id: 'usb', name: 'Your ESP32', by: 'USB', reading: usb.reading, heardAt: usb.heardAt }, ...boards] : boards;
  const board = all.find((b) => b.id === picked) ?? all.find((b) => !b.offline) ?? all[0];
  const live = board && !board.offline ? board.reading : null;

  useEffect(() => {
    sim.place = board?.name ?? 'Connect your ESP32';
    sim.idleTitle = !board ? 'No board yet' : board.offline ? 'Offline' : 'Waiting';
    sim.follow(live && { wet: live.wet, level: live.level });
  }, [sim, board?.id, board?.name, board?.offline, live?.wet, live?.level]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PreviewModel
        sim={sim}
        notes={live ? { sensor: `${live.wet ? 'Wet' : 'Dry'}, ${Math.round(live.level)}%`, board: `Live by ${board.by}` } : undefined}
        controls={() => (
          <button className={board ? 'btn-quiet' : 'btn-primary'} onClick={() => setConnecting(true)}>
            {usb.status === 'on' ? 'Board settings' : 'Connect your ESP32'}
          </button>
        )}
        side={(snap) => {
          if (!board) return <NoBoard error={usb.error} />;
          const silence = board.heardAt === null ? null : Date.now() - board.heardAt;
          const quiet = board.by === 'USB' && silence !== null && silence > USB_QUIET_MS;
          const { reading } = board;
          return (
            <>
              <div className="px-5 py-5">
                {all.length > 1 ? (
                  <select aria-label="Board" className="field" value={board.id} onChange={(e) => setPicked(e.target.value)}>
                    {all.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                ) : (
                  <h2 className="text-base">{board.name}</h2>
                )}
                {reading ? (
                  <div className="mt-4 text-sm">
                    <Facts
                      rows={[
                        ['Sensor', board.offline ? <Status tone="none">Offline</Status> : <Status tone={reading.wet ? 'wet' : 'ok'}>{reading.wet ? 'Wet' : 'Dry'}</Status>],
                        board.offline ? ['Last reading', `${reading.wet ? 'Wet' : 'Dry'}, ${Math.round(reading.level)}%`] : null,
                        reading.raw === null ? null : ['Raw reading', reading.raw ?? rawFromLevelPct(reading.level)],
                        ['Last message', silence === null ? 'None' : silence < 2000 ? 'Just now' : `${duration(silence)} ago`],
                        ['Connected by', board.by],
                        board.building ? ['Building', board.building] : null,
                      ]}
                    />
                    {quiet && <p role="alert" className="mt-4 leading-6 text-wet">The board has gone quiet. Press its EN button, or unplug it and connect again.</p>}
                  </div>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-ink-2">Waiting for the first reading. If nothing shows up in a few seconds, press the EN button on the board, or check that the sketch is uploaded.</p>
                )}
              </div>
              {live && <WaterLevel snap={snap} />}
              <p className="sr-only" role="status">{live ? (live.wet ? 'Water detected' : 'Dry') : 'No reading'}</p>
            </>
          );
        }}
      />
      {connecting && <ConnectPanel onClose={() => setConnecting(false)} />}
    </>
  );
};

const NoBoard: React.FC<{ error: string | null }> = ({ error }) => (
  <div className="flex flex-1 flex-col justify-center px-5 py-8 text-sm lg:py-5">
    <Usb className="h-6 w-6 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
    <h2 className="mt-3 text-base">No board connected</h2>
    {error && <p role="alert" className="mt-2 leading-6 text-wet">{error}</p>}
    <p className="mt-2 leading-6 text-ink-2">Connect your ESP32 and this model shows what its sensor reads, as it happens. To see a leak without a board, open the Leak demo.</p>
  </div>
);
