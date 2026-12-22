import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { dayMonth } from '../../lib/dates';
import type { Tone } from '../../lib/labels';
import type { ResidentIssueType, ResidentReport } from '../../types';
import { Choice, Field } from '../common/FormPanel';
import { Status } from '../common/Status';

const ISSUES: Array<[ResidentIssueType, string]> = [
  ['Running Toilet Cistern', 'Toilet'],
  ['Dripping Sink Tap', 'Tap'],
  ['Leaking Shower Pipe', 'Shower'],
  ['Water Seeping from Ceiling', 'Ceiling'],
  ['Outdoor Pipe Breach', 'Outdoor pipe'],
  ['Other', 'Something else'],
];

const URGENCY: Array<[ResidentReport['urgency'], string]> = [
  ['Low', 'Slow drip'],
  ['Medium', 'Steady drip'],
  ['High', 'Running all the time'],
  ['Emergency', 'Flooding'],
];

const REPORT_STATUS: Record<ResidentReport['status'], { label: string; tone: Tone }> = {
  Reported: { label: 'Sent', tone: 'amber' },
  Assigned: { label: 'Plumber assigned', tone: 'water' },
  Inspected: { label: 'Checked', tone: 'water' },
  Resolved: { label: 'Fixed', tone: 'ok' },
};

export const ResidentPortalPage: React.FC = () => {
  const { buildings, residentReports, submitResidentReport, currentUser } = useApp();
  const [buildingId, setBuildingId] = useState(currentUser.assignedBuildingId || 'BLD-102');
  const [issueType, setIssueType] = useState<ResidentIssueType>('Running Toilet Cistern');
  const [urgency, setUrgency] = useState<ResidentReport['urgency']>('Medium');
  const [floor, setFloor] = useState(1);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [name, setName] = useState(currentUser.name);

  const building = buildings.find((b) => b.id === buildingId) ?? buildings[0];
  const reports = residentReports.filter((r) => r.buildingId === building.id);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    submitResidentReport({
      buildingId: building.id,
      buildingName: building.name,
      floor,
      location: location.trim(),
      issueType,
      description: description.trim(),
      reporterName: name.trim() || currentUser.name,
      urgency,
    });
    setLocation('');
    setDescription('');
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <form onSubmit={send} className="enterprise-card space-y-6 p-5 sm:p-6">
        <Choice label="What is leaking?" columns="grid-cols-2 sm:grid-cols-3" value={issueType} onChange={setIssueType} options={ISSUES} />
        <Choice label="How bad is it?" columns="grid-cols-2 xl:grid-cols-4" value={urgency} onChange={setUrgency} options={URGENCY} />
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_128px]">
          <Field label="Building">
            <select className="field" value={building.id} onChange={(e) => setBuildingId(e.target.value)}>
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Floor">
            <select className="field" value={floor} onChange={(e) => setFloor(Number(e.target.value))}>
              {Array.from({ length: Math.max(building.floors, 1) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Where exactly?">
          <input className="field" required pattern=".*\S.*" placeholder="Washroom, second cubicle" value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label="Anything else?">
          <textarea className="field" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Your name">
          <input className="field sm:max-w-80" required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <button type="submit" className="btn-primary h-10 w-full sm:w-auto">Send report</button>
      </form>

      <section className="enterprise-card p-5">
        <h2 className="text-base">Sent from this building</h2>
        {reports.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">No reports yet</p>
        ) : (
          <ul className="mt-2 divide-y divide-raised">
            {reports.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-4 py-3 text-sm last:pb-0">
                <span className="min-w-0">
                  {ISSUES.find(([id]) => id === r.issueType)?.[1] ?? r.issueType}, floor {r.floor}
                  <span className="mt-0.5 block text-[13px] text-ink-3">{r.location}, {dayMonth(r.reportedAt)}</span>
                </span>
                <Status tone={REPORT_STATUS[r.status].tone}>{REPORT_STATUS[r.status].label}</Status>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
