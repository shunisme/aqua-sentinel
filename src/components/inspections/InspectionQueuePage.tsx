import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { byUrgency, extraPerDay, isJobClosed, JOB_STATUS, litres, mainAlert, RULE_LABEL, URGENCY_TONE } from '../../lib/labels';
import { calculateBuildingPriorityScore } from '../../services/priorityScorer';
import { DetailPanel, Facts, Note } from '../common/DetailPanel';
import { Status } from '../common/Status';

interface InspectionQueuePageProps {
  onOpenCreateInspection: (buildingId: string) => void;
}

export const InspectionQueuePage: React.FC<InspectionQueuePageProps> = ({ onOpenCreateInspection }) => {
  const { buildings, alerts, inspections, settings, setSelectedBuildingId, setCurrentPage } = useApp();
  const [show, setShow] = useState<'flagged' | 'all'>('flagged');
  const [openId, setOpenId] = useState<string | null>(null);

  const items = useMemo(
    () =>
      buildings
        .map((building) => {
          const alert = mainAlert(alerts, building.id);
          return {
            building,
            alert,
            job: inspections.find((i) => i.buildingId === building.id && !isJobClosed(i)),
            extra: extraPerDay(building, alerts),
            ...calculateBuildingPriorityScore(building, alerts, settings),
          };
        })
        .sort((a, b) => byUrgency(a.tier, b.tier) || b.score - a.score),
    [buildings, alerts, inspections, settings],
  );

  const flagged = items.filter((i) => i.alert || i.job);
  const rows = show === 'flagged' ? flagged : items;
  const open = items.find((i) => i.building.id === openId);

  return (
    <div className="space-y-4">
      <div className="segmented">
        <button aria-pressed={show === 'flagged'} onClick={() => setShow('flagged')}>Needs a look ({flagged.length})</button>
        <button aria-pressed={show === 'all'} onClick={() => setShow('all')}>All buildings ({items.length})</button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Building</th>
              <th>Urgency</th>
              <th className="hidden sm:table-cell">Assigned to</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.building.id} className="cursor-pointer" onClick={() => setOpenId(i.building.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{i.building.name}</button>
                  <p className="mt-0.5 text-[13px] text-ink-3">{i.alert ? RULE_LABEL[i.alert.rule] : 'No open alerts'}</p>
                </td>
                <td><Status tone={URGENCY_TONE[i.tier]}>{i.tier}</Status></td>
                <td className="hidden sm:table-cell">{i.job ? i.job.assignedInspector : <span className="text-ink-3">Nobody yet</span>}</td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-10 text-center text-ink-3">No building needs an inspection</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <DetailPanel
          title={open.building.name}
          note={`${open.building.id}, ${open.building.zone}`}
          onClose={() => setOpenId(null)}
          actions={
            <>
              {!open.job && (
                <button
                  className="btn-primary"
                  onClick={() => {
                    setOpenId(null);
                    onOpenCreateInspection(open.building.id);
                  }}
                >
                  Dispatch inspection
                </button>
              )}
              <button
                className="btn-quiet"
                onClick={() => {
                  setSelectedBuildingId(open.building.id);
                  setCurrentPage('buildings');
                }}
              >
                Open building
              </button>
            </>
          }
        >
          <Facts
            rows={[
              ['Urgency', <Status tone={URGENCY_TONE[open.tier]}>{open.tier}</Status>],
              ['Extra water', open.extra > 0 ? `${litres(open.extra)}/day, about RM ${((open.extra / 1000) * settings.waterTariffRMPerM3).toFixed(2)}` : 'None'],
              ['Assigned to', open.job?.assignedInspector ?? 'Nobody yet'],
              open.job ? ['Status', JOB_STATUS[open.job.status].label] : null,
            ]}
          />
          <Note title="Why it is here">{open.alert?.explanation ?? open.urgencyReason}</Note>
          <Note title="What to do">{open.recommendedAction}</Note>
          {open.alert && (
            <details>
              <summary className="cursor-pointer text-ink-2 hover:text-ink">How the score was made</summary>
              <div className="mt-3">
                <Facts
                  rows={[
                    ['Extra water', points(open.breakdown.excessScore, open.breakdown.excessWeight)],
                    ['How long it has run', points(open.breakdown.persistenceScore, open.breakdown.persistenceWeight)],
                    ['Alert level', points(open.breakdown.severityScore, open.breakdown.severityWeight)],
                    ['Strength of evidence', points(open.breakdown.evidenceScore, open.breakdown.evidenceWeight)],
                  ]}
                />
                {open.alert.rule === 'SENSOR_WET' && (
                  <p className="mt-3 text-[13px] leading-5 text-ink-3">A wet sensor always counts as critical, whatever the points add up to.</p>
                )}
              </div>
            </details>
          )}
        </DetailPanel>
      )}
    </div>
  );
};

const points = (score: number, weight: number) => `${Math.round(score * weight)} of ${Math.round(weight * 100)}`;
