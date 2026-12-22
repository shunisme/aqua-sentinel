import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Inspection } from '../../types';
import { Choice, Field, FormPanel } from '../common/FormPanel';

const COMMON_CAUSES = ['Worn toilet flapper valve', 'Cracked underground pipe', 'Cooling tower float valve stuck open', 'Irrigation valve left open', 'Corroded pipe joint'];

export const FindingsForm: React.FC<{ job: Inspection; onClose: () => void }> = ({ job, onClose }) => {
  const { recordInspectionFindings } = useApp();
  const [leakConfirmed, setLeakConfirmed] = useState<'Yes' | 'No' | 'Inconclusive'>('Yes');
  const [cause, setCause] = useState('');
  const [inspector, setInspector] = useState(job.assignedInspector);
  const [notes, setNotes] = useState('');

  return (
    <FormPanel
      title="Add findings"
      note={job.buildingName}
      submit="Save findings"
      guide={`findings-${job.id}`}
      onClose={onClose}
      onSubmit={() => {
        recordInspectionFindings(job.id, { causeSuspected: cause.trim(), leakConfirmed, notes: notes.trim(), inspectedAt: new Date().toISOString(), inspector });
        onClose();
      }}
    >
      <Choice label="Did you find a leak?" value={leakConfirmed} onChange={setLeakConfirmed} options={[['Yes', 'Yes'], ['No', 'No'], ['Inconclusive', 'Not sure']]} />
      <Field label={leakConfirmed === 'No' ? 'What did you find?' : 'What is causing it?'}>
        <input className="field" data-guide="field-cause" list="common-causes" required pattern=".*\S.*" value={cause} onChange={(e) => setCause(e.target.value)} />
        <datalist id="common-causes">{COMMON_CAUSES.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label="Notes, if any">
        <textarea className="field" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Field label="Checked by">
        <input className="field" required value={inspector} onChange={(e) => setInspector(e.target.value)} />
      </Field>
    </FormPanel>
  );
};
