import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { byUrgency, isJobClosed, JOB_STATUS, jobProblem } from '../../lib/labels';
import type { Inspection } from '../../types';
import { Status } from '../common/Status';
import { FindingsForm } from '../maintenance/FindingsForm';
import { JobPanel } from '../maintenance/JobPanel';
import { RepairForm } from '../maintenance/RepairForm';

/** A repair worker's open jobs. Finished ones are on the History page. */
export const TechnicianDashboardPage: React.FC = () => {
  const { inspections, alerts, updateInspectionStatus, currentUser } = useApp();
  const [show, setShow] = useState<'mine' | 'all'>('mine');
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ kind: 'findings' | 'repair'; job: Inspection } | null>(null);

  const firstName = currentUser.name.toLowerCase().split(' ')[0];
  const all = inspections.filter((j) => !isJobClosed(j)).sort((a, b) => byUrgency(a.priorityTier, b.priorityTier) || b.priorityScore - a.priorityScore);
  // The demo's jobs belong to Ahmad, whoever is signed in.
  const mine = all.filter((j) => j.assignedInspector.toLowerCase().includes(firstName) || j.assignedInspector.includes('Ahmad'));
  const rows = show === 'mine' ? mine : all;
  const open = inspections.find((j) => j.id === openId);

  const openForm = (kind: 'findings' | 'repair', job: Inspection) => {
    setOpenId(null);
    setForm({ kind, job });
  };

  return (
    <div className="space-y-4">
      <div className="segmented">
        <button aria-pressed={show === 'mine'} onClick={() => setShow('mine')}>My jobs ({mine.length})</button>
        <button aria-pressed={show === 'all'} onClick={() => setShow('all')}>All jobs ({all.length})</button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Job</th>
              <th className="hidden sm:table-cell">Due</th>
              <th>Status</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr key={job.id} className="cursor-pointer" onClick={() => setOpenId(job.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{job.buildingName}</button>
                  <p className="mt-0.5 text-[13px] text-ink-3">{jobProblem(job, alerts)}</p>
                </td>
                <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{dayMonth(job.dueDate)}</td>
                <td><Status tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-10 text-center text-ink-3">{show === 'mine' ? 'No open jobs for you' : 'No open jobs'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <JobPanel
          job={open}
          onClose={() => setOpenId(null)}
          action={
            isJobClosed(open) ? undefined : open.status === 'Open' || open.status === 'Assigned' ? (
              <>
                <button className="btn-primary" onClick={() => updateInspectionStatus(open.id, 'Inspecting')}>Start inspection</button>
                <button className="btn-quiet" onClick={() => openForm('repair', open)}>Mark solved</button>
              </>
            ) : (
              <>
                <button className="btn-primary" onClick={() => openForm('repair', open)}>Mark solved</button>
                <button className="btn-quiet" onClick={() => openForm('findings', open)}>Add findings</button>
                {open.status === 'Inspecting' && (
                  <button className="btn-quiet" onClick={() => updateInspectionStatus(open.id, 'Repair Required', 'Sent to a contractor')}>Send to contractor</button>
                )}
              </>
            )
          }
        />
      )}
      {form?.kind === 'findings' && <FindingsForm job={form.job} onClose={() => setForm(null)} />}
      {form?.kind === 'repair' && <RepairForm job={form.job} onClose={() => setForm(null)} />}
    </div>
  );
};
