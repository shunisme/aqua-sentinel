import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Building } from '../../types';
import {
  X,
  Building2,
  Activity,
  AlertTriangle,
  ClipboardList,
  Wrench,
  TrendingDown,
  Gauge,
  Calendar,
  Layers,
  MapPin,
  Clock,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface BuildingDetailModalProps {
  building: Building | null;
  onClose: () => void;
  onOpenCreateInspection: (buildingId: string) => void;
  onEditBuilding: (building: Building) => void;
}

export const BuildingDetailModal: React.FC<BuildingDetailModalProps> = ({
  building,
  onClose,
  onOpenCreateInspection,
  onEditBuilding,
}) => {
  const { readings, alerts, inspections, settings, setSelectedAlertId, setCurrentPage } = useApp();

  if (!building) return null;

  // Filter building readings (last 48 hours for detail view)
  const buildingReadings = useMemo(() => {
    return readings
      .filter((r) => r.buildingId === building.id)
      .slice(-48)
      .map((r) => ({
        time: r.timestamp.slice(11, 16), // HH:mm
        date: r.timestamp.slice(5, 10),
        actual: r.consumptionLitres,
        expected: r.expectedLitres,
        excess: Math.max(0, r.consumptionLitres - r.expectedLitres),
        isAnomalous: r.isAnomalous,
      }));
  }, [readings, building.id]);

  const buildingAlerts = alerts.filter((a) => a.buildingId === building.id);
  const buildingInspections = inspections.filter((i) => i.buildingId === building.id);

  const potentialExcessDaily = Math.max(
    0,
    building.currentDailyLitres - building.expectedDailyLitres
  );

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-4xl rounded-lg shadow-xl border border-line overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-ink text-white flex items-start justify-between border-b border-ink">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-md bg-ink border border-water flex items-center justify-center text-water mt-0.5">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[13px] tabular-nums font-medium px-2 py-0.5 rounded-md bg-ink text-water border border-water">
                  {building.id}
                </span>
                <span className="text-[13px] px-2 py-0.5 rounded-md bg-ink text-white/80">
                  {building.category === 'Hostel' ? 'Residential' : building.category}
                </span>
                <span
                  className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                    building.anomalyStatus === 'Suspected Leak'
                      ? 'bg-wet text-white'
                      : building.anomalyStatus === 'High Flow'
                      ? 'bg-amber text-white'
                      : 'bg-ok text-white'
                  }`}
                >
                  {building.anomalyStatus}
                </span>
              </div>
              <h2 className="text-lg font-medium text-white mt-1">{building.name}</h2>
              <p className="text-[13px] text-ink-3 flex items-center gap-2 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-water" />
                <span>{building.zone}</span>
                <span>•</span>
                <Gauge className="w-3.5 h-3.5 text-water" />
                <span className="tabular-nums">Meter: {building.meterId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onEditBuilding(building)}
              className="px-3 py-1.5 bg-ink hover:bg-water text-white rounded-md text-[13px] font-medium transition-colors cursor-pointer"
            >
              Edit
            </button>
            <button
              onClick={onClose}
              className="p-1 text-ink-3 hover:text-white rounded-md hover:bg-ink-2 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Key Metrics Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-md bg-page border border-line">
              <span className="text-[13px] text-ink-3 font-medium block">Used per day</span>
              <p className="text-base font-medium tabular-nums text-ink mt-0.5">
                {Math.round(building.currentDailyLitres).toLocaleString()} L/day
              </p>
              <span className="text-[13px] text-ink-3 tabular-nums">
                Baseline: {Math.round(building.expectedDailyLitres).toLocaleString()} L
              </span>
            </div>

            <div className="p-3 rounded-md bg-page border border-line">
              <span className="text-[13px] text-ink-3 font-medium block">Extra water</span>
              <p
                className={`text-base font-medium tabular-nums mt-0.5 ${
                  potentialExcessDaily > 0 ? 'text-wet' : 'text-ok'
                }`}
              >
                {potentialExcessDaily > 0
                  ? `+${Math.round(potentialExcessDaily).toLocaleString()} L`
                  : '0 L (Nominal)'}
              </p>
              <span className="text-[13px] text-ink-3 tabular-nums">
                Est. ~RM {((potentialExcessDaily / 1000) * settings.waterTariffRMPerM3).toFixed(2)}/day
              </span>
            </div>

            <div className="p-3 rounded-md bg-page border border-line">
              <span className="text-[13px] text-ink-3 font-medium block">Urgency</span>
              <p
                className={`text-base font-medium tabular-nums mt-0.5 ${
                  building.priorityScore >= 80
                    ? 'text-wet'
                    : building.priorityScore >= 60
                    ? 'text-amber'
                    : 'text-ok'
                }`}
              >
                {building.priorityScore} / 100
              </p>
              <span className="text-[13px] text-ink-3">
                Status: {building.inspectionStatus}
              </span>
            </div>

            <div className="p-3 rounded-md bg-page border border-line">
              <span className="text-[13px] text-ink-3 font-medium block">Open alerts</span>
              <p className="text-base font-medium tabular-nums text-ink mt-0.5">
                {buildingAlerts.filter((a) => a.status !== 'Resolved').length}{' '}
                <span className="text-[13px] font-normal text-ink-3">unresolved</span>
              </p>
              <span className="text-[13px] text-ink-3">
                {buildingAlerts.length} lifetime recorded
              </span>
            </div>
          </div>

          {/* Telemetry Chart */}
          <div className="p-4 rounded-md border border-line bg-white">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-[13px] font-medium text-ink">
                  Last 48 hours
                </h3>
                <p className="text-[13px] text-ink-3">
                  Measured flow against normal, litres per hour
                </p>
              </div>
              <div className="flex items-center gap-3 text-[13px]">
                <span className="flex items-center gap-1.5 text-water font-medium">
                  <span className="w-2.5 h-2.5 rounded-sm bg-water" />
                  Measured
                </span>
                <span className="flex items-center gap-1.5 text-ink-3">
                  <span className="w-2.5 h-0.5 bg-ink-3" />
                  Normal
                </span>
              </div>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={buildingReadings} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DDE1E2" />
                  <XAxis dataKey="time" stroke="#626C71" fontSize={10} tickLine={false} />
                  <YAxis stroke="#626C71" fontSize={10} tickLine={false} />
                  <Tooltip
                    formatter={(val: any) => [`${Math.round(Number(val) || 0)} L/hr`, '']}
                    contentStyle={{
                      backgroundColor: '#14191B',
                      border: '1px solid #0B6B8F',
                      borderRadius: '6px',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="expected"
                    stroke="#626C71"
                    strokeWidth={1.5}
                    fill="#F3F5F5"
                    strokeDasharray="3 3"
                    name="Expected Baseline"
                  />
                  <Area
                    type="monotone"
                    dataKey="actual"
                    stroke="#0B6B8F"
                    strokeWidth={2}
                    fill="#E1EEF3"
                    fillOpacity={0.6}
                    name="Actual Flow"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Active Alerts List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[13px] font-medium text-ink flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber" />
                <span>Detection Alerts ({buildingAlerts.length})</span>
              </h3>
            </div>

            {buildingAlerts.length === 0 ? (
              <div className="p-4 text-center text-[13px] text-ink-3 border border-dashed border-line rounded-md bg-page">
                No alerts for this building
              </div>
            ) : (
              <div className="space-y-2">
                {buildingAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="p-3 rounded-md border border-line bg-page flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                            alert.severity === 'Critical'
                              ? 'bg-wet-tint text-wet border border-wet-tint'
                              : alert.severity === 'High'
                              ? 'bg-amber-tint text-amber border border-amber-tint'
                              : 'bg-water-tint text-ok border border-water-tint'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-[13px] font-medium text-ink">
                          {alert.ruleName}
                        </span>
                        <span className="text-[13px] text-ink-3 tabular-nums">
                          {alert.id}
                        </span>
                      </div>
                      <p className="text-[13px] text-ink-3 mt-0.5">{alert.explanation}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                          alert.status === 'Resolved'
                            ? 'bg-water-tint text-ok border border-water-tint'
                            : alert.status === 'False Positive'
                            ? 'bg-page text-ink-3 border border-line'
                            : 'bg-amber-tint text-amber border border-amber-tint'
                        }`}
                      >
                        {alert.status}
                      </span>
                      <button
                        onClick={() => {
                          setSelectedAlertId(alert.id);
                          setCurrentPage('alerts');
                          onClose();
                        }}
                        className="px-2.5 py-1 text-[13px] font-medium bg-white border border-line rounded-md hover:bg-page transition-colors cursor-pointer text-ink"
                      >
                        View alert
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Associated Inspection Tickets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[13px] font-medium text-ink flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-water" />
                <span>Inspection & Repair History ({buildingInspections.length})</span>
              </h3>
              <button
                onClick={() => onOpenCreateInspection(building.id)}
                className="text-[13px] font-medium text-ink hover:text-water flex items-center gap-1 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Dispatch inspection</span>
              </button>
            </div>

            {buildingInspections.length === 0 ? (
              <div className="p-4 text-center text-[13px] text-ink-3 border border-dashed border-line rounded-md bg-page">
                No inspections for this building yet
              </div>
            ) : (
              <div className="space-y-2">
                {buildingInspections.map((ins) => (
                  <div
                    key={ins.id}
                    className="p-3 rounded-md border border-line bg-page space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-[13px] font-medium text-ink">
                          {ins.id}
                        </span>
                        <span className="text-[13px] text-ink-3">
                          Technician: {ins.assignedInspector}
                        </span>
                      </div>
                      <span
                        className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                          ins.status === 'Verified'
                            ? 'bg-water-tint text-ok border border-water-tint'
                            : ins.status.includes('Repair')
                            ? 'bg-amber-tint text-amber border border-amber-tint'
                            : 'bg-white text-ink border border-line'
                        }`}
                      >
                        {ins.status}
                      </span>
                    </div>

                    <p className="text-[13px] text-ink">{ins.urgencyReason}</p>

                    {ins.findings && (
                      <div className="p-2 bg-white rounded-md border border-line text-[13px]">
                        <span className="font-medium text-ink">Findings: </span>
                        <span className="text-ink-3">{ins.findings.causeSuspected}</span>
                        <span className="text-ink tabular-nums ml-2">
                          (Leak Confirmed: {ins.findings.leakConfirmed})
                        </span>
                      </div>
                    )}

                    {ins.repair && (
                      <div className="p-2 bg-water-tint rounded-md border border-water-tint text-[13px] text-ink">
                        <span className="font-medium">Repair Executed: </span>
                        <span>{ins.repair.repairDescription}</span>
                        <span className="tabular-nums font-medium ml-2">
                          (Cost: RM {ins.repair.costRM})
                        </span>
                      </div>
                    )}

                    {ins.verification && (
                      <div className="p-2 bg-water-tint rounded-md border border-water-tint text-[13px] text-ink font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-ok flex-shrink-0" />
                        <span>
                          Checked with the meter: {ins.verification.reductionPercent}% less water ({ins.verification.dailySavedLitres} L/day saved).
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-page border-t border-line flex items-center justify-between">
          <span className="text-[13px] text-ink-3 tabular-nums">
            Meter {building.meterId}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenCreateInspection(building.id)}
              className="px-3.5 py-1.5 bg-ink hover:bg-ink-2 text-white text-[13px] font-medium rounded-md transition-colors cursor-pointer"
            >
              Dispatch inspection
            </button>
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 bg-white hover:bg-page text-ink border border-line text-[13px] font-medium rounded-md transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
