import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ALERT_STATUS, byUrgency, isAlertOpen, litres, RULE_LABEL, URGENCY_TONE } from '../../lib/labels';
import { Status } from '../common/Status';
import { AlertPanel } from './AlertPanel';

interface LeakAlertsPageProps {
  onOpenCreateInspection: (buildingId: string, alertId?: string) => void;
}

export const LeakAlertsPage: React.FC<LeakAlertsPageProps> = ({ onOpenCreateInspection }) => {
  const { alerts, selectedAlertId, setSelectedAlertId } = useApp();
  const [show, setShow] = useState<'open' | 'closed'>('open');

  const sorted = [...alerts].sort((a, b) => byUrgency(a.severity, b.severity) || Number(b.rule === 'SENSOR_WET') - Number(a.rule === 'SENSOR_WET') || b.estimatedExcessLitres - a.estimatedExcessLitres);
  const lists = { open: sorted.filter(isAlertOpen), closed: sorted.filter((a) => !isAlertOpen(a)) };
  const rows = lists[show];
  // Search and other pages open an alert by setting the same id.
  const selected = alerts.find((a) => a.id === selectedAlertId);

  return (
    <div className="space-y-4">
      <div className="segmented">
        <button data-guide={show === 'open' ? undefined : 'tab-open'} aria-pressed={show === 'open'} onClick={() => setShow('open')}>Open ({lists.open.length})</button>
        <button aria-pressed={show === 'closed'} onClick={() => setShow('closed')}>Closed ({lists.closed.length})</button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Alert</th>
              <th className="hidden text-right md:table-cell">Extra water</th>
              <th className="hidden sm:table-cell">Status</th>
              <th>Urgency</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} data-guide={`alert-${a.id}`} className="cursor-pointer" onClick={() => setSelectedAlertId(a.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{a.buildingName}</button>
                  <p className="mt-0.5 text-[13px] text-ink-3">{RULE_LABEL[a.rule]}</p>
                </td>
                <td className="hidden whitespace-nowrap text-right tabular-nums md:table-cell">{a.estimatedExcessLitres > 0 ? litres(a.estimatedExcessLitres) : ''}</td>
                <td className="hidden sm:table-cell">{ALERT_STATUS[a.status].label}</td>
                <td><Status tone={URGENCY_TONE[a.severity]}>{a.severity}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="py-10 text-center text-ink-3">{show === 'open' ? 'No open alerts' : 'No closed alerts yet'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <AlertPanel
          key={selected.id}
          alert={selected}
          onClose={() => setSelectedAlertId(null)}
          onDispatch={() => {
            setSelectedAlertId(null);
            onOpenCreateInspection(selected.buildingId, selected.id);
          }}
        />
      )}
    </div>
  );
};
