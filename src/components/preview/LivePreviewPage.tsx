import React from 'react';
import { useApp } from '../../context/AppContext';
import { useSensorFeed } from '../../hooks/useSensorFeed';
import { USB_DEVICE_ID } from '../../hooks/useUsbReadings';
import { LivePreview } from './LivePreview';

/** The live preview inside the app, where it also knows the boards on Wi-Fi. */
export const LivePreviewPage: React.FC = () => {
  const { buildings } = useApp();
  const feed = useSensorFeed();
  const boards = feed.source === 'live' ? feed.devices.filter((d) => d.id !== USB_DEVICE_ID) : [];

  return (
    <LivePreview
      boards={boards.map((d) => ({
        id: d.id,
        name: d.label,
        by: 'Wi-Fi',
        building: buildings.find((b) => b.id === d.buildingId)?.name,
        offline: d.status === 'offline',
        reading: { wet: d.wet, level: d.level },
        heardAt: d.lastSeen,
      }))}
    />
  );
};
