import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { ALERT_STATUS, BUILDING_STATUS, byUrgency, isAlertOpen, isJobClosed, JOB_STATUS, jobProblem, litres, RULE_LABEL } from '../../lib/labels';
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
  const { readings, alerts, inspections, currentUser, setSelectedAlertId, setCurrentPage } = useApp();
  const week = useMemo(() => groupUsage(lastDays(readings.filter((r) => r.buildingId === building.id), 7), 'hour'), [readings, building.id]);
  const openAlerts = alerts.filter((a) => a.buildingId === building.id && isAlertOpen(a)).sort((a, b) => byUrgency(a.severity, b.severity));
  const jobs = inspections.filter((j) => j.buildingId === building.id).sort((a, b) => Number(isJobClosed(a)) - Number(isJobClosed(b)));
  const status = BUILDING_STATUS[building.anomalyStatus];

  return (
    <DetailPanel
      title={building.name}
      note={`${building.zone}, ${building.floors} floors`}
      onClose={onClose}
      actions={
        <>
          <button className="btn-primary" onClick={onDispatch}>Dispatch inspection</button>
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
      {openAlerts.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm">Open alerts</h3>
          <ul className="border-t border-line">
            {openAlerts.map((a) => {
              const row = (
                <>
                  <span className="flex-1">{RULE_LABEL[a.rule]}</span>
                  <Status tone={ALERT_STATUS[a.status].tone}>{ALERT_STATUS[a.status].label}</Status>
                </>
              );
              return (
                <li key={a.id} className="border-b border-line">
                  {currentUser.role === 'admin' ? (
                    <button
                      className="flex w-full cursor-pointer items-center gap-3 py-3 text-left hover:text-water"
                      onClick={() => {
                        onClose();
                        setSelectedAlertId(a.id);
                        setCurrentPage('alerts');
                      }}
                    >
                      {row}
                      <ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="flex items-center gap-3 py-3">{row}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {jobs.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm">Repairs</h3>
          <ul className="border-t border-line">
            {jobs.map((j) => (
              <li key={j.id} className="flex items-start justify-between gap-4 border-b border-line py-3">
                <span>
                  {jobProblem(j, alerts)}
                  <span className="mt-0.5 block text-[13px] text-ink-3">{j.repair ? `Repaired ${dayMonth(j.repair.completedAt)}` : `Due ${dayMonth(j.dueDate)}`}</span>
                </span>
                <Status tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</Status>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DetailPanel>
  );
};
