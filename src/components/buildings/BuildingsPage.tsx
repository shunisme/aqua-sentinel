import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Building } from '../../types';
import { BUILDING_STATUS, litres } from '../../lib/labels';
import { Status } from '../common/Status';
import { BuildingDetailModal } from './BuildingDetailModal';
import { RegisterBuildingModal } from './RegisterBuildingModal';
import { ChevronRight, Plus } from 'lucide-react';

interface BuildingsPageProps {
  onOpenCreateInspection: (buildingId: string) => void;
}

export const BuildingsPage: React.FC<BuildingsPageProps> = ({ onOpenCreateInspection }) => {
  const {
    buildings,
    selectedBuildingId,
    setSelectedBuildingId,
  } = useApp();

  const [search, setSearch] = useState('');

  // Modals
  const [detailBuilding, setDetailBuilding] = useState<Building | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [buildingToEdit, setBuildingToEdit] = useState<Building | null>(null);

  // Sync if selectedBuildingId is set from outside
  React.useEffect(() => {
    if (selectedBuildingId) {
      const b = buildings.find((x) => x.id === selectedBuildingId);
      if (b) setDetailBuilding(b);
    }
  }, [selectedBuildingId, buildings]);

  const q = search.trim().toLowerCase();
  const rows = buildings
    .filter((b) => [b.name, b.id, b.zone].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search buildings" className="field w-full sm:w-72" />
        <button
          onClick={() => {
            setBuildingToEdit(null);
            setIsRegisterOpen(true);
          }}
          className="btn-quiet"
        >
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
              <tr
                key={b.id}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedBuildingId(b.id);
                  setDetailBuilding(b);
                }}
              >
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

      {/* Building Detail Modal */}
      <BuildingDetailModal
        building={detailBuilding}
        onClose={() => {
          setDetailBuilding(null);
          setSelectedBuildingId(null);
        }}
        onOpenCreateInspection={(buildingId) => {
          setDetailBuilding(null);
          onOpenCreateInspection(buildingId);
        }}
        onEditBuilding={(b) => {
          setBuildingToEdit(b);
          setIsRegisterOpen(true);
        }}
      />

      {/* Register / Edit Building Modal */}
      <RegisterBuildingModal
        isOpen={isRegisterOpen}
        onClose={() => {
          setIsRegisterOpen(false);
          setBuildingToEdit(null);
        }}
        buildingToEdit={buildingToEdit}
      />
    </div>
  );
};
