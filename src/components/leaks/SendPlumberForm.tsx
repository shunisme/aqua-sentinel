import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { mainAlert } from '../../lib/labels';
import { Field, FormPanel } from '../common/FormPanel';

const PLUMBERS = [
  'Ahmad Faiz (Senior Plumber)',
  'Tan Wei Ming (HVAC & Water Specialist)',
  'K. Rajan (Plumbing Specialist)',
  'Mohd Rizal (Grounds Specialist)',
  'Nurul Huda (Facility Auditor)',
];

interface SendPlumberFormProps {
  buildingId?: string;
  alertId?: string;
  onClose: () => void;
}

export const SendPlumberForm: React.FC<SendPlumberFormProps> = ({ buildingId, alertId, onClose }) => {
  const { buildings, alerts, createInspection } = useApp();
  const given = alerts.find((a) => a.id === alertId);
  const [building, setBuilding] = useState(buildingId ?? buildings[0]?.id ?? '');
  const [plumber, setPlumber] = useState(PLUMBERS[0]);
  const [due, setDue] = useState(() => new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10));

  // The building's open alert fills these in until someone types over them.
  const alert = given?.buildingId === building ? given : mainAlert(alerts.filter((a) => !a.inspectionId), building);
  const [problem, setProblem] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);

  return (
    <FormPanel
      title="Send a plumber"
      submit="Send"
      guide={`send-${building}`}
      onClose={onClose}
      onSubmit={() => {
        createInspection({
          buildingId: building,
          alertId: alert && !alert.inspectionId ? alert.id : undefined,
          assignedInspector: plumber,
          dueDate: due,
          urgencyReason: (problem ?? alert?.explanation) || 'Routine check',
          recommendedAction: (check ?? alert?.recommendedAction) || 'Check the pipes and valves',
        });
        onClose();
      }}
    >
      <Field label="Building">
        <select className="field" value={building} onChange={(e) => setBuilding(e.target.value)}>
          {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Field>
      <Field label="Send">
        <select className="field" value={plumber} onChange={(e) => setPlumber(e.target.value)}>
          {PLUMBERS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </Field>
      <Field label="Due">
        <input className="field tabular-nums" type="date" required value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Field label="What is wrong">
        <textarea className="field" rows={4} value={problem ?? alert?.explanation ?? ''} onChange={(e) => setProblem(e.target.value)} />
      </Field>
      <Field label="What to check">
        <textarea className="field" rows={4} value={check ?? alert?.recommendedAction ?? ''} onChange={(e) => setCheck(e.target.value)} />
      </Field>
    </FormPanel>
  );
};
