import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useSensorFeed } from '../../hooks/useSensorFeed';
import { LivePreview } from './LivePreview';

/** The 3D prototype inside the app, where it can also follow a real board. */
export const LivePreviewPage: React.FC = () => {
  const { buildings } = useApp();
  const feed = useSensorFeed();
  const [deviceId, setDeviceId] = useState('');

  const boards = feed.source === 'live' ? feed.devices.filter((d) => d.status !== 'offline') : [];
  const device = boards.find((d) => d.id === deviceId);
  const building = device && buildings.find((b) => b.id === device.buildingId)?.name;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm text-ink-2">
          Source
          <select className="field w-auto min-w-[200px] cursor-pointer" value={device ? deviceId : ''} onChange={(e) => setDeviceId(e.target.value)}>
            <option value="">Simulated leak</option>
            {boards.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>
        {boards.length === 0 && (
          <p className="text-sm text-ink-3">
            {feed.source === 'live' ? 'None of your boards is online. An online board can be followed here.' : 'Sign in with Supabase to follow one of your real boards here.'}
          </p>
        )}
      </div>
      <LivePreview
        live={device ? { wet: device.wet, level: device.level } : null}
        liveName={device ? `${device.label}${building ? `, ${building}` : ''}` : undefined}
      />
    </div>
  );
};
