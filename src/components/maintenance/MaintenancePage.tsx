import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Inspection } from '../../types';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { byUrgency, isJobClosed, JOB_STATUS, jobProblem } from '../../lib/labels';
import { Status } from '../common/Status';
import { JobPanel } from './JobPanel';
import { FindingsForm } from './FindingsForm';
import { RepairForm } from './RepairForm';

/** Work orders for admins, job history for repair workers, and a resident's own building repairs. */
export const MaintenancePage: React.FC = () => {
  const { inspections, alerts, updateInspectionStatus, currentUser } = useApp();
  const isTechnician = currentUser.role === 'technician';
  const isResident = currentUser.role === 'resident';
  const [show, setShow] = useState<'open' | 'done'>(isTechnician ? 'done' : 'open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [findingsFor, setFindingsFor] = useState<Inspection | null>(null);
  const [repairFor, setRepairFor] = useState<Inspection | null>(null);

  const jobs = inspections
    .filter((j) => !isResident || j.buildingId === (currentUser.assignedBuildingId || 'BLD-102'))
    .sort((a, b) => byUrgency(a.priorityTier, b.priorityTier) || b.priorityScore - a.priorityScore);
  const lists = { open: jobs.filter((j) => !isJobClosed(j)), done: jobs.filter(isJobClosed) };
  const rows = lists[show];
  const open = inspections.find((j) => j.id === openId);

  // Residents only follow along, and repair workers move jobs along from their own Work orders page.
  const nextStep = (job: Inspection) => {
    if (currentUser.role !== 'admin') return null;
    if (job.status === 'Open' || job.status === 'Assigned') return { label: 'Start inspection', run: () => updateInspectionStatus(job.id, 'Inspecting') };
    if (job.status === 'Inspecting') return { label: 'Add findings', run: () => setFindingsFor(job) };
    if (job.status === 'Repair Required') return { label: 'Record repair', run: () => setRepairFor(job) };
    return null;
  };
  const openStep = open && nextStep(open);

  return (
    <div className="space-y-4">
      <div className="segmented">
        <button data-guide={show === 'open' ? undefined : 'tab-open'} aria-pressed={show === 'open'} onClick={() => setShow('open')}>Open ({lists.open.length})</button>
        <button aria-pressed={show === 'done'} onClick={() => setShow('done')}>Done ({lists.done.length})</button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Job</th>
              <th className="hidden md:table-cell">Assigned to</th>
              {show === 'open' && <th className="hidden sm:table-cell">Due</th>}
              <th>Status</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr key={job.id} data-guide={`job-${job.id}`} className="cursor-pointer" onClick={() => setOpenId(job.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{isResident ? jobProblem(job, alerts) : job.buildingName}</button>
                  {!isResident && <p className="mt-0.5 text-[13px] text-ink-3">{jobProblem(job, alerts)}</p>}
                </td>
                <td className="hidden md:table-cell">{job.assignedInspector}</td>
                {show === 'open' && <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{dayMonth(job.dueDate)}</td>}
                <td><Status tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="py-10 text-center text-ink-3">{show === 'open' ? isResident ? 'No open repairs in your building' : 'No open jobs' : 'Nothing finished yet'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <JobPanel
          job={open}
          onClose={() => setOpenId(null)}
          action={
            openStep && (
              <button
                className="btn-primary"
                data-guide={`step-${open.id}`}
                onClick={() => {
                  openStep.run();
                  if (openStep.label !== 'Start inspection') setOpenId(null);
                }}
              >
                {openStep.label}
              </button>
            )
          }
        />
      )}
      {findingsFor && <FindingsForm job={findingsFor} onClose={() => setFindingsFor(null)} />}
      {repairFor && <RepairForm job={repairFor} onClose={() => setRepairFor(null)} />}
    </div>
  );
};
