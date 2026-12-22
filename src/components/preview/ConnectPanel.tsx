import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { loadUsbBuilding, saveUsbBuilding } from '../../hooks/useUsbReadings';
import { calibrateUsb, connectUsb, disconnectUsb, usbSupported, useUsbBoard } from '../../services/usbBoard';
import sketch from '../../../firmware/usb_test/usb_test.ino?raw';
import { DetailPanel, Facts } from '../common/DetailPanel';
import { Choice, Field } from '../common/FormPanel';
import { Status } from '../common/Status';

const WIFI_GUIDE = 'https://github.com/shunisme/aqua-sentinel/blob/main/firmware/README.md';

/** How to get a real board into the live preview, by cable or by Wi-Fi. */
export const ConnectPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { buildings, supabaseConfigured } = useApp();
  const board = useUsbBoard();
  const [by, setBy] = useState<'usb' | 'wifi'>('usb');
  const [building, setBuilding] = useState(() => loadUsbBuilding() ?? buildings[0]?.id ?? '');
  const [copied, setCopied] = useState(false);
  const { reading } = board;

  if (board.status === 'on') {
    return (
      <DetailPanel
        title="Your ESP32"
        note="Connected by USB"
        onClose={onClose}
        actions={
          <>
            <button className="btn-primary" onClick={onClose}>Watch the preview</button>
            <button className="btn-quiet" onClick={disconnectUsb}>Disconnect</button>
          </>
        }
      >
        {reading ? (
          <Facts
            rows={[
              ['Sensor', <Status tone={reading.wet ? 'wet' : 'ok'}>{reading.wet ? 'Wet' : 'Dry'}</Status>],
              ['Water level', `${Math.round(reading.level)}%`],
              reading.raw === null ? null : ['Raw reading', reading.raw],
            ]}
          />
        ) : (
          <p className="leading-6 text-ink-2">Waiting for the first reading. If nothing shows up in a few seconds, press the EN button on the board, or check that the sketch is uploaded.</p>
        )}
        {reading && !board.decides && (
          <section>
            <h3 className="text-sm">Is the level wrong?</h3>
            <p className="mt-1 leading-6 text-ink-2">Sensors differ. Leave yours dry and press the first button, then put it in water and press the second.</p>
            <div className="mt-3 flex gap-2">
              <button className="btn-quiet" onClick={() => calibrateUsb('dry')}>It is dry now</button>
              <button className="btn-quiet" onClick={() => calibrateUsb('wet')}>It is wet now</button>
            </div>
          </section>
        )}
      </DetailPanel>
    );
  }

  return (
    <DetailPanel
      title="Connect your ESP32"
      onClose={onClose}
      actions={
        by === 'usb' ? (
          <button className="btn-primary" disabled={!usbSupported() || board.status === 'connecting'} onClick={connectUsb}>
            {board.status === 'connecting' ? 'Pick the port' : 'Connect by USB'}
          </button>
        ) : (
          <a className="btn-primary" href={WIFI_GUIDE} target="_blank" rel="noreferrer">Open the setup guide</a>
        )
      }
    >
      <Choice label="How?" columns="grid-cols-2" value={by} onChange={setBy} options={[['usb', 'USB cable'], ['wifi', 'Wi-Fi']]} />

      {by === 'usb' ? (
        <>
          {!usbSupported() && <p role="alert" className="rounded-lg bg-wet-tint px-3 py-2.5 leading-5 text-wet">This browser cannot read USB boards. Open this page in Chrome or Edge on a computer.</p>}
          {board.error && <p role="alert" className="rounded-lg bg-wet-tint px-3 py-2.5 leading-5 text-wet">{board.error}</p>}
          <Steps>
            <li>Wire the sensor: VCC to 3V3, GND to GND, and AO or S to GPIO 34.</li>
            <li>
              Upload this sketch with Arduino IDE. Skip this if the board already runs the Aqua Sentinel firmware.
              <div className="relative mt-3">
                <pre tabIndex={0} className="max-h-44 overflow-auto rounded-lg bg-raised p-3 pr-20 font-mono text-[12px] leading-5">{sketch}</pre>
                <button
                  type="button"
                  className="btn-quiet absolute right-2 top-2 h-8 px-2.5 text-[13px]"
                  onClick={() => navigator.clipboard.writeText(sketch).then(() => setCopied(true), () => {})}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </li>
            <li>Close the Serial Monitor, press the button below and pick the board's port.</li>
          </Steps>
          <Field label="Which building is it in?" hint="A wet sensor raises an alert there">
            <select
              className="field"
              value={building}
              onChange={(e) => {
                setBuilding(e.target.value);
                saveUsbBuilding(e.target.value);
              }}
            >
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        </>
      ) : (
        <>
          <p className="leading-6 text-ink-2">Over Wi-Fi the board needs no computer, and everyone who signs in sees it. It takes a free Supabase project to hold the readings.</p>
          <Steps>
            <li>{supabaseConfigured ? 'Supabase is connected. Run the database file from the setup guide if you have not yet.' : 'Create a Supabase project, run the database file from the setup guide, and connect the project in Settings.'}</li>
            <li>Add your board to the devices table, with its building and a secret key.</li>
            <li>Put the Wi-Fi, project and key in config.h, then upload the firmware.</li>
            <li>Sign in with your account and pick the board above the live preview.</li>
          </Steps>
        </>
      )}
    </DetailPanel>
  );
};

const Steps: React.FC<{ children: React.ReactNode }> = ({ children }) => <ol className="list-decimal space-y-4 pl-5 leading-6 marker:text-ink-3">{children}</ol>;
