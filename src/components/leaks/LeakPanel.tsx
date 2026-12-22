import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import { litres, URGENCY_TONE } from '../../lib/labels';
import type { Leak } from '../../lib/leaks';
import { groupUsage } from '../../lib/usage';
import { DetailPanel, Facts, Note } from '../common/DetailPanel';
import { Choice, Field, FormPanel } from '../common/FormPanel';
import { Status } from '../common/Status';
import { UsageChart } from '../common/UsageChart';
import { FindingsForm } from './FindingsForm';
import { RepairForm } from './RepairForm';
import { SendPlumberForm } from './SendPlumberForm';

const AROUND = 36 * 3600 * 1000;

interface Step {
  title: string;
  /** Empty until the step is done. */
  when?: string;
  text?: string;
}

/** What has happened to a leak so far. The step after the last finished one is the one to do. */
function progress({ job, alert, stage }: Leak): Step[] {
  const found: Step = { title: alert ? 'Leak noticed' : 'Check requested', when: alert?.detectedAt ?? job?.createdAt, text: alert?.explanation ?? job?.urgencyReason };
  if (!job) {
    return stage === 'done'
      ? [found, { title: alert?.status === 'False Positive' ? 'False alarm' : 'Closed as fixed', when: alert?.resolvedAt ?? alert?.detectedAt, text: alert?.falsePositiveReason || alert?.resolutionNotes }]
      : [found, { title: 'Send a plumber', text: alert?.recommendedAction }, { title: 'Find the cause' }, { title: 'Repair it' }];
  }
  const { findings, repair } = job;
  const sent: Step = { title: 'Plumber sent', when: job.createdAt, text: job.assignedInspector };
  if (stage === 'done' && !repair) return [found, sent, { title: 'No leak found', when: findings?.inspectedAt ?? job.createdAt, text: findings?.causeSuspected }];
  const confirmed = findings && findings.leakConfirmed === 'Yes';
  const cause: Step = confirmed
    ? { title: 'Cause found', when: findings.inspectedAt, text: findings.causeSuspected }
    : repair || stage === 'repair'
    ? { title: 'Checked on site', when: repair?.completedAt ?? job.timeline[job.timeline.length - 1]?.timestamp ?? job.createdAt }
    : { title: job.status === 'Inspecting' ? 'Plumber is on site' : 'Find the cause', text: job.recommendedAction };
  return [found, sent, cause, repair ? { title: 'Repaired', when: repair.completedAt, text: repair.repairDescription } : { title: 'Repair it', text: stage === 'repair' ? `Due ${dayMonth(job.dueDate)}` : undefined }];
}

