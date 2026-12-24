import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useLeaks } from '../../hooks/useLeaks';
import { dayMonth } from '../../lib/dates';
import { URGENCY_TONE } from '../../lib/labels';
import { closedAt, STAGE, type Leak, type LeakStage } from '../../lib/leaks';
import { Status } from '../common/Status';
import { LeakPanel } from './LeakPanel';

type Show = 'mine' | 'open' | 'done';

const STAGES: LeakStage[] = ['new', 'sent', 'repair'];

/** Every leak from alert to repair, in the order the work happens. */
export const LeaksPage: React.FC = () => {
  const { currentUser, selectedAlertId, setSelectedAlertId } = useApp();
  const leaks = useLeaks();
  const isTechnician = currentUser.role === 'technician';
  const [show, setShow] = useState<Show>(isTechnician ? 'mine' : 'open');

  const firstName = currentUser.name.toLowerCase().split(' ')[0];
  const open = leaks.filter((l) => l.stage !== 'done');
  const lists: Record<Show, Leak[]> = {
    open,
    // The demo's jobs belong to Ahmad, whoever is signed in.
    mine: open.filter((l) => l.job && (l.job.assignedInspector.toLowerCase().includes(firstName) || l.job.assignedInspector.includes('Ahmad'))),
    done: leaks.filter((l) => l.stage === 'done').sort((a, b) => Date.parse(closedAt(b)) - Date.parse(closedAt(a))),
  };
  const tabs: Array<[Show, string]> = [...(isTechnician ? [['mine', 'My jobs'] as [Show, string]] : []), ['open', isTechnician ? 'All leaks' : 'Open'], ['done', 'Closed']];
  const rows = lists[show];
  // Search and other pages open a leak by setting the id of one of its alerts.
  const selected = leaks.find((l) => l.id === selectedAlertId || l.alerts.some((a) => a.id === selectedAlertId));

  return (
    <div className="space-y-6">
      <div className="segmented">
        {tabs.map(([id, name]) => (
          <button key={id} data-guide={id === 'open' && show !== 'open' ? 'tab-open' : undefined} aria-pressed={show === id} onClick={() => setShow(id)}>
            {name} ({lists[id].length})
          </button>
        ))}
      </div>

      {show === 'done' ? (
        rows.length > 0 && <LeakTable rows={rows} done onOpen={setSelectedAlertId} />
      ) : (
        STAGES.map((stage) => {
          const title = STAGE[stage].label;
          const list = rows.filter((l) => l.stage === stage);
          return (
            list.length > 0 && (
              <section key={stage} aria-label={title}>
                <h2 className="mb-3 flex items-baseline gap-2 text-base">
                  {title}
                  <span className="text-sm font-normal tabular-nums text-ink-3">{list.length}</span>
                </h2>
                <LeakTable rows={list} onOpen={setSelectedAlertId} />
              </section>
            )
          );
        })
      )}
      {rows.length === 0 && (
        <p className="enterprise-card py-10 text-center text-sm text-ink-3">{show === 'done' ? 'Nothing closed yet' : show === 'mine' ? 'No open jobs for you' : 'No open leaks'}</p>
      )}

      {selected && <LeakPanel key={selected.id} leak={selected} onClose={() => setSelectedAlertId(null)} />}
    </div>
  );
};

const LeakTable: React.FC<{ rows: Leak[]; done?: boolean; onOpen: (id: string) => void }> = ({ rows, done, onOpen }) => (
  <div className="enterprise-card overflow-hidden">
    <table className="enterprise-table simple-table md:table-fixed">
      <thead>
        <tr>
          <th>Leak</th>
          <th className="hidden md:table-cell md:w-[34%]">Plumber</th>
          <th className="w-32">{done ? 'Closed' : 'Urgency'}</th>
          <th className="w-12"><span className="sr-only">Details</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id} data-guide={`leak-${l.id}`} className="cursor-pointer" onClick={() => onOpen(l.id)}>
            <td>
              <button className="cursor-pointer text-left font-medium">{l.buildingName}</button>
              <p className="mt-0.5 text-[13px] text-ink-3">{l.problem}</p>
            </td>
            <td className="hidden md:table-cell">{l.job?.assignedInspector ?? <span className="text-ink-3">Nobody yet</span>}</td>
            <td className="whitespace-nowrap tabular-nums">{done ? dayMonth(closedAt(l)) : <Status tone={URGENCY_TONE[l.urgency]}>{l.urgency}</Status>}</td>
            <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
