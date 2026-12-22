import React from 'react';
import type { Inspection } from '../../types';
import { shortDate } from '../../lib/dates';
import { JOB_STATUS, litres } from '../../lib/labels';
import { DetailPanel, Facts, Note } from '../common/DetailPanel';
import { Status } from '../common/Status';

interface JobPanelProps {
  job: Inspection;
  onClose: () => void;
  action?: React.ReactNode;
}

export const JobPanel: React.FC<JobPanelProps> = ({ job, onClose, action }) => (
  <DetailPanel title={job.buildingName} note={job.id} onClose={onClose} actions={action}>
    <Facts
      rows={[
        ['Status', <Status tone={JOB_STATUS[job.status].tone}>{JOB_STATUS[job.status].label}</Status>],
        ['Assigned to', job.assignedInspector],
        ['Due', shortDate(job.dueDate)],
        job.repair ? ['Repair cost', `RM ${job.repair.costRM}`] : null,
        job.verification?.dailySavedLitres ? ['Water saved', `${litres(job.verification.dailySavedLitres)}/day`] : null,
      ]}
    />
    <Note title="Problem">{job.urgencyReason}</Note>
    {job.findings ? <Note title="What was found">{job.findings.causeSuspected}</Note> : <Note title="What to do">{job.recommendedAction}</Note>}
    {job.repair && <Note title="Repair">{job.repair.repairDescription}</Note>}
    <details>
      <summary className="cursor-pointer text-ink-2 hover:text-ink">History</summary>
      <ol className="mt-3 border-t border-line">
        {job.timeline.map((t) => (
          <li key={t.id} className="border-b border-line py-3">
            <p className="flex justify-between gap-4 text-[13px] text-ink-3">
              <span>{t.actor}</span>
              <span className="whitespace-nowrap tabular-nums">{shortDate(t.timestamp)}</span>
            </p>
            <p className="mt-1 leading-6">{t.action}</p>
            {t.note && <p className="mt-1 text-[13px] leading-5 text-ink-2">{t.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  </DetailPanel>
);
