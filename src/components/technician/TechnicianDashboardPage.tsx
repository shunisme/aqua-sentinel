import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { shortDate } from '../../lib/dates';
import { Inspection } from '../../types';
import { RecordFindingsModal } from '../maintenance/RecordFindingsModal';
import { RecordRepairModal } from '../maintenance/RecordRepairModal';
import { HandcraftedEmptyState } from '../common/HandcraftedEmptyState';
import {
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MapPin,
  CheckSquare,
  FileText,
  XCircle,
} from 'lucide-react';

interface TechnicianDashboardPageProps {
  onOpenCreateInspection?: (buildingId?: string) => void;
}

export const TechnicianDashboardPage: React.FC<TechnicianDashboardPageProps> = () => {
  const {
    inspections,
    updateInspectionStatus,
    currentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'my_jobs' | 'all_jobs'>('my_jobs');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedInspectionForFindings, setSelectedInspectionForFindings] = useState<Inspection | null>(null);
  const [selectedInspectionForRepair, setSelectedInspectionForRepair] = useState<Inspection | null>(null);

  // My assigned jobs
  const myJobs = useMemo(() => {
    return inspections
      .filter((i) => {
        if (activeTab === 'my_jobs') {
          return (
            i.assignedInspector.toLowerCase().includes(currentUser.name.toLowerCase().split(' ')[0]) ||
            i.assignedInspector.includes('Ahmad')
          );
        }
        return true;
      })
      .filter((i) => {
        return statusFilter === 'ALL' || i.status === statusFilter;
      });
  }, [inspections, activeTab, currentUser.name, statusFilter]);

  const urgentCount = inspections.filter((i) => i.priorityTier === 'Critical' && i.status !== 'Verified').length;
  const inProgressCount = inspections.filter((i) => i.status === 'Inspecting' || i.status === 'Assigned').length;
  const completedCount = inspections.filter((i) => i.status === 'Verified').length;

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="bg-white p-5 rounded-lg border border-line flex flex-wrap items-center justify-between gap-4">
        {/* 3 Metric Tiles */}
        <div className="flex items-center gap-3">
          <div className="bg-page px-3.5 py-2 rounded-md border border-line text-center min-w-[90px]">
            <span className="text-[13px] text-ink-3 font-medium block">Open jobs</span>
            <span className="text-lg tabular-nums font-medium text-ink">{inProgressCount}</span>
          </div>
          <div className="bg-page px-3.5 py-2 rounded-md border border-line text-center min-w-[90px]">
            <span className="text-[13px] text-ink-3 font-medium block">Critical</span>
            <span className="text-lg tabular-nums font-medium text-wet">{urgentCount}</span>
          </div>
          <div className="bg-page px-3.5 py-2 rounded-md border border-line text-center min-w-[90px]">
            <span className="text-[13px] text-ink-3 font-medium block">Completed</span>
            <span className="text-lg tabular-nums font-medium text-ok">{completedCount}</span>
          </div>
        </div>
      </div>

      {/* Tabs & Filter Bar */}
      <div className="bg-white p-3 rounded-lg border border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center bg-raised p-0.5 rounded-md text-[13px] font-medium border border-line">
          <button
            onClick={() => setActiveTab('my_jobs')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'my_jobs'
                ? 'bg-white text-ink font-medium'
                : 'text-ink-3 hover:text-ink'
            }`}
          >
            My jobs
          </button>
          <button
            onClick={() => setActiveTab('all_jobs')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'all_jobs'
                ? 'bg-white text-ink font-medium'
                : 'text-ink-3 hover:text-ink'
            }`}
          >
            All jobs
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[13px] text-ink-3 font-medium">Status</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-[13px] bg-white px-2.5 py-1.5 rounded-md font-medium text-ink border border-line outline-none cursor-pointer focus:border-water"
          >
            <option value="ALL">Any status</option>
            <option value="Assigned">Assigned</option>
            <option value="Inspecting">Inspecting</option>
            <option value="Repair Required">Repair required</option>
            <option value="Verified">Completed</option>
          </select>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="space-y-4">
          {myJobs.length === 0 ? (
            <HandcraftedEmptyState
              title="All assigned field tickets are up to date"
              description="No unresolved plumbing work orders or scheduled inspections pending in your current queue."
            />
          ) : (
            myJobs.map((job) => (
              <div
                key={job.id}
                className="bg-white p-5 rounded-lg border border-line hover:border-water/40 transition-colors space-y-4"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-raised pb-3">
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-[13px] font-medium px-2 py-0.5 rounded-md bg-page border border-line text-ink">
                      {job.id}
                    </span>
                    <h2 className="text-sm font-medium text-ink">
                      {job.buildingName}
                    </h2>
                    <span
                      className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium border ${
                        job.priorityTier === 'Critical'
                          ? 'bg-wet-tint text-wet border-wet-tint'
                          : job.priorityTier === 'High'
                          ? 'bg-amber-tint text-amber border-amber-tint'
                          : 'bg-ok-tint text-ok border-ok-tint'
                      }`}
                    >
                      {job.priorityTier} Priority (Score: {job.priorityScore})
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[13px]">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[13px] tabular-nums border font-medium ${
                        job.status === 'Verified'
                          ? 'bg-ok-tint text-ok border-ok-tint'
                          : job.status === 'Inspecting'
                          ? 'bg-amber-tint text-amber border-amber-tint'
                          : job.status === 'Repair Required'
                          ? 'bg-wet-tint text-wet border-wet-tint'
                          : 'bg-page text-ink-3 border-line'
                      }`}
                    >
                      {job.status === 'Verified' ? 'Completed & Reported' : job.status}
                    </span>
                    <span className="text-ink-3 flex items-center gap-1 tabular-nums text-[13px]">
                      <Clock className="w-3.5 h-3.5" />
                      Due: {shortDate(job.dueDate)}
                    </span>
                  </div>
                </div>

                {/* Problem & Urgency Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
                  <div className="p-3 bg-page rounded-md border border-line space-y-1">
                    <span className="text-[13px] font-medium text-ink-3 block">
                      Problem
                    </span>
                    <p className="text-ink font-medium leading-relaxed">
                      {job.urgencyReason}
                    </p>
                  </div>

                  <div className="p-3 bg-page rounded-md border border-line space-y-1">
                    <span className="text-[13px] font-medium text-ink-3 block">
                      What to do
                    </span>
                    <p className="text-ink font-medium leading-relaxed">
                      {job.recommendedAction}
                    </p>
                  </div>
                </div>

                {/* Findings If Logged */}
                {job.findings && (
                  <div className="p-3 bg-water-tint rounded-md border border-water-tint text-[13px] space-y-1">
                    <span className="font-medium text-water-deep block">
                      Field Diagnostics Logged by {job.findings.inspector}:
                    </span>
                    <p className="text-ink">
                      <strong>Confirmed:</strong> {job.findings.leakConfirmed} • <strong>Cause:</strong> {job.findings.causeSuspected}
                    </p>
                    {job.findings.notes && (
                      <p className="text-ink">"{job.findings.notes}"</p>
                    )}
                  </div>
                )}

                {/* Repair Summary If Completed */}
                {job.repair && (
                  <div className="p-3 bg-ok-tint rounded-md border border-ok-tint text-[13px] space-y-1">
                    <span className="font-medium text-ok flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-ok" />
                      <span>Repair Completed & Reported to Admin by {job.repair.technician}</span>
                    </span>
                    <p className="text-ink">
                      <strong>Work Done:</strong> {job.repair.repairDescription}
                    </p>
                    <p className="text-ink">
                      <strong>Parts:</strong> {job.repair.partsReplaced || 'N/A'} • <strong>Cost:</strong> RM {job.repair.costRM}
                    </p>
                  </div>
                )}

                {/* Repair Worker Action Controls */}
                <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-line">
                  {job.status === 'Assigned' && (
                    <button
                      onClick={() => updateInspectionStatus(job.id, 'Inspecting')}
                      className="px-3.5 py-1.5 bg-ink hover:bg-ink-2 text-white text-[13px] font-medium rounded-md transition-colors cursor-pointer"
                    >
                      Start inspection
                    </button>
                  )}

                  {job.status !== 'Verified' && (
                    <>
                      <button
                        onClick={() => setSelectedInspectionForFindings(job)}
                        className="px-3 py-1.5 bg-white hover:bg-page text-ink border border-line text-[13px] font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-water" />
                        <span>Add findings</span>
                      </button>

                      <button
                        onClick={() => updateInspectionStatus(job.id, 'Repair Required', 'Escalated: Specialized parts or contractor required')}
                        className="px-3 py-1.5 bg-white hover:bg-wet-tint text-wet border border-wet-tint text-[13px] font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Send to contractor</span>
                      </button>

                      <button
                        onClick={() => setSelectedInspectionForRepair(job)}
                        className="px-3.5 py-1.5 bg-ok hover:bg-ok text-white text-[13px] font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Mark solved</span>
                      </button>
                    </>
                  )}

                  {job.status === 'Verified' && (
                    <span className="text-[13px] font-medium text-ok flex items-center gap-1.5 tabular-nums py-1">
                      <CheckCircle2 className="w-4 h-4 text-ok" />
                      <span>Repaired and checked</span>
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

      {/* Record Findings Modal */}
      <RecordFindingsModal
        inspection={selectedInspectionForFindings}
        onClose={() => setSelectedInspectionForFindings(null)}
      />

      {/* Record Repair Modal */}
      <RecordRepairModal
        inspection={selectedInspectionForRepair}
        onClose={() => setSelectedInspectionForRepair(null)}
      />
    </div>
  );
};
