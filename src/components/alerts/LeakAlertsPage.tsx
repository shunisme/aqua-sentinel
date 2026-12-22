import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { AnomalyAlert, AlertSeverity } from '../../types';
import { AlertDetailModal } from './AlertDetailModal';
import {
  Search,
  ArrowUpDown,
  Building2,
} from 'lucide-react';

interface LeakAlertsPageProps {
  onOpenCreateInspection: (buildingId: string, alertId?: string) => void;
}

export const LeakAlertsPage: React.FC<LeakAlertsPageProps> = ({ onOpenCreateInspection }) => {
  const {
    alerts,
    selectedAlertId,
    setSelectedAlertId,
    acknowledgeAlert,
    settings,
    currentUser,
    buildings,
  } = useApp();

  const isResident = currentUser.role === 'resident';
  const residentBuildingId = currentUser.assignedBuildingId || 'BLD-102';
  const residentBuilding = buildings.find((b) => b.id === residentBuildingId);

  // Scoped alerts base: if resident, filter strictly to own house
  const baseAlerts = useMemo(() => {
    return isResident
      ? alerts.filter((a) => a.buildingId === residentBuildingId)
      : alerts;
  }, [alerts, isResident, residentBuildingId]);

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ruleFilter, setRuleFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'excess' | 'date' | 'severity'>('excess');
  const [sortAsc, setSortAsc] = useState(false);

  const [detailAlert, setDetailAlert] = useState<AnomalyAlert | null>(null);

  // Sync if selectedAlertId is set
  React.useEffect(() => {
    if (selectedAlertId) {
      const a = baseAlerts.find((x) => x.id === selectedAlertId);
      if (a) setDetailAlert(a);
    }
  }, [selectedAlertId, baseAlerts]);

  // Filter & Sort
  const filteredAlerts = useMemo(() => {
    return baseAlerts
      .filter((a) => {
        const matchesSearch =
          a.buildingName.toLowerCase().includes(search.toLowerCase()) ||
          a.id.toLowerCase().includes(search.toLowerCase()) ||
          a.ruleName.toLowerCase().includes(search.toLowerCase());

        const matchesSeverity =
          severityFilter === 'ALL' || a.severity === severityFilter;

        const matchesStatus =
          statusFilter === 'ALL' || a.status === statusFilter;

        const matchesRule =
          ruleFilter === 'ALL' || a.rule === ruleFilter;

        return matchesSearch && matchesSeverity && matchesStatus && matchesRule;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'excess') {
          cmp = a.estimatedExcessLitres - b.estimatedExcessLitres;
        } else if (sortBy === 'date') {
          cmp = new Date(a.detectedAt).getTime() - new Date(b.detectedAt).getTime();
        } else if (sortBy === 'severity') {
          const rank: Record<AlertSeverity, number> = {
            Critical: 4,
            High: 3,
            Medium: 2,
            Low: 1,
          };
          cmp = rank[a.severity] - rank[b.severity];
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [baseAlerts, search, severityFilter, statusFilter, ruleFilter, sortBy, sortAsc]);

  const activeCount = baseAlerts.filter(
    (a) => a.status !== 'Resolved' && a.status !== 'False Positive'
  ).length;

  return (
    <div className="space-y-6">
      {/* Resident House Context Banner */}
      {isResident && (
        <div className="bg-white border border-line rounded-md p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-water-tint text-ink flex items-center justify-center border border-water-tint">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[13px] font-medium text-ink">
                My Residence: {residentBuilding?.name || 'Hostel Block C'}
              </p>
              <p className="text-[13px] text-ink-3">
                Alerts from meter {residentBuilding?.meterId || 'MTR-102'}.
              </p>
            </div>
          </div>
          <span className="text-[13px] tabular-nums px-2 py-0.5 rounded-md bg-water-tint text-ink border border-water-tint">
            {activeCount} Active Alert{activeCount !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Controls Bar */}
      <div className="bg-white p-3.5 rounded-md border border-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search alerts by ID, facility, or rule..."
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-page border border-line rounded-md outline-none focus:border-water focus:bg-white text-ink placeholder:text-ink-3"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {/* Severity Filter */}
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="bg-white border border-line px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink outline-none cursor-pointer"
            >
              <option value="ALL">Any severity</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-line px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink outline-none cursor-pointer"
            >
              <option value="ALL">Any status</option>
              <option value="New">New</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="Under Investigation">Under Investigation</option>
              <option value="Inspection Created">Inspection Created</option>
              <option value="Resolved">Resolved</option>
            </select>

            {/* Sort */}
            <div className="flex items-center gap-1.5 bg-page px-2.5 py-1.5 rounded-md border border-line text-[13px]">
              <ArrowUpDown className="w-3.5 h-3.5 text-ink-3" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent font-medium text-ink outline-none cursor-pointer"
              >
                <option value="excess">Most water lost</option>
                <option value="date">Newest</option>
                <option value="severity">Most severe</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white rounded-md border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="enterprise-table min-w-[920px]">
            <thead>
              <tr>
                <th>Building</th>
                <th>What was noticed</th>
                <th>Severity</th>
                <th>Flow</th>
                <th>Extra water</th>
                <th>Duration</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-ink-3 text-[13px]">
                    No alerts match these filters
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((a) => (
                  <tr
                    key={a.id}
                    className="hover:bg-page transition-colors cursor-pointer"
                    onClick={() => {
                      setSelectedAlertId(a.id);
                      setDetailAlert(a);
                    }}
                  >
                    <td>
                      <div>
                        <p className="font-medium text-ink hover:text-water transition-colors">
                          {a.buildingName}
                        </p>
                        <p className="text-[13px] text-ink-3 tabular-nums mt-0.5">
                          {a.id} • {a.detectedAt.slice(0, 10)}
                        </p>
                      </div>
                    </td>

                    <td className="text-[13px] text-ink">
                      {a.ruleName}
                    </td>

                    <td>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[13px] tabular-nums px-1.5 py-0.2 rounded-md border ${
                            a.severity === 'Critical'
                              ? 'bg-wet-tint text-wet border-wet-tint'
                              : a.severity === 'High'
                              ? 'bg-amber-tint text-amber border-amber-tint'
                              : a.severity === 'Medium'
                              ? 'bg-water-tint text-water border-water-tint'
                              : 'bg-page text-ink-3 border-line'
                          }`}
                        >
                          {a.severity}
                        </span>
                        <span className="text-[13px] text-ink-3 tabular-nums">
                          ({a.evidenceStrength})
                        </span>
                      </div>
                    </td>

                    <td className="tabular-nums text-[13px]">
                      <p className="font-medium text-ink">
                        {Math.round(a.actualLitres).toLocaleString()} L/hr
                      </p>
                      <p className="text-[13px] text-ink-3">
                        Baseline: {Math.round(a.expectedLitres).toLocaleString()} L/hr
                      </p>
                    </td>

                    <td className="tabular-nums text-[13px]">
                      <p className="font-medium text-amber">
                        +{Math.round(a.estimatedExcessLitres).toLocaleString()} L
                      </p>
                      <p className="text-[13px] text-ink-3">
                        ≈ RM {((a.estimatedExcessLitres / 1000) * settings.waterTariffRMPerM3).toFixed(2)}
                      </p>
                    </td>

                    <td className="tabular-nums text-[13px] text-ink">
                      {a.durationHours} hr{a.durationHours > 1 ? 's' : ''}
                    </td>

                    <td>
                      <span
                        className={`px-1.5 py-0.2 rounded-md text-[13px] tabular-nums border ${
                          a.status === 'Resolved'
                            ? 'bg-water-tint text-ok border-water-tint'
                            : a.status === 'False Positive'
                            ? 'bg-page text-ink-3 border-line'
                            : a.status === 'Acknowledged'
                            ? 'bg-water-tint text-water border-water-tint'
                            : a.status === 'Under Investigation' || a.status === 'Inspection Created'
                            ? 'bg-amber-tint text-amber border-amber-tint'
                            : 'bg-wet-tint text-wet border-wet-tint'
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>

                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {a.status === 'New' && (
                          <button
                            onClick={() => acknowledgeAlert(a.id)}
                            className="px-2.5 py-1 text-white bg-ink hover:bg-ink-2 font-medium rounded-md text-[13px] transition-colors cursor-pointer"
                          >
                            Ack
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedAlertId(a.id);
                            setDetailAlert(a);
                          }}
                          className="px-2.5 py-1 text-ink bg-white hover:bg-page font-medium rounded-md text-[13px] transition-colors border border-line cursor-pointer"
                        >
                          Audit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alert Detail Modal */}
      <AlertDetailModal
        alert={detailAlert}
        onClose={() => {
          setDetailAlert(null);
          setSelectedAlertId(null);
        }}
        onOpenCreateInspection={onOpenCreateInspection}
      />
    </div>
  );
};
