import React, { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BUILDING_STATUS, byUrgency, litres, mainAlert } from '../../lib/labels';
import type { Building } from '../../types';
import { Status } from '../common/Status';
import { BuildingForm } from './BuildingForm';
import { BuildingPanel } from './BuildingPanel';

interface BuildingsPageProps {
  onOpenCreateInspection: (buildingId: string) => void;
}

export const BuildingsPage: React.FC<BuildingsPageProps> = ({ onOpenCreateInspection }) => {
  const { buildings, alerts, selectedBuildingId, setSelectedBuildingId } = useApp();
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<{ building?: Building } | null>(null);
  // Search and other pages open a building by setting the same id.
  const open = buildings.find((b) => b.id === selectedBuildingId);

  const q = search.trim().toLowerCase();
  const rows = buildings
    .filter((b) => [b.name, b.id, b.zone].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) => byUrgency(mainAlert(alerts, a.id)?.severity ?? 'Low', mainAlert(alerts, b.id)?.severity ?? 'Low') || b.priorityScore - a.priorityScore);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search buildings" className="field w-full sm:w-72" />
        <button onClick={() => setForm({})} className="btn-quiet">
          <Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />
          Register building
        </button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <table className="enterprise-table simple-table">
          <thead>
            <tr>
              <th>Building</th>
              <th className="text-right">Used a day</th>
              <th className="hidden sm:table-cell">Status</th>
              <th className="w-12"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} className="cursor-pointer" onClick={() => setSelectedBuildingId(b.id)}>
                <td>
                  <button className="cursor-pointer text-left font-medium">{b.name}</button>
                  <p className="mt-0.5 text-[13px] text-ink-3">{b.zone}</p>
                </td>
                <td className="whitespace-nowrap text-right tabular-nums">{litres(b.currentDailyLitres)}</td>
                <td className="hidden sm:table-cell"><Status tone={BUILDING_STATUS[b.anomalyStatus].tone}>{BUILDING_STATUS[b.anomalyStatus].label}</Status></td>
                <td><ChevronRight className="h-[18px] w-[18px] text-ink-3" strokeWidth={1.5} aria-hidden="true" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-10 text-center text-ink-3">No building matches "{search}"</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <BuildingPanel
          building={open}
          onClose={() => setSelectedBuildingId(null)}
          onDispatch={() => {
            setSelectedBuildingId(null);
            onOpenCreateInspection(open.id);
          }}
          onEdit={() => {
            setSelectedBuildingId(null);
            setForm({ building: open });
          }}
        />
      )}
      {form && <BuildingForm building={form.building} onClose={() => setForm(null)} />}
    </div>
  );
};
