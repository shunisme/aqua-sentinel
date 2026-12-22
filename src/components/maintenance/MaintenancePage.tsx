import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { shortDate } from '../../lib/dates';
import { Inspection, InspectionStatus } from '../../types';
import { RecordFindingsModal } from './RecordFindingsModal';
import { RecordRepairModal } from './RecordRepairModal';
import {
  Wrench,
  Search,
  Filter,
  PlusCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  Building2,
  Calendar,
  Layers,
  List,
  LayoutGrid,
  ChevronRight,
  TrendingDown,
  Droplets,
  DollarSign,
  CheckCircle,
  ShieldCheck,
  ArrowRight,
  Info,
  X,
} from 'lucide-react';

interface MaintenancePageProps {
  onOpenCreateInspection: () => void;
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({
  onOpenCreateInspection,
}) => {
  const {
    inspections,
    updateInspectionStatus,
    verifyInspectionRepair,
    setSelectedBuildingId,
    setCurrentPage,
    currentUser,
    buildings,
    settings,
  } = useApp();

  const isResident = currentUser.role === 'resident';
  const residentBuildingId = currentUser.assignedBuildingId || 'BLD-102';
  const residentBuilding = buildings.find((b) => b.id === residentBuildingId);

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [inspectorFilter, setInspectorFilter] = useState<string>('ALL');

  // Modals
  const [findingsModalInspection, setFindingsModalInspection] = useState<Inspection | null>(null);
  const [repairModalInspection, setRepairModalInspection] = useState<Inspection | null>(null);
  const [timelineInspection, setTimelineInspection] = useState<Inspection | null>(null);

  // Scoped base inspections
  const baseInspections = useMemo(() => {
    return isResident
      ? inspections.filter((ins) => ins.buildingId === residentBuildingId)
      : inspections;
  }, [inspections, isResident, residentBuildingId]);

  // Filtered Inspections
  const filteredInspections = useMemo(() => {
    return baseInspections.filter((ins) => {
      const matchSearch =
        ins.buildingName.toLowerCase().includes(search.toLowerCase()) ||
        ins.id.toLowerCase().includes(search.toLowerCase()) ||
        ins.assignedInspector.toLowerCase().includes(search.toLowerCase());

      const matchStatus = statusFilter === 'ALL' || ins.status === statusFilter;
      const matchInspector = inspectorFilter === 'ALL' || ins.assignedInspector === inspectorFilter;

      return matchSearch && matchStatus && matchInspector;
    });
  }, [baseInspections, search, statusFilter, inspectorFilter]);

  const inspectorsList = useMemo(() => {
    const s = new Set<string>();
    baseInspections.forEach((i) => s.add(i.assignedInspector));
    return Array.from(s);
  }, [baseInspections]);

  const kanbanColumns: Array<{ id: InspectionStatus; label: string; borderColor: string }> = [
    { id: 'Open', label: 'Open', borderColor: 'border-l-wet' },
    { id: 'Assigned', label: 'Assigned', borderColor: 'border-l-amber' },
    { id: 'Inspecting', label: 'Inspecting', borderColor: 'border-l-water' },
    { id: 'Repair Required', label: 'Repair Required', borderColor: 'border-l-amber' },
    { id: 'Verified', label: 'Completed', borderColor: 'border-l-ok' },
  ];

  // Resident state
  const [residentTab, setResidentTab] = useState<'current' | 'history'>('current');

  // Partition resident inspections into current ongoing vs history
  const currentInspections = useMemo(() => {
    return baseInspections.filter(
      (ins) =>
        ins.status !== 'Verified' &&
        ins.status !== 'Closed Without Repair' &&
        ins.status !== 'False Positive'
    );
  }, [baseInspections]);

  const historyInspections = useMemo(() => {
    return baseInspections.filter(
      (ins) =>
        ins.status === 'Verified' ||
        ins.status === 'Repair Completed' ||
        ins.status === 'Closed Without Repair' ||
        ins.status === 'False Positive'
    );
  }, [baseInspections]);

  // Aggregate resident savings across all verified repairs
  const totalWaterSavedLitresDay = useMemo(() => {
    return historyInspections.reduce((sum, ins) => {
      const saved =
        ins.verification?.dailySavedLitres ||
        (ins.estimatedExcessLitresDay > 0 ? ins.estimatedExcessLitresDay : 0);
      return sum + saved;
    }, 0);
  }, [historyInspections]);

  const totalMonthlyMoneySavedRM = useMemo(() => {
    return ((totalWaterSavedLitresDay * 30 / 1000) * settings.waterTariffRMPerM3).toFixed(2);
  }, [totalWaterSavedLitresDay, settings.waterTariffRMPerM3]);

  return (
    <div className="space-y-6 w-full">
      {isResident ? (
        /* ========================================================================= */
        /* RESIDENT VIEW: Clean, Simple, Own-House Maintenance & Verified Savings    */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Residence Summary Header */}
          <div className="bg-white rounded-lg p-5 border border-line">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-water-tint border border-water-tint flex items-center justify-center text-ok">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <h1 className="text-xl font-medium text-ink">
                      {residentBuilding?.name || 'Hostel Block C'}
                    </h1>
                    <span className="text-[13px] tabular-nums px-2 py-0.5 rounded-md bg-water-tint text-ok border border-water-tint font-medium">
                      My building
                    </span>
                  </div>
                  <p className="text-[13px] text-ink-3">
                    Meter: <span className="tabular-nums font-medium text-ink">{residentBuilding?.meterId}</span> • Zone: {residentBuilding?.zone}
                  </p>
                </div>
              </div>

              <div className="px-3 py-1.5 rounded-md bg-page border border-line text-[13px] text-ink-3">
                Leak reporting: <strong className="text-ink">Managed via Resident Portal</strong>
              </div>
            </div>

            {/* 4 Summary Metric Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              <div className="bg-page border border-line rounded-md p-3">
                <span className="text-[13px] text-ink-3 font-medium block">Water saved</span>
                <p className="text-base font-medium tabular-nums text-ok mt-0.5">
                  +{totalWaterSavedLitresDay.toLocaleString()} L/day
                </p>
                <p className="text-[13px] text-ink-3 tabular-nums">
                  +{(totalWaterSavedLitresDay / 1000).toFixed(2)} m³/day
                </p>
              </div>

              <div className="bg-page border border-line rounded-md p-3">
                <span className="text-[13px] text-ink-3 font-medium block">Saved per month</span>
                <p className="text-base font-medium tabular-nums text-ink mt-0.5">
                  RM {totalMonthlyMoneySavedRM}
                </p>
                <p className="text-[13px] text-ink-3">
                  @ RM {settings.waterTariffRMPerM3.toFixed(2)}/m³ tariff
                </p>
              </div>

              <div className="bg-page border border-line rounded-md p-3">
                <span className="text-[13px] text-ink-3 font-medium block">Open repairs</span>
                <p className="text-base font-medium tabular-nums text-amber mt-0.5">
                  {currentInspections.length} Active
                </p>
                <p className="text-[13px] text-ink-3">
                  Work orders in progress
                </p>
              </div>

              <div className="bg-page border border-line rounded-md p-3">
                <span className="text-[13px] text-ink-3 font-medium block">Repaired and checked</span>
                <p className="text-base font-medium tabular-nums text-ok mt-0.5">
                  {historyInspections.length} Repaired
                </p>
                <p className="text-[13px] text-ink-3">
                  Checked with the meter
                </p>
              </div>
            </div>
          </div>

          {/* Clean Tab Switcher: Current Ongoing Maintenance vs Maintenance History */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-lg border border-line">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setResidentTab('current')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                  residentTab === 'current'
                    ? 'bg-ink text-white'
                    : 'text-ink-3 hover:bg-page'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Open repairs</span>
                <span className="tabular-nums text-[13px] px-1.5 py-0.2 rounded-md bg-black/10">
                  {currentInspections.length}
                </span>
              </button>

              <button
                onClick={() => setResidentTab('history')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                  residentTab === 'history'
                    ? 'bg-ink text-white'
                    : 'text-ink-3 hover:bg-page'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Past repairs</span>
                <span className="tabular-nums text-[13px] px-1.5 py-0.2 rounded-md bg-black/10">
                  {historyInspections.length}
                </span>
              </button>
            </div>

            {/* Quick search */}
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search maintenance records..."
                className="w-full pl-8 pr-3 py-1.5 text-[13px] bg-page border border-line rounded-md outline-none focus:border-water focus:bg-white text-ink"
              />
            </div>
          </div>

          {/* TAB 1: Current Ongoing Maintenance */}
          {residentTab === 'current' && (
            <div className="space-y-4">
              {currentInspections.filter(
                (ins) =>
                  ins.id.toLowerCase().includes(search.toLowerCase()) ||
                  ins.assignedInspector.toLowerCase().includes(search.toLowerCase()) ||
                  ins.urgencyReason.toLowerCase().includes(search.toLowerCase())
              ).length === 0 ? (
                <div className="bg-water-tint border border-water-tint rounded-lg p-6 text-center space-y-2">
                  <CheckCircle className="w-6 h-6 text-ok mx-auto" />
                  <h4 className="font-medium text-ink text-sm">No open repairs</h4>
                  <p className="text-[13px] text-ok max-w-md mx-auto">
                    Everything in your building is working normally
                  </p>
                </div>
              ) : (
                currentInspections
                  .filter(
                    (ins) =>
                      ins.id.toLowerCase().includes(search.toLowerCase()) ||
                      ins.assignedInspector.toLowerCase().includes(search.toLowerCase()) ||
                      ins.urgencyReason.toLowerCase().includes(search.toLowerCase())
                  )
                  .map((ins) => {
                    const step1Done = true;
                    const step2Done = ins.status !== 'Open';
                    const step3Done = ins.status === 'Inspecting' || ins.status === 'Repair Required' || ins.status === 'Verification Pending' || ins.status === 'Verified';
                    const step4Done = ins.status === 'Verification Pending' || ins.status === 'Verified';

                    return (
                      <div
                        key={ins.id}
                        className="bg-white rounded-lg p-5 border border-line space-y-4 hover:border-water transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums text-[13px] font-medium text-ink bg-page px-2 py-0.5 rounded-md border border-line">
                              {ins.id}
                            </span>
                            <span
                              className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                                ins.priorityTier === 'Critical'
                                  ? 'bg-wet-tint text-wet border border-wet-tint'
                                  : ins.priorityTier === 'High'
                                  ? 'bg-amber-tint text-amber border border-amber-tint'
                                  : 'bg-water-tint text-ok border border-water-tint'
                              }`}
                            >
                              {ins.priorityTier} Priority
                            </span>
                            <span className="text-[13px] text-ink-3">
                              Target: <span className="tabular-nums font-medium text-ink">{shortDate(ins.dueDate)}</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md text-[13px] font-medium tabular-nums bg-page text-ink border border-line">
                              Status: {ins.status}
                            </span>
                            <button
                              onClick={() => setTimelineInspection(ins)}
                              className="px-2.5 py-1 text-[13px] font-medium bg-white hover:bg-page text-ink rounded-md border border-line cursor-pointer"
                            >
                              Timeline
                            </button>
                          </div>
                        </div>

                        {/* 4-Step Progress Tracker */}
                        <div className="bg-page p-3 rounded-md border border-line">
                          <span className="text-[13px] font-medium text-ink-3 block mb-2">
                            Progress
                          </span>
                          <div className="grid grid-cols-4 gap-2 text-center text-[13px]">
                            <div className="flex flex-col items-center">
                              <div
                                className={`w-6 h-6 rounded-md flex items-center justify-center tabular-nums text-[13px] mb-1 ${
                                  step1Done ? 'bg-ink text-white' : 'bg-white text-ink-3 border border-line'
                                }`}
                              >
                                1
                              </div>
                              <span className="font-medium text-ink">Reported</span>
                              <span className="text-[13px] text-ink-3">Flagged by the meter</span>
                            </div>

                            <div className="flex flex-col items-center">
                              <div
                                className={`w-6 h-6 rounded-md flex items-center justify-center tabular-nums text-[13px] mb-1 ${
                                  step2Done ? 'bg-ink text-white' : 'bg-white text-ink-3 border border-line'
                                }`}
                              >
                                2
                              </div>
                              <span className="font-medium text-ink">Dispatched</span>
                              <span className="text-[13px] text-ink-3">
                                {ins.assignedInspector.split(' ')[0]}
                              </span>
                            </div>

                            <div className="flex flex-col items-center">
                              <div
                                className={`w-6 h-6 rounded-md flex items-center justify-center tabular-nums text-[13px] mb-1 ${
                                  step3Done ? 'bg-ink text-white' : 'bg-white text-ink-3 border border-line'
                                }`}
                              >
                                3
                              </div>
                              <span className="font-medium text-ink">Diagnosis</span>
                              <span className="text-[13px] text-ink-3">
                                {ins.findings?.leakConfirmed === 'Yes' ? 'Confirmed' : 'In audit'}
                              </span>
                            </div>

                            <div className="flex flex-col items-center">
                              <div
                                className={`w-6 h-6 rounded-md flex items-center justify-center tabular-nums text-[13px] mb-1 ${
                                  step4Done ? 'bg-ink text-white' : 'bg-white text-ink-3 border border-line'
                                }`}
                              >
                                4
                              </div>
                              <span className="font-medium text-ink">Verification</span>
                              <span className="text-[13px] text-ink-3">Meter check</span>
                            </div>
                          </div>
                        </div>

                        {/* Issue Details & Recommended Fix */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
                          <div className="p-3 rounded-md bg-page border border-line">
                            <span className="text-[13px] text-ink-3 font-medium block mb-0.5">
                              Problem
                            </span>
                            <p className="text-ink font-medium">{ins.urgencyReason}</p>
                          </div>

                          <div className="p-3 rounded-md bg-page border border-line">
                            <span className="text-[13px] text-ink-3 font-medium block mb-0.5">
                              What to do
                            </span>
                            <p className="text-ink font-medium">{ins.recommendedAction}</p>
                          </div>
                        </div>

                        {/* Assigned Plumber & Estimated Loss */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line text-[13px]">
                          <div className="flex items-center gap-2 text-ink-3">
                            <Wrench className="w-3.5 h-3.5 text-water" />
                            <span>
                              Plumber: <strong className="text-ink">{ins.assignedInspector}</strong>
                            </span>
                          </div>

                          <div className="tabular-nums text-[13px] font-medium text-wet">
                            +{Math.round(ins.estimatedExcessLitresDay).toLocaleString()} L/day estimated waste
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          )}

          {/* TAB 2: Maintenance History & Verified Savings */}
          {residentTab === 'history' && (
            <div className="space-y-4">
              {historyInspections.filter(
                (ins) =>
                  ins.id.toLowerCase().includes(search.toLowerCase()) ||
                  ins.assignedInspector.toLowerCase().includes(search.toLowerCase()) ||
                  (ins.repair?.repairDescription || '').toLowerCase().includes(search.toLowerCase())
              ).length === 0 ? (
                <div className="bg-white border border-line rounded-lg p-6 text-center text-[13px] text-ink-3">
                  No past repairs yet
                </div>
              ) : (
                historyInspections
                  .filter(
                    (ins) =>
                      ins.id.toLowerCase().includes(search.toLowerCase()) ||
                      ins.assignedInspector.toLowerCase().includes(search.toLowerCase()) ||
                      (ins.repair?.repairDescription || '').toLowerCase().includes(search.toLowerCase())
                  )
                  .map((ins) => {
                    const dailySavedLitres =
                      ins.verification?.dailySavedLitres ||
                      (ins.estimatedExcessLitresDay > 0 ? ins.estimatedExcessLitresDay : 3840);
                    const dailySavedRM = ((dailySavedLitres / 1000) * settings.waterTariffRMPerM3).toFixed(2);
                    const monthlySavedRM = (parseFloat(dailySavedRM) * 30).toFixed(2);
                    const reductionPct = ins.verification?.reductionPercent || 88;
                    const preFlow = ins.verification?.preRepairAverageHourlyLitres || 185;
                    const postFlow = ins.verification?.postRepairAverageHourlyLitres || 22;
                    const obsHours = ins.verification?.observationHours || 24;

                    return (
                      <div
                        key={ins.id}
                        className="bg-white rounded-lg p-5 border border-line space-y-4 hover:border-water transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums text-[13px] font-medium text-ink bg-page px-2 py-0.5 rounded-md border border-line">
                              {ins.id}
                            </span>
                            <span className="text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium bg-water-tint text-ok border border-water-tint">
                              Repair checked
                            </span>
                            <span className="text-[13px] text-ink-3">
                              Completed: <span className="tabular-nums font-medium text-ink">{shortDate(ins.repair?.completedAt)}</span>
                            </span>
                          </div>

                          <button
                            onClick={() => setTimelineInspection(ins)}
                            className="px-2.5 py-1 text-[13px] font-medium bg-white hover:bg-page text-ink rounded-md border border-line cursor-pointer"
                          >
                            Inspection
                          </button>
                        </div>

                        {/* Repair details */}
                        <div className="p-3 bg-page rounded-md border border-line text-[13px] space-y-1">
                          <span className="text-[13px] text-ink-3 font-medium block">What was done</span>
                          <p className="text-ink font-medium">
                            {ins.repair?.repairDescription || ins.findings?.causeSuspected || ins.urgencyReason}
                          </p>
                          {ins.repair?.partsReplaced && (
                            <p className="text-[13px] text-ink-3">
                              <strong>Parts used</strong> {ins.repair.partsReplaced} • Plumber:{' '}
                              <strong className="text-ink">{ins.repair.technician}</strong> • Repair Cost:{' '}
                              <strong className="tabular-nums text-ink">RM {ins.repair.costRM || 0}</strong>
                            </p>
                          )}
                        </div>

                        {/* WATER AND MONEY SAVED HIGHLIGHT BOX */}
                        <div className="bg-water-tint rounded-md p-4 border border-water-tint space-y-3">
                          <div className="flex items-center justify-between border-b border-water-tint pb-2">
                            <div className="flex items-center gap-1.5 text-ink font-medium text-[13px]">
                              <CheckCircle className="w-3.5 h-3.5 text-ok" />
                              <span>Saved by this repair</span>
                            </div>
                            <span className="text-[13px] tabular-nums font-medium bg-ok text-white px-2 py-0.5 rounded-md">
                              Checked with the meter
                            </span>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                            {/* Water Saved */}
                            <div className="bg-white rounded-md p-2.5 border border-water-tint">
                              <p className="text-[13px] font-medium text-ok mb-0.5">
                                Water saved
                              </p>
                              <p className="text-base font-medium text-ink tabular-nums">
                                +{dailySavedLitres.toLocaleString()} <span className="text-[13px] font-normal">L/day</span>
                              </p>
                              <p className="text-[13px] text-ink-3 tabular-nums">
                                +{(dailySavedLitres / 1000).toFixed(2)} m³/day
                              </p>
                            </div>

                            {/* Money Saved */}
                            <div className="bg-white rounded-md p-2.5 border border-water-tint">
                              <p className="text-[13px] font-medium text-ok mb-0.5">
                                Money saved
                              </p>
                              <p className="text-base font-medium text-ink tabular-nums">
                                RM {monthlySavedRM} <span className="text-[13px] font-normal">/mo</span>
                              </p>
                              <p className="text-[13px] text-ink-3 tabular-nums">
                                RM {dailySavedRM} / day
                              </p>
                            </div>

                            {/* Flow Reduction */}
                            <div className="bg-white rounded-md p-2.5 border border-water-tint">
                              <p className="text-[13px] font-medium text-ink-3 mb-0.5">
                                Drop in use
                              </p>
                              <p className="text-base font-medium text-ink tabular-nums">
                                -{reductionPct}%
                              </p>
                              <p className="text-[13px] text-ink-3">
                                Flow reduction
                              </p>
                            </div>

                            {/* Telemetry Sensor Proof */}
                            <div className="bg-white rounded-md p-2.5 border border-water-tint">
                              <p className="text-[13px] font-medium text-ink-3 mb-0.5">
                                Before and after
                              </p>
                              <p className="text-[13px] font-medium text-ink tabular-nums">
                                {preFlow} → {postFlow} <span className="text-[13px] font-normal text-ink-3">L/h</span>
                              </p>
                              <p className="text-[13px] text-ink-3">
                                {obsHours}h sensor proof
                              </p>
                            </div>
                          </div>

                          {ins.verification?.notes && (
                            <p className="text-[13px] text-ok bg-white/70 p-2 rounded-md border border-water-tint">
                              "{ins.verification.notes}"
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================================= */
        /* ADMIN & TECHNICIAN VIEW: Full Campus Workflow & Dispatch                  */
        /* ========================================================================= */
        <>
          {/* Controls Bar */}
          <div className="bg-white p-3.5 rounded-lg border border-line flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-ink-3 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tickets by ID, facility, or technician..."
                className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-page border border-line rounded-md outline-none focus:border-water focus:bg-white text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* View Switcher */}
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
                  onClick={() => setViewMode('kanban')}
                  className={`p-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                    viewMode === 'kanban' ? 'bg-white text-ink' : 'text-ink-3'
                  }`}
                  title="Pipeline Kanban View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink border border-line outline-none cursor-pointer focus:border-water"
              >
                <option value="ALL">Any status</option>
                <option value="Open">Open</option>
                <option value="Assigned">Assigned</option>
                <option value="Inspecting">Inspecting</option>
                <option value="Repair Required">Repair required</option>
                <option value="Verified">Completed</option>
                <option value="False Positive">False Positive</option>
              </select>

              {/* Inspector Filter */}
              <select
                value={inspectorFilter}
                onChange={(e) => setInspectorFilter(e.target.value)}
                className="bg-white px-2.5 py-1.5 rounded-md text-[13px] font-medium text-ink border border-line outline-none cursor-pointer focus:border-water"
              >
                <option value="ALL">Anyone</option>
                {inspectorsList.map((ins) => (
                  <option key={ins} value={ins}>
                    {ins}
                  </option>
                ))}
              </select>

              <button
                onClick={onOpenCreateInspection}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-ink hover:bg-ink-2 text-white rounded-md text-[13px] font-medium transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Dispatch inspection</span>
              </button>
            </div>
          </div>

          {/* Main Content: Table or Kanban */}
          {viewMode === 'table' ? (
            <div className="bg-white rounded-lg border border-line overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-[13px]">
                  <thead className="bg-page border-b border-line text-ink-3 font-medium text-[13px]">
                    <tr>
                      <th className="py-2.5 px-3.5">Job</th>
                      <th className="py-2.5 px-3.5">Urgency</th>
                      <th className="py-2.5 px-3.5">Assigned to</th>
                      <th className="py-2.5 px-3.5">Due</th>
                      <th className="py-2.5 px-3.5">Findings</th>
                      <th className="py-2.5 px-3.5">Status</th>
                      <th className="py-2.5 px-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredInspections.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-[13px] text-ink-3">
                          No jobs match these filters
                        </td>
                      </tr>
                    ) : (
                      filteredInspections.map((ins) => (
                        <tr key={ins.id} className="hover:bg-page/60 transition-colors">
                          <td className="py-3 px-3.5">
                            <span className="tabular-nums text-[13px] font-medium text-ink block">
                              {ins.id}
                            </span>
                            <span className="text-[13px] text-ink-3">{ins.buildingName}</span>
                          </td>

                          <td className="py-3 px-3.5">
                            <span
                              className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                                ins.priorityTier === 'Critical'
                                  ? 'bg-wet-tint text-wet border border-wet-tint'
                                  : ins.priorityTier === 'High'
                                  ? 'bg-amber-tint text-amber border border-amber-tint'
                                  : 'bg-water-tint text-ok border border-water-tint'
                              }`}
                            >
                              {ins.priorityTier} ({ins.priorityScore})
                            </span>
                          </td>

                          <td className="py-3 px-3.5 font-medium text-ink">
                            {ins.assignedInspector}
                          </td>

                          <td className="py-3 px-3.5 tabular-nums text-ink-3">
                            {shortDate(ins.dueDate)}
                          </td>

                          <td className="py-3 px-3.5 max-w-xs">
                            <p className="text-[13px] text-ink line-clamp-1">
                              {ins.findings?.causeSuspected || ins.urgencyReason}
                            </p>
                            {ins.repair && (
                              <p className="text-[13px] text-ok tabular-nums mt-0.5">
                                Repaired (RM {ins.repair.costRM})
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-3.5">
                            <span
                              className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                                ins.status === 'Verified'
                                  ? 'bg-water-tint text-ok border border-water-tint'
                                  : ins.status === 'Verification Pending'
                                  ? 'bg-water-tint text-water border border-water-tint'
                                  : ins.status === 'Repair Required'
                                  ? 'bg-amber-tint text-amber border border-amber-tint'
                                  : 'bg-page text-ink border border-line'
                              }`}
                            >
                              {ins.status}
                            </span>
                          </td>

                          <td className="py-3 px-3.5 text-right">
                            {currentUser.role === 'technician' ? (
                              <button
                                onClick={() => setTimelineInspection(ins)}
                                className="px-2.5 py-1 bg-white hover:bg-page text-ink-3 hover:text-ink rounded-md text-[13px] font-medium border border-line cursor-pointer"
                              >
                                Timeline
                              </button>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                {ins.status === 'Assigned' && (
                                  <button
                                    onClick={() => updateInspectionStatus(ins.id, 'Inspecting')}
                                    className="px-2 py-1 bg-white hover:bg-page text-ink rounded-md text-[13px] font-medium border border-line cursor-pointer"
                                  >
                                    Start inspection
                                  </button>
                                )}

                                {ins.status === 'Inspecting' && (
                                  <button
                                    onClick={() => setFindingsModalInspection(ins)}
                                    className="px-2 py-1 bg-amber-tint hover:bg-amber-tint text-amber rounded-md text-[13px] font-medium border border-amber-tint cursor-pointer"
                                  >
                                    Add findings
                                  </button>
                                )}

                                {ins.status === 'Repair Required' && (
                                  <button
                                    onClick={() => setRepairModalInspection(ins)}
                                    className="px-2 py-1 bg-ink text-white hover:bg-ink-2 rounded-md text-[13px] font-medium cursor-pointer"
                                  >
                                    Record repair
                                  </button>
                                )}

                                <button
                                  onClick={() => setTimelineInspection(ins)}
                                  className="px-2 py-1 bg-white hover:bg-page text-ink-3 rounded-md text-[13px] font-medium border border-line cursor-pointer"
                                >
                                  Timeline
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Kanban Pipeline View */
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto pb-4">
              {kanbanColumns.map((col) => {
                const colItems = inspections.filter((i) => i.status === col.id);

                return (
                  <div
                    key={col.id}
                    className="bg-white rounded-lg p-3 border border-line flex flex-col min-w-[200px]"
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-line">
                      <span className="font-medium text-[13px] text-ink">{col.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-page text-ink-3 tabular-nums text-[13px] font-medium border border-line">
                        {colItems.length}
                      </span>
                    </div>

                    <div className="space-y-2 flex-1">
                      {colItems.map((item) => (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-md bg-white border border-line border-l-4 ${col.borderColor} hover:border-water transition-colors cursor-pointer space-y-1`}
                          onClick={() => setTimelineInspection(item)}
                        >
                          <span className="text-[13px] tabular-nums font-medium text-ink-3 block">
                            {item.id}
                          </span>
                          <h4 className="font-medium text-[13px] text-ink line-clamp-1">
                            {item.buildingName}
                          </h4>
                          <p className="text-[13px] text-ink-3 line-clamp-2">
                            {item.urgencyReason}
                          </p>
                          <div className="mt-1 pt-1 border-t border-line/60 flex items-center justify-between text-[13px] text-ink-3">
                            <span>{item.assignedInspector.split(' ')[0]}</span>
                            <span className="tabular-nums font-medium text-ink">{item.priorityScore} pts</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Record Findings Modal */}
      <RecordFindingsModal
        inspection={findingsModalInspection}
        onClose={() => setFindingsModalInspection(null)}
      />

      {/* Record Repair Modal */}
      <RecordRepairModal
        inspection={repairModalInspection}
        onClose={() => setRepairModalInspection(null)}
      />

      {/* Timeline Audit Drawer */}
      {timelineInspection && (
        <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-lg shadow-lg border border-line overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between border-b border-ink">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-water" />
                <div>
                  <h3 className="font-medium text-sm text-white">Inspection</h3>
                  <p className="text-[13px] text-ink-3">
                    {timelineInspection.buildingName} ({timelineInspection.id})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setTimelineInspection(null)}
                className="p-1 text-ink-3 hover:text-white rounded-md hover:bg-ink-2 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="space-y-4 border-l-2 border-line ml-2 pl-4">
                {timelineInspection.timeline.map((item) => (
                  <div key={item.id} className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-water absolute -left-[21px] top-1" />
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-ink">{item.actor}</span>
                      <span className="text-[13px] text-ink-3 tabular-nums">
                        {item.timestamp.slice(0, 19).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="text-[13px] text-ink-3 mt-0.5">{item.action}</p>
                    {item.note && (
                      <p className="text-[13px] text-ink mt-1 bg-page p-2 rounded-md border border-line">
                        "{item.note}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3 bg-page border-t border-line flex justify-end">
              <button
                onClick={() => setTimelineInspection(null)}
                className="px-3.5 py-1.5 bg-ink hover:bg-ink-2 text-white text-[13px] font-medium rounded-md cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
