import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ScoreBreakdownModal } from './ScoreBreakdownModal';
import { calculateBuildingPriorityScore } from '../../services/priorityScorer';
import {
  ClipboardList,
  Search,
  Calculator,
  Info,
} from 'lucide-react';

interface InspectionQueuePageProps {
  onOpenCreateInspection: (buildingId: string) => void;
}

export const InspectionQueuePage: React.FC<InspectionQueuePageProps> = ({
  onOpenCreateInspection,
}) => {
  const {
    buildings,
    alerts,
    inspections,
    settings,
    setSelectedBuildingId,
    setCurrentPage,
  } = useApp();

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedBreakdown, setSelectedBreakdown] = useState<{
    buildingName: string;
    buildingId: string;
    breakdown: any;
    priorityScore: number;
  } | null>(null);

  // Compute full priority queue for all 20 buildings
  const queueItems = useMemo(() => {
    return buildings
      .map((b) => {
        const scoreRes = calculateBuildingPriorityScore(b, alerts, settings);
        const existingInspection = inspections.find((i) => i.buildingId === b.id);

        const potentialExcessDaily = Math.max(
          0,
          b.currentDailyLitres - b.expectedDailyLitres
        );

        return {
          building: b,
          score: scoreRes.score,
          tier: scoreRes.tier,
          breakdown: scoreRes.breakdown,
          urgencyReason: scoreRes.urgencyReason,
          recommendedAction: scoreRes.recommendedAction,
          inspection: existingInspection,
          potentialExcessDaily,
          assignedInspector: existingInspection?.assignedInspector || 'Unassigned',
          status: existingInspection ? existingInspection.status : ('None' as const),
        };
      })
      .filter((item) => {
        const matchesSearch =
          item.building.name.toLowerCase().includes(search.toLowerCase()) ||
          item.building.id.toLowerCase().includes(search.toLowerCase()) ||
          item.building.zone.toLowerCase().includes(search.toLowerCase());

        const matchesTier = tierFilter === 'ALL' || item.tier === tierFilter;

        const matchesStatus =
          statusFilter === 'ALL' ||
          (statusFilter === 'Needs Inspection'
            ? item.status === 'None' || item.status === 'Open'
            : item.status === statusFilter);

        return matchesSearch && matchesTier && matchesStatus;
      })
      .sort((a, b) => b.score - a.score); // Highest priority first!
  }, [buildings, alerts, inspections, settings, search, tierFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-md border border-line flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search queue by facility name, ID or zone..."
            className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-page border border-line rounded-md outline-none focus:border-water focus:bg-white text-ink placeholder:text-ink-3"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-line px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink outline-none cursor-pointer"
          >
            <option value="ALL">Any status</option>
            <option value="Needs Inspection">Needs inspection</option>
            <option value="Assigned">Assigned</option>
            <option value="Inspecting">Inspecting</option>
            <option value="Repair Required">Repair required</option>
            <option value="Verified">Verified</option>
          </select>
        </div>
      </div>

      {/* Queue Ranked Table */}
      <div className="bg-white rounded-md border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="enterprise-table min-w-[920px]">
            <thead>
              <tr>
                <th className="w-12 text-center">Rank</th>
                <th>Building</th>
                <th>Urgency</th>
                <th>Extra water</th>
                <th>Reason and next step</th>
                <th>Assigned to</th>
                <th>Status</th>
                <th className="text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {queueItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-ink-3 text-[13px]">
                    No buildings match these filters
                  </td>
                </tr>
              ) : (
                queueItems.map((item, index) => {
                  const rank = index + 1;
                  const isTopUrgency = rank <= 3 && item.score >= 60;

                  return (
                    <tr
                      key={item.building.id}
                      className={isTopUrgency ? 'bg-page' : ''}
                    >
                      {/* Rank */}
                      <td className="text-center tabular-nums text-[13px] font-medium text-ink-3">
                        #{rank}
                      </td>

                      {/* Facility */}
                      <td>
                        <button
                          onClick={() => {
                            setSelectedBuildingId(item.building.id);
                            setCurrentPage('buildings');
                          }}
                          className="font-medium text-ink hover:text-water text-left cursor-pointer"
                        >
                          {item.building.name}
                        </button>
                        <p className="text-[13px] text-ink-3 tabular-nums mt-0.5">
                          {item.building.id} • {item.building.zone} • {item.building.category}
                        </p>
                      </td>

                      {/* Priority Score */}
                      <td>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              setSelectedBreakdown({
                                buildingName: item.building.name,
                                buildingId: item.building.id,
                                breakdown: item.breakdown,
                                priorityScore: item.score,
                              })
                            }
                            className={`tabular-nums text-[13px] font-medium hover:underline flex items-center gap-1 ${
                              item.score >= 80
                                ? 'text-wet'
                                : item.score >= 60
                                ? 'text-amber'
                                : 'text-ok'
                            }`}
                            title="Audit calculation breakdown"
                          >
                            <span>{item.score}</span>
                            <Calculator className="w-3 h-3 text-ink-3" />
                          </button>

                          <span
                            className={`text-[13px] tabular-nums px-1.5 py-0.2 rounded-md border ${
                              item.tier === 'Critical'
                                ? 'bg-wet-tint text-wet border-wet-tint'
                                : item.tier === 'High'
                                ? 'bg-amber-tint text-amber border-amber-tint'
                                : item.tier === 'Medium'
                                ? 'bg-water-tint text-water border-water-tint'
                                : 'bg-page text-ink-3 border-line'
                            }`}
                          >
                            {item.tier}
                          </span>
                        </div>
                      </td>

                      {/* Est. Excess Flow */}
                      <td className="tabular-nums text-[13px]">
                        {item.potentialExcessDaily > 0 ? (
                          <div>
                            <span className="font-medium text-amber">
                              +{Math.round(item.potentialExcessDaily).toLocaleString()} L/day
                            </span>
                            <p className="text-[13px] text-ink-3">
                              ≈ RM {((item.potentialExcessDaily / 1000) * settings.waterTariffRMPerM3).toFixed(2)}/day
                            </p>
                          </div>
                        ) : (
                          <span className="text-ink-3">Normal</span>
                        )}
                      </td>

                      {/* Primary Reason & Action */}
                      <td className="max-w-xs text-[13px]">
                        <p className="font-medium text-ink line-clamp-1">
                          {item.urgencyReason}
                        </p>
                        <p className="text-[13px] text-ink-3 line-clamp-1 mt-0.5">
                          {item.recommendedAction}
                        </p>
                      </td>

                      {/* Assigned Inspector */}
                      <td className="text-[13px] text-ink">
                        {item.assignedInspector}
                      </td>

                      {/* Status */}
                      <td>
                        <span
                          className={`px-1.5 py-0.2 rounded-md text-[13px] tabular-nums border ${
                            item.status === 'Verified'
                              ? 'bg-water-tint text-ok border-water-tint'
                              : item.status.includes('Repair')
                              ? 'bg-water-tint text-water border-water-tint'
                              : item.status === 'Inspecting'
                              ? 'bg-amber-tint text-amber border-amber-tint'
                              : item.status === 'Assigned' || item.status === 'Open'
                              ? 'bg-wet-tint text-wet border-wet-tint'
                              : 'bg-page text-ink-3 border-line'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      {/* Breakdown Action */}
                      <td className="text-right">
                        <button
                          onClick={() =>
                            setSelectedBreakdown({
                              buildingName: item.building.name,
                              buildingId: item.building.id,
                              breakdown: item.breakdown,
                              priorityScore: item.score,
                            })
                          }
                          className="px-2.5 py-1 text-ink-3 hover:text-ink bg-white hover:bg-page rounded-md border border-line text-[13px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          title="Audit Score Breakdown"
                        >
                          <Calculator className="w-3.5 h-3.5 text-water" />
                          <span>See score</span>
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

      {/* Score Breakdown Modal */}
      {selectedBreakdown && (
        <ScoreBreakdownModal
          isOpen={!!selectedBreakdown}
          onClose={() => setSelectedBreakdown(null)}
          buildingName={selectedBreakdown.buildingName}
          buildingId={selectedBreakdown.buildingId}
          breakdown={selectedBreakdown.breakdown}
          priorityScore={selectedBreakdown.priorityScore}
        />
      )}
    </div>
  );
};
