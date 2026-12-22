import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { shortDate } from '../../lib/dates';
import { ResidentIssueType } from '../../types';
import {
  CheckCircle2,
  Droplet,
  Droplets,
  Pipette,
  ShowerHead,
  AlertTriangle,
  Send,
  Clock,
  Wrench,
  Building2,
} from 'lucide-react';

interface CommonIssue {
  label: string;
  value: ResidentIssueType;
  icon: React.ComponentType<{ className?: string }>;
}

const COMMON_ISSUES: CommonIssue[] = [
  { label: 'Running Toilet', value: 'Running Toilet Cistern', icon: Droplets },
  { label: 'Dripping Tap', value: 'Dripping Sink Tap', icon: Pipette },
  { label: 'Shower Leak', value: 'Leaking Shower Pipe', icon: ShowerHead },
  { label: 'Ceiling Seep', value: 'Water Seeping from Ceiling', icon: Droplet },
  { label: 'Pipe Breach', value: 'Outdoor Pipe Breach', icon: AlertTriangle },
  { label: 'Other Defect', value: 'Other', icon: Wrench },
];

export const ResidentPortalPage: React.FC = () => {
  const {
    buildings,
    residentReports,
    submitResidentReport,
    currentUser,
    inspections,
  } = useApp();

  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(
    currentUser.assignedBuildingId || 'BLD-102'
  );

  // Sync selectedBuildingId with current user's assigned house
  useEffect(() => {
    if (currentUser.assignedBuildingId) {
      setSelectedBuildingId(currentUser.assignedBuildingId);
    }
  }, [currentUser.assignedBuildingId]);

  // Leak report form state (editable reporter name as requested)
  const [reporterName, setReporterName] = useState(currentUser.name || 'Nur Aisyah');
  const [floor, setFloor] = useState(3);
  const [location, setLocation] = useState('');
  const [issueType, setIssueType] = useState<ResidentIssueType>('Running Toilet Cistern');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<'Low' | 'Medium' | 'High' | 'Emergency'>('High');
  const [reportSuccess, setReportSuccess] = useState(false);

  const selectedBuilding = buildings.find((b) => b.id === selectedBuildingId) || buildings[0];

  // Filter resident reports for this building
  const buildingReports = residentReports.filter(
    (r) => r.buildingId === selectedBuildingId
  );

  // Inspections / Work orders for this building
  const buildingInspections = useMemo(() => {
    return inspections.filter((ins) => ins.buildingId === selectedBuildingId);
  }, [inspections, selectedBuildingId]);

  // In-progress maintenance for this residence
  const activeWorkOrders = useMemo(() => {
    return buildingInspections.filter(
      (ins) =>
        ins.status !== 'Verified' &&
        ins.status !== 'Closed Without Repair' &&
        ins.status !== 'False Positive'
    );
  }, [buildingInspections]);

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) return;

    submitResidentReport({
      buildingId: selectedBuilding.id,
      buildingName: selectedBuilding.name,
      floor,
      location: location.trim(),
      issueType,
      description: description.trim(),
      reporterName: reporterName.trim() || currentUser.name || 'Resident',
      urgency,
    });

    setLocation('');
    setDescription('');
    setReportSuccess(true);
    setTimeout(() => setReportSuccess(false), 5000);
  };

  return (
    <div className="space-y-6 w-full">
      {/* Page Header with Residence Selector */}
      <div className="bg-white p-5 rounded-lg border border-line flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-2">Reports go straight to the repair team for this building</p>

        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-ink-3" />
          <select
            value={selectedBuildingId}
            onChange={(e) => setSelectedBuildingId(e.target.value)}
            className="text-[13px] font-medium bg-page text-ink px-3 py-2 rounded-md border border-line outline-none cursor-pointer focus:border-water"
          >
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 1. REPORT WATER LEAK SECTION */}
      <div className="bg-white p-6 rounded-lg border border-line space-y-5">
        <div className="border-b border-line pb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-water-tint border border-water-tint flex items-center justify-center text-water flex-shrink-0">
              <Droplets className="w-5 h-5 text-water" />
            </div>
            <div>
              <h2 className="text-base font-medium text-ink">
                What is leaking?
              </h2>
              <p className="text-[13px] text-ink-3 mt-0.5">
                Pick the closest match and say where it is
              </p>
            </div>
          </div>
        </div>

        {reportSuccess && (
          <div className="p-3.5 bg-water-tint border border-water-tint text-water-deep rounded-md text-[13px] font-medium flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-water flex-shrink-0" />
            <span>
              Ticket successfully dispatched. Campus plumbing repair worker has been alerted for {selectedBuilding.name}.
            </span>
          </div>
        )}

        {/* Quick Issue Selector Chips */}
        <div>
          <label className="block text-[13px] font-medium text-ink mb-2 text-[13px]">
            Type of leak
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {COMMON_ISSUES.map((issue) => {
              const isSelected = issueType === issue.value;
              const Icon = issue.icon;
              return (
                <button
                  type="button"
                  key={issue.value}
                  onClick={() => setIssueType(issue.value)}
                  className={`p-3 rounded-md border text-left transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-2 ${
                    isSelected
                      ? 'border-water bg-water-tint text-water font-medium'
                      : 'border-line bg-page hover:bg-white text-ink-2 hover:text-ink'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isSelected ? 'text-water' : 'text-ink-3'}`} />
                  <span className="text-[13px]">{issue.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detailed Form */}
        <form onSubmit={handleReportSubmit} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Reporter Name (Editable as requested) */}
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Reported By (Your Name) *
              </label>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Enter reporter name"
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white font-medium text-ink"
              />
            </div>

            {/* Floor / Level */}
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Floor / Level *
              </label>
              <select
                value={floor}
                onChange={(e) => setFloor(parseInt(e.target.value) || 1)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white font-medium text-ink cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((f) => (
                  <option key={f} value={f}>
                    Level {f}
                  </option>
                ))}
              </select>
            </div>

            {/* Severity */}
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                How bad is it?
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as any)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white font-medium text-ink cursor-pointer"
              >
                <option value="Low">Slow drip</option>
                <option value="Medium">Steady drip</option>
                <option value="High">Running all the time</option>
                <option value="Emergency">Flooding</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Specific Location in Residence *
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Level 3 Washroom - Cubicle 2 or Pantry Left Sink"
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white text-ink"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Anything else?
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe symptoms, e.g. continuous hiss all night, loose valve handle, water pooling on tile floor..."
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white text-ink"
            />
          </div>

          <div className="pt-2 flex items-center justify-end">
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2 bg-ink hover:bg-ink-2 text-white text-[13px] font-medium rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send report</span>
            </button>
          </div>
        </form>
      </div>



      {/* Grid: Ongoing Maintenance & Reports History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ongoing Plumbing Repairs in this Residence */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-water" />
              <span>Open repairs ({activeWorkOrders.length})</span>
            </h2>
            <span className="text-[13px] text-ink-3">{selectedBuilding.name}</span>
          </div>

          {activeWorkOrders.length === 0 ? (
            <div className="p-4 text-center text-[13px] text-ink-3 border border-dashed border-line rounded-md bg-page">
              No repairs going on in this building
            </div>
          ) : (
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {activeWorkOrders.map((ins) => (
                <div
                  key={ins.id}
                  className="p-3 rounded-md bg-page border border-line space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[13px] font-medium text-ink">
                        {ins.id}
                      </span>
                      <span
                        className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium ${
                          ins.priorityTier === 'Critical'
                            ? 'bg-wet-tint text-wet border border-wet-tint'
                            : 'bg-amber-tint text-amber border border-amber-tint'
                        }`}
                      >
                        {ins.priorityTier}
                      </span>
                    </div>
                    <span className="text-[13px] tabular-nums font-medium px-2 py-0.5 rounded-md bg-white text-ink border border-line">
                      {ins.status}
                    </span>
                  </div>

                  <p className="text-[13px] text-ink font-medium">
                    {ins.urgencyReason}
                  </p>

                  <div className="flex items-center justify-between text-[13px] text-ink-3 pt-1 border-t border-line">
                    <span>Plumber: <strong className="text-ink font-medium">{ins.assignedInspector}</strong></span>
                    <span className="tabular-nums">Target: {shortDate(ins.dueDate)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Occupant Submissions Log */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-water" />
              <span>Your building&rsquo;s reports ({buildingReports.length})</span>
            </h2>
          </div>

          {buildingReports.length === 0 ? (
            <div className="p-4 text-center text-[13px] text-ink-3 border border-dashed border-line rounded-md bg-page">
              No reports for this building yet
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {buildingReports.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-md bg-page border border-line text-[13px] flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium text-ink">
                      {r.issueType} — Level {r.floor}
                    </div>
                    <div className="text-[13px] text-ink-3">
                      {r.location} • By {r.reporterName} • <span className="tabular-nums">{shortDate(r.reportedAt)}</span>
                    </div>
                  </div>

                  <span
                    className={`text-[13px] tabular-nums font-medium px-2 py-0.5 rounded-md border ${
                      r.status === 'Resolved'
                        ? 'bg-ok-tint text-ok border-ok-tint'
                        : r.status === 'Assigned'
                        ? 'bg-water-tint text-water border-water-tint'
                        : 'bg-amber-tint text-amber border-amber-tint'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
