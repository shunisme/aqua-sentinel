import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { byUrgency, isJobClosed, JOB_STATUS, jobProblem } from '../../lib/labels';
import { Status } from '../common/Status';
import { JobPanel } from './JobPanel';

/** Repairs in a resident's own building. They follow along, and staff work from the Leaks page. */
export const ResidentRepairsPage: React.FC = () => {
  const { inspections, alerts, currentUser } = useApp();
  const [show, setShow] = useState<'open' | 'done'>('open');
  const [openId, setOpenId] = useState<string | null>(null);

  const jobs = inspections
    .filter((j) => j.buildingId === (currentUser.assignedBuildingId || 'BLD-102'))
    .sort((a, b) => byUrgency(a.priorityTier, b.priorityTier) || b.priorityScore - a.priorityScore);
  const lists = { open: jobs.filter((j) => !isJobClosed(j)), done: jobs.filter(isJobClosed) };
  const rows = lists[show];
  const open = jobs.find((j) => j.id === openId);

  return (
    <div className="space-y-4">
      <div className="segmented">
        <button aria-pressed={show === 'open'} onClick={() => setShow('open')}>Open ({lists.open.length})</button>
        <button aria-pressed={show === 'done'} onClick={() => setShow('done')}>Done ({lists.done.length})</button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Repair</th>
              <th className="hidden md:table-cell">Plumber</th>
              {show === 'open' && <th className="hidden sm:table-cell">Due</th>}
              <th>Status</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr key={job.id} className="cursor-pointer" onClick={() => setOpenId(job.id)}>
                <td><button className="cursor-pointer text-left font-medium">{jobProblem(job, alerts)}</button></td>
                <td className="hidden md:table-cell">{job.assignedInspector}</td>
                {show === 'open' && <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{dayMonth(job.dueDate)}</td>}
                <td><Status tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="py-10 text-center text-ink-3">{show === 'open' ? 'No open repairs in your building' : 'Nothing finished yet'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && <JobPanel job={open} onClose={() => setOpenId(null)} />}
    </div>
  );
};