export const LeakPanel: React.FC<{ leak: Leak; onClose: () => void }> = ({ leak, onClose }) => {
  const { readings, settings, resolveAlert, markAlertFalsePositive, updateInspectionStatus, currentUser } = useApp();
  const [form, setForm] = useState<'send' | 'findings' | 'repair' | 'close' | null>(null);
  const [reason, setReason] = useState<'fixed' | 'false'>('fixed');
  const [note, setNote] = useState('');
  const { job, alert, stage } = leak;
  const back = () => setForm(null);

  const usage = useMemo(() => {
    if (!alert || alert.rule === 'SENSOR_WET') return [];
    const at = Date.parse(alert.detectedAt);
    return groupUsage(readings.filter((r) => r.buildingId === alert.buildingId && Math.abs(Date.parse(r.timestamp) - at) <= AROUND), 'hour');
  }, [readings, alert]);

  // Every form opens in this same panel and comes back to it.
  if (form === 'send') return <SendPlumberForm buildingId={leak.buildingId} alertId={alert?.id} onClose={back} />;
  if (form === 'findings' && job) return <FindingsForm job={job} onClose={back} />;
  if (form === 'repair' && job) return <RepairForm job={job} onClose={back} />;
  if (form === 'close') {
    return (
      <FormPanel
        title="Close without a plumber"
        note={leak.buildingName}
        submit="Close leak"
        onClose={back}
        onSubmit={() => {
          for (const a of leak.alerts) {
            if (reason === 'fixed') resolveAlert(a.id, note.trim());
            else markAlertFalsePositive(a.id, note.trim());
          }
          onClose();
        }}
      >
        <Choice label="Why?" columns="grid-cols-2" value={reason} onChange={setReason} options={[['fixed', 'It is fixed'], ['false', 'False alarm']]} />
        <Field label={reason === 'fixed' ? 'What fixed it?' : 'What was it?'}>
          <textarea className="field" rows={3} required value={note} onChange={(e) => setNote(e.target.value.trimStart())} />
        </Field>
      </FormPanel>
    );
  }

  const waiting = job?.status === 'Open' || job?.status === 'Assigned';
  const actions =
    stage === 'done' ? undefined : !job ? (
      <>
        <button className="btn-primary" data-guide={`step-${leak.id}`} onClick={() => setForm('send')}>Send a plumber</button>
        <button className="btn-quiet" onClick={() => setForm('close')}>Close without a plumber</button>
      </>
    ) : stage === 'repair' ? (
      <button className="btn-primary" data-guide={`step-${leak.id}`} onClick={() => setForm('repair')}>Record repair</button>
    ) : (
      <>
        {waiting ? (
          <button className="btn-primary" data-guide={`step-${leak.id}`} onClick={() => updateInspectionStatus(job.id, 'Inspecting')}>Start inspection</button>
        ) : (
          <button className="btn-primary" data-guide={`step-${leak.id}`} onClick={() => setForm('findings')}>Add findings</button>
        )}
        {currentUser.role === 'technician' && <button className="btn-quiet" onClick={() => setForm('repair')}>Record repair</button>}
        {currentUser.role === 'technician' && !waiting && (
          <button className="btn-quiet" onClick={() => updateInspectionStatus(job.id, 'Repair Required', 'Sent to a contractor')}>Send to contractor</button>
        )}
      </>
    );

  const extra = alert?.estimatedExcessLitres ?? 0;
  const saved = job?.verification?.dailySavedLitres;

  return (
    <DetailPanel title={leak.buildingName} note={leak.problem} onClose={onClose} actions={actions}>
      <Progress steps={progress(leak)} />
      <Facts
        rows={[
          stage === 'done' ? null : ['Urgency', <Status tone={URGENCY_TONE[leak.urgency]}>{leak.urgency}</Status>],
          job && stage !== 'done' ? ['Due', dayMonth(job.dueDate)] : null,
          extra > 0 ? ['Extra water', `${litres(extra)}, about RM ${((extra / 1000) * settings.waterTariffRMPerM3).toFixed(2)}`] : null,
          job?.repair ? ['Repair cost', `RM ${job.repair.costRM}`] : null,
          saved ? ['Water saved', `${litres(saved)}/day`] : null,
        ]}
      />
      {usage.length > 1 && <UsageChart points={usage} className="h-44" />}
      {job?.findings?.notes && <Note title="Plumber's notes">{job.findings.notes}</Note>}
    </DetailPanel>
  );
};

const Progress: React.FC<{ steps: Step[] }> = ({ steps }) => {
  const current = steps.findIndex((s) => !s.when);
  return (
    <ol aria-label="Progress">
      {steps.map((s, i) => {
        const done = !!s.when;
        return (
          <li key={i} aria-current={i === current ? 'step' : undefined} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden="true" className={`absolute left-[7px] top-5 h-[calc(100%-16px)] w-0.5 ${steps[i + 1].when ? 'bg-water' : 'bg-line'}`} />}
            <span aria-hidden="true" className={`relative mt-0.5 h-4 w-4 flex-shrink-0 rounded-full border-2 ${done ? 'border-water bg-water' : i === current ? 'border-water bg-surface' : 'border-line bg-surface'}`} />
            <div className="min-w-0 flex-1">
              <p className="flex justify-between gap-4 leading-5">
                <span className={done || i === current ? 'font-medium' : 'text-ink-3'}>{s.title}</span>
                {done && <span className="whitespace-nowrap text-[13px] tabular-nums text-ink-3">{dayMonth(s.when)}</span>}
              </p>
              {s.text && <p className="mt-1 leading-5 text-ink-2">{s.text}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
