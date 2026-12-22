import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Building, BuildingCategory, AnomalyStatus } from '../../types';
import { BuildingDetailModal } from './BuildingDetailModal';
import { RegisterBuildingModal } from './RegisterBuildingModal';
import {
  Building2,
  Search,
  Filter,
  PlusCircle,
  LayoutGrid,
  List,
  ArrowUpDown,
  AlertTriangle,
  ClipboardList,
  ChevronRight,
  TrendingUp,
  MapPin,
  Layers,
  Gauge,
} from 'lucide-react';

interface BuildingsPageProps {
  onOpenCreateInspection: (buildingId: string) => void;
}

export const BuildingsPage: React.FC<BuildingsPageProps> = ({ onOpenCreateInspection }) => {
  const {
    buildings,
    selectedBuildingId,
    setSelectedBuildingId,
    settings,
  } = useApp();

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedAnomalyStatus, setSelectedAnomalyStatus] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'priority' | 'consumption' | 'excess' | 'name'>('priority');
  const [sortAsc, setSortAsc] = useState(false);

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

  // Filter & Sort Buildings
  const filteredBuildings = useMemo(() => {
    return buildings
      .filter((b) => {
        const matchesSearch =
          b.name.toLowerCase().includes(search.toLowerCase()) ||
          b.id.toLowerCase().includes(search.toLowerCase()) ||
          b.zone.toLowerCase().includes(search.toLowerCase());

        const matchesCategory =
          selectedCategory === 'ALL' || b.category === selectedCategory;

        const matchesStatus =
          selectedAnomalyStatus === 'ALL' || b.anomalyStatus === selectedAnomalyStatus;

        return matchesSearch && matchesCategory && matchesStatus;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'priority') {
          cmp = a.priorityScore - b.priorityScore;
        } else if (sortBy === 'consumption') {
          cmp = a.currentDailyLitres - b.currentDailyLitres;
        } else if (sortBy === 'excess') {
          const excessA = Math.max(0, a.currentDailyLitres - a.expectedDailyLitres);
          const excessB = Math.max(0, b.currentDailyLitres - b.expectedDailyLitres);
          cmp = excessA - excessB;
        } else if (sortBy === 'name') {
          cmp = a.name.localeCompare(b.name);
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [buildings, search, selectedCategory, selectedAnomalyStatus, sortBy, sortAsc]);

  const categories: Array<BuildingCategory | 'ALL'> = [
    'ALL',
    'Residential',
    'Laboratory',
    'Lecture Hall',
    'Sports Complex',
    'Administrative',
  ];

  return (
    <div className="space-y-6 w-full">
      <div className="flex justify-end">
        <button
          onClick={() => {
            setBuildingToEdit(null);
            setIsRegisterOpen(true);
          }}
          className="btn-quiet"
        >
          <PlusCircle className="h-[18px] w-[18px]" strokeWidth={1.5} />
          Register building
        </button>
      </div>

      {/* Controls Bar */}
      <div className="bg-white p-4 rounded-lg border border-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search facilities by name, ID, zone..."
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-page border border-line rounded-md outline-none focus:border-water focus:bg-white text-ink"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* View Mode Switcher */}
            <div className="flex items-center bg-page p-0.5 rounded-md border border-line">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-ink' : 'text-ink-3'
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-ink' : 'text-ink-3'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5 bg-white border border-line px-2.5 py-1.5 rounded-md text-[13px]">
              <ArrowUpDown className="w-3.5 h-3.5 text-ink-3" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent font-medium text-ink outline-none cursor-pointer"
              >
                <option value="priority">Most urgent</option>
                <option value="consumption">Used per day</option>
                <option value="excess">Most extra water</option>
                <option value="name">Name</option>
              </select>
            </div>

            {/* Status filter */}
            <select
              value={selectedAnomalyStatus}
              onChange={(e) => setSelectedAnomalyStatus(e.target.value)}
              className="bg-white border border-line px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink outline-none cursor-pointer focus:border-water"
            >
              <option value="ALL">Any status</option>
              <option value="Normal">Normal</option>
              <option value="Suspected Leak">Suspected Leak</option>
              <option value="High Flow">High Flow</option>
              <option value="Under Inspection">Under Inspection</option>
            </select>
          </div>
        </div>
      </div>

      {/* Buildings Content: Table or Grid */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-lg border border-line overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-[13px]">
              <thead className="bg-page border-b border-line text-ink-3 font-medium text-[13px]">
                <tr>
                  <th className="py-2.5 px-3.5">Building</th>
                  <th className="py-2.5 px-3.5">Type and zone</th>
                  <th className="py-2.5 px-3.5">Used per day</th>
                  <th className="py-2.5 px-3.5">Normal</th>
                  <th className="py-2.5 px-3.5">Extra water</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Urgency</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredBuildings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[13px] text-ink-3">
                      No buildings match these filters
                    </td>
                  </tr>
                ) : (
                  filteredBuildings.map((b) => {
                    const excess = Math.max(0, b.currentDailyLitres - b.expectedDailyLitres);

                    return (
                      <tr
                        key={b.id}
                        className="hover:bg-page/60 transition-colors group cursor-pointer"
                        onClick={() => {
                          setSelectedBuildingId(b.id);
                          setDetailBuilding(b);
                        }}
                      >
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-md bg-page text-ink-3 group-hover:text-ink flex items-center justify-center flex-shrink-0">
                              <Building2 className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <p className="font-medium text-[13px] text-ink group-hover:text-ink transition-colors">
                                {b.name}
                              </p>
                              <p className="text-[13px] text-ink-3 tabular-nums">
                                {b.id} • {b.meterId}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3.5">
                          <p className="font-medium text-[13px] text-ink">{b.category === 'Hostel' ? 'Residential' : b.category}</p>
                          <p className="text-[13px] text-ink-3">{b.zone}</p>
                        </td>

                        <td className="py-3 px-3.5 tabular-nums font-medium text-[13px] text-ink">
                          {Math.round(b.currentDailyLitres).toLocaleString()} L
                        </td>

                        <td className="py-3 px-3.5 text-ink-3 tabular-nums">
                          {Math.round(b.expectedDailyLitres).toLocaleString()} L
                        </td>

                        <td className="py-3 px-3.5">
                          {excess > 0 ? (
                            <span className="tabular-nums font-medium text-wet">
                              +{Math.round(excess).toLocaleString()} L
                            </span>
                          ) : (
                            <span className="text-[13px] text-ink-3">Normal</span>
                          )}
                        </td>

                        <td className="py-3 px-3.5">
                          <span
                            className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                              b.anomalyStatus === 'Suspected Leak'
                                ? 'bg-wet-tint text-wet border border-wet-tint'
                                : b.anomalyStatus === 'High Flow'
                                ? 'bg-amber-tint text-amber border border-amber-tint'
                                : b.anomalyStatus === 'Under Inspection'
                                ? 'bg-page text-ink border border-line'
                                : 'bg-water-tint text-ok border border-water-tint'
                            }`}
                          >
                            {b.anomalyStatus}
                          </span>
                        </td>

                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`tabular-nums font-medium ${
                                b.priorityScore >= 80
                                  ? 'text-wet'
                                  : b.priorityScore >= 60
                                  ? 'text-amber'
                                  : 'text-ok'
                              }`}
                            >
                              {b.priorityScore}
                            </span>
                            <div className="w-12 bg-line rounded-md h-1.5 overflow-hidden">
                              <div
                                className={`h-full ${
                                  b.priorityScore >= 80
                                    ? 'bg-wet'
                                    : b.priorityScore >= 60
                                    ? 'bg-amber'
                                    : 'bg-ok'
                                }`}
                                style={{ width: `${b.priorityScore}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setSelectedBuildingId(b.id);
                              setDetailBuilding(b);
                            }}
                            className="px-2.5 py-1 text-[13px] font-medium bg-white hover:bg-page text-ink rounded-md border border-line cursor-pointer"
                          >
                            Readings
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Grid / Card View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBuildings.map((b) => {
            const excess = Math.max(0, b.currentDailyLitres - b.expectedDailyLitres);

            return (
              <div
                key={b.id}
                onClick={() => {
                  setSelectedBuildingId(b.id);
                  setDetailBuilding(b);
                }}
                className="bg-white p-4 rounded-lg border border-line hover:border-water transition-colors cursor-pointer flex flex-col justify-between group space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-md bg-page group-hover:bg-water-tint text-ink-3 group-hover:text-ink flex items-center justify-center transition-colors">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-medium text-[13px] text-ink group-hover:text-ink transition-colors">
                          {b.name}
                        </h3>
                        <p className="text-[13px] text-ink-3 tabular-nums">
                          {b.id} • {b.zone}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                        b.anomalyStatus === 'Suspected Leak'
                          ? 'bg-wet-tint text-wet border border-wet-tint'
                          : b.anomalyStatus === 'High Flow'
                          ? 'bg-amber-tint text-amber border border-amber-tint'
                          : 'bg-water-tint text-ok border border-water-tint'
                      }`}
                    >
                      {b.anomalyStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-2.5 bg-page rounded-md text-[13px] mb-2">
                    <div>
                      <span className="text-[13px] text-ink-3 block">Used per day</span>
                      <p className="tabular-nums font-medium text-ink">
                        {Math.round(b.currentDailyLitres).toLocaleString()} L
                      </p>
                    </div>
                    <div>
                      <span className="text-[13px] text-ink-3 block">Baseline</span>
                      <p className="tabular-nums font-medium text-ink-3">
                        {Math.round(b.expectedDailyLitres).toLocaleString()} L
                      </p>
                    </div>
                  </div>

                  {excess > 0 ? (
                    <div className="text-[13px] text-wet tabular-nums font-medium flex items-center justify-between">
                      <span>Potential Excess:</span>
                      <span className="tabular-nums">+{Math.round(excess).toLocaleString()} L/day</span>
                    </div>
                  ) : (
                    <div className="text-[13px] text-ok font-medium flex items-center justify-between">
                      <span>Consumption:</span>
                      <span>Normal</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-line flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-ink-3 text-[13px]">Score:</span>
                    <span
                      className={`tabular-nums font-medium ${
                        b.priorityScore >= 80
                          ? 'text-wet'
                          : b.priorityScore >= 60
                          ? 'text-amber'
                          : 'text-ok'
                      }`}
                    >
                      {b.priorityScore}/100
                    </span>
                  </div>

                  <span className="text-ink font-medium flex items-center gap-0.5 text-[13px]">
                    <span>Inspect</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
