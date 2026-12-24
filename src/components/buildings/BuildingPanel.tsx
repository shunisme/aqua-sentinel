import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { useLeaks } from '../../hooks/useLeaks';
import { BUILDING_STATUS, litres } from '../../lib/labels';
import { closedAt, STAGE } from '../../lib/leaks';
import { groupUsage, lastDays } from '../../lib/usage';
import type { Building } from '../../types';
import { DetailPanel, Facts } from '../common/DetailPanel';
import { Status } from '../common/Status';
import { UsageChart } from '../common/UsageChart';

interface BuildingPanelProps {
  building: Building;
  onClose: () => void;
  onDispatch: () => void;
  onEdit: () => void;
}

export const BuildingPanel: React.FC<BuildingPanelProps> = ({ building, onClose, onDispatch, onEdit }) => {
  const { readings, setSelectedAlertId, setCurrentPage } = useApp();
  const week = useMemo(() => groupUsage(lastDays(readings.filter((r) => r.buildingId === building.id), 7), 'hour'), [readings, building.id]);
  const inOrder = useLeaks().filter((l) => l.buildingId === building.id);
  const leaks = [...inOrder.filter((l) => l.stage !== 'done'), ...inOrder.filter((l) => l.stage === 'done')];
  const status = BUILDING_STATUS[building.anomalyStatus];

  return (
    <DetailPanel
      title={building.name}
      note={`${building.zone}, ${building.floors} floors`}
      onClose={onClose}
      actions={
        <>
          <button className="btn-primary" onClick={onDispatch}>Send a plumber</button>
          <button className="btn-quiet" onClick={onEdit}>Edit building</button>
        </>
      }
    >
      <Facts
        rows={[
          ['Status', <Status tone={status.tone}>{status.label}</Status>],
          ['Used a day', litres(building.currentDailyLitres)],
          ['Normal', litres(building.expectedDailyLitres)],
          ['Water meter', building.meterId],
        ]}
      />
      {week.length > 1 && (
        <section>
          <h3 className="mb-3 text-sm">Last 7 days</h3>
          <UsageChart points={week} className="h-44" />
        </section>
      )}
      {leaks.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm">Leaks and repairs</h3>
          <ul className="border-t border-line">
            {leaks.map((l) => (
              <li key={l.id} className="border-b border-line">
                <button
                  className="flex w-full cursor-pointer items-center gap-3 py-3 text-left hover:text-water"
                  onClick={() => {
                    onClose();
                    setSelectedAlertId(l.id);
                    setCurrentPage('alerts');
                  }}
                >
                  <span className="flex-1">{l.problem}</span>
                  <Status tone={STAGE[l.stage].tone}>{l.stage === 'done' ? `Closed ${dayMonth(closedAt(l))}` : STAGE[l.stage].label}</Status>
                  <ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DetailPanel>
  );
};
