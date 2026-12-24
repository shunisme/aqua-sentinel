import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Building, BuildingCategory, CampusZone } from '../../types';
import { Field, FormPanel } from '../common/FormPanel';

const TYPES: BuildingCategory[] = ['Hostel', 'Laboratory', 'Lecture Hall', 'Library', 'Sports Complex', 'Administrative', 'Dining & Retail'];
const ZONES: CampusZone[] = ['North Campus', 'South Valley', 'Science Park', 'Residential Quarter', 'Sports Hub'];

/** Adds a building, or edits the one it is given. */
export const BuildingForm: React.FC<{ building?: Building | null; onClose: () => void }> = ({ building, onClose }) => {
  const { buildings, addBuilding, updateBuilding } = useApp();
  const [name, setName] = useState(building?.name ?? '');
  const [category, setCategory] = useState<BuildingCategory>(building?.category ?? 'Lecture Hall');
  const [zone, setZone] = useState<CampusZone>(building?.zone ?? 'North Campus');
  const [floors, setFloors] = useState(`${building?.floors ?? 3}`);
  const [meterId, setMeterId] = useState(building?.meterId ?? '');
  const [normal, setNormal] = useState(building ? `${building.baselineDailyLitres}` : '');

  const save = () => {
    const details = {
      name: name.trim(),
      category,
      zone,
      floors: Number(floors),
      meterId: meterId.trim(),
      baselineDailyLitres: Number(normal),
      expectedDailyLitres: Number(normal),
    };
    if (building) {
      updateBuilding({ ...building, ...details });
    } else {
      const numbers = buildings.map((b) => Number(b.id.replace(/\D/g, ''))).filter(Boolean);
      addBuilding({
        ...details,
        id: `BLD-${Math.max(100, ...numbers) + 1}`,
        description: '',
        currentDailyLitres: Number(normal),
        latestReadingTimestamp: new Date().toISOString(),
        anomalyStatus: 'Normal',
        openAlertsCount: 0,
        inspectionStatus: 'None',
        priorityScore: 10,
      });
    }
    onClose();
  };

  return (
    <FormPanel title={building ? 'Edit building' : 'Register building'} submit={building ? 'Save' : 'Register'} onClose={onClose} onSubmit={save}>
      <Field label="Name">
        <input className="field" required pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Type">
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value as BuildingCategory)}>
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Floors">
          <input className="field tabular-nums" type="number" min="1" max="60" required value={floors} onChange={(e) => setFloors(e.target.value)} />
        </Field>
      </div>
      <Field label="Campus zone">
        <select className="field" value={zone} onChange={(e) => setZone(e.target.value as CampusZone)}>
          {ZONES.map((z) => <option key={z}>{z}</option>)}
        </select>
      </Field>
      <Field label="Water meter number">
        <input className="field" required pattern=".*\S.*" value={meterId} onChange={(e) => setMeterId(e.target.value)} />
      </Field>
      <Field label="Normal use, litres a day" hint="Alerts compare the meter with this">
        <input className="field tabular-nums" type="number" min="1" required value={normal} onChange={(e) => setNormal(e.target.value)} />
      </Field>
    </FormPanel>
  );
};
