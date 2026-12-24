import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AppSettings } from '../../types';
import { Field } from '../common/FormPanel';
import { Status } from '../common/Status';

type NumberKey = { [K in keyof AppSettings]: AppSettings[K] extends number ? K : never }[keyof AppSettings];

const WEIGHTS: Array<[keyof AppSettings['priorityWeights'], string, string, number]> = [
  ['potentialExcess', 'Extra water', 'Litres a day above normal', 60],
  ['persistence', 'How long', 'Hours it has run and nights it came back', 50],
  ['severity', 'Alert level', 'Critical counts most, low counts least', 40],
  ['evidenceStrength', 'Evidence', 'How sure the readings are', 40],
];

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, rerunDetection, supabaseConfigured, supabaseUrl, setSupabaseCredentials } = useApp();
  const [form, setForm] = useState<AppSettings>(settings);
  const [url, setUrl] = useState(supabaseUrl || '');
  const [key, setKey] = useState('');
  const changed = JSON.stringify(form) !== JSON.stringify(settings);
  const total = WEIGHTS.reduce((sum, [id]) => sum + form.priorityWeights[id], 0);

  const number = (id: NumberKey, label: string, min: number, max: number, step = 1) => (
    <Field label={label}>
      <input
        className="field tabular-nums"
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={Number.isNaN(form[id]) ? '' : form[id]}
        onChange={(e) => setForm({ ...form, [id]: e.target.valueAsNumber })}
      />
    </Field>
  );

  return (
    <div className="max-w-[1040px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateSettings(form);
        }}
      >
        <Section first title="Campus" note="The water price turns lost litres into ringgit">
          <Field label="Campus name">
            <input className="field" value={form.orgName} onChange={(e) => setForm({ ...form, orgName: e.target.value })} />
          </Field>
          {number('waterTariffRMPerM3', 'Water price, RM per m³', 0.5, 20, 0.05)}
        </Section>

        <Section title="Sudden spike" note="One hour that uses far more than normal">
          {number('spikeThresholdPercent', 'Alert at, % of normal use', 120, 500)}
          {number('minSpikeExcessLitres', 'Ignore below, litres an hour', 50, 1000)}
        </Section>

        <Section title="Flow all night" note="Water that never stops while the building sleeps">
          {number('lowUsageStartHour', 'Night starts, hour', 0, 23)}
          {number('lowUsageEndHour', 'Night ends, hour', 0, 23)}
          {number('continuousFlowMinHours', 'Alert after, hours in a row', 2, 6)}
          {number('continuousFlowThresholdLitres', 'Ignore below, litres an hour', 20, 300)}
        </Section>

        <Section title="Urgency" note="What decides which building comes first when two leaks are equally urgent">
          {WEIGHTS.map(([id, label, hint, max]) => (
            <Field key={id} label={label} hint={hint}>
              <span className="flex h-10 items-center gap-4">
                <input
                  type="range"
                  min={10}
                  max={max}
                  value={form.priorityWeights[id]}
                  onChange={(e) => setForm({ ...form, priorityWeights: { ...form.priorityWeights, [id]: Number(e.target.value) } })}
                  className="min-w-0 flex-1 cursor-pointer accent-water"
                />
                <span className="w-10 text-right text-sm tabular-nums">{Math.round((form.priorityWeights[id] / total) * 100)}%</span>
              </span>
            </Field>
          ))}
        </Section>

        <div className="flex flex-wrap gap-2 border-t border-line py-6 md:pl-[320px]">
          <button type="submit" className="btn-primary" disabled={!changed}>Save</button>
          <button
            type="button"
            className="btn-quiet"
            onClick={(e) => {
              if (!e.currentTarget.form?.reportValidity()) return;
              updateSettings(form);
              rerunDetection(form);
            }}
          >
            {changed ? 'Save and check old readings' : 'Check old readings again'}
          </button>
        </div>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSupabaseCredentials(url.trim(), key.trim());
          setKey('');
        }}
      >
        <Section
          title="Supabase"
          note="Holds the accounts and the readings your boards send"
          status={<Status tone={supabaseConfigured ? 'ok' : 'none'}>{supabaseConfigured ? 'Connected' : 'Not connected'}</Status>}
        >
          <Field label="Project URL">
            <input className="field" type="url" required placeholder="https://your-project.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <Field label="Anon key">
            <input className="field" type="password" required autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </Field>
          <button type="submit" className="btn-quiet justify-self-start">{supabaseConfigured ? 'Change project' : 'Connect'}</button>
        </Section>
      </form>
    </div>
  );
};

const Section: React.FC<{ first?: boolean; title: string; note: string; status?: React.ReactNode; children: React.ReactNode }> = ({ first, title, note, status, children }) => (
  <section className={`grid gap-x-10 gap-y-5 border-line pb-8 md:grid-cols-[280px_minmax(0,1fr)] ${first ? 'pt-2' : 'border-t pt-8'}`}>
    <div>
      <h2 className="text-base">{title}</h2>
      <p className="mt-1 text-sm leading-5 text-ink-3">{note}</p>
      {status && <p className="mt-3 text-sm">{status}</p>}
    </div>
    <div className="grid items-start gap-x-4 gap-y-5 sm:grid-cols-2">{children}</div>
  </section>
);
