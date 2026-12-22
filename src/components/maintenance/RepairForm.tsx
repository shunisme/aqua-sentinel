import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Inspection } from '../../types';
import { Field, FormPanel } from '../common/FormPanel';

export const RepairForm: React.FC<{ job: Inspection; onClose: () => void }> = ({ job, onClose }) => {
  const { recordRepair } = useApp();
  const [work, setWork] = useState('');
  const [parts, setParts] = useState('');
  const [cost, setCost] = useState('');
  const [technician, setTechnician] = useState(job.assignedInspector);

  return (
    <FormPanel
      title="Record repair"
      note={job.buildingName}
      submit="Mark solved"
      guide={`repair-${job.id}`}
      onClose={onClose}
      onSubmit={() => {
        recordRepair(job.id, { repairDescription: work.trim(), completedAt: new Date().toISOString(), technician, partsReplaced: parts.trim(), costRM: Number(cost) || 0 });
        onClose();
      }}
    >
      <Field label="What did you do?">
        <textarea className="field" data-guide="field-work" rows={3} required value={work} onChange={(e) => setWork(e.target.value.trimStart())} />
      </Field>
      <Field label="Parts used, if any">
        <input className="field" value={parts} onChange={(e) => setParts(e.target.value)} />
      </Field>
      <Field label="Cost in RM">
        <input className="field tabular-nums" data-guide="field-cost" type="number" min="0" step="any" required value={cost} onChange={(e) => setCost(e.target.value)} />
      </Field>
      <Field label="Repaired by">
        <input className="field" required value={technician} onChange={(e) => setTechnician(e.target.value)} />
      </Field>
    </FormPanel>
  );
};
