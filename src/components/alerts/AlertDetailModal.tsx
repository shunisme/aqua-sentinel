import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AnomalyAlert } from '../../types';
import {
  X,
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  Flame,
  CheckCircle2,
  PlusCircle,
  Info,
  ShieldAlert,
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

interface AlertDetailModalProps {
  alert: AnomalyAlert | null;
  onClose: () => void;
  onOpenCreateInspection: (buildingId: string, alertId: string) => void;
}

export const AlertDetailModal: React.FC<AlertDetailModalProps> = ({
  alert,
  onClose,
  onOpenCreateInspection,
}) => {
  const {
    acknowledgeAlert,
    resolveAlert,
    markAlertFalsePositive,
    readings,
    settings,
  } = useApp();

  const [falsePositiveReasonInput, setFalsePositiveReasonInput] = useState('');
  const [showFalsePositiveForm, setShowFalsePositiveForm] = useState(false);
  const [resolveNotesInput, setResolveNotesInput] = useState('');
  const [showResolveForm, setShowResolveForm] = useState(false);

  if (!alert) return null;

  // Telemetry chart around alert time
  const anomalyTime = new Date(alert.detectedAt).getTime();
  const windowMillis = 36 * 3600 * 1000; // ±36 hours

  const anomalyChartData = readings
    .filter((r) => {
      const t = new Date(r.timestamp).getTime();
      return r.buildingId === alert.buildingId && Math.abs(t - anomalyTime) <= windowMillis;
    })
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((r) => ({
      time: `${r.timestamp.slice(5, 10)} ${r.timestamp.slice(11, 16)}`,
      actual: r.consumptionLitres,
      expected: r.expectedLitres,
      isAnomalous: r.isAnomalous,
    }));

  const handleMarkFalsePositive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!falsePositiveReasonInput.trim()) return;
    markAlertFalsePositive(alert.id, falsePositiveReasonInput.trim());
    setShowFalsePositiveForm(false);
    onClose();
  };

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    resolveAlert(alert.id, resolveNotesInput.trim() || 'Resolved upon facility investigation.');
    setShowResolveForm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-3xl rounded-md shadow-lg border border-line overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-ink text-white flex items-start justify-between border-b border-ink">
          <div className="flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-md flex items-center justify-center text-white flex-shrink-0 mt-0.5 border ${
                alert.severity === 'Critical'
                  ? 'bg-wet border-wet'
                  : alert.severity === 'High'
                  ? 'bg-amber border-amber'
                  : 'bg-water border-ok'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-[13px] text-ink-3 bg-ink px-1.5 py-0.2 rounded-md border border-ink">
                  {alert.id}
                </span>
                <span
                  className={`text-[13px] tabular-nums px-1.5 py-0.2 rounded-md border ${
                    alert.severity === 'Critical'
                      ? 'bg-wet/20 text-wet-tint border-wet'
                      : alert.severity === 'High'
                      ? 'bg-amber/20 text-amber-tint border-amber'
                      : 'bg-water/20 text-water-tint border-water'
                  }`}
                >
                  {alert.severity} Severity
                </span>
                <span className="text-[13px] tabular-nums px-1.5 py-0.2 rounded-md bg-ink text-ink-3 border border-ink">
                  Evidence: {alert.evidenceStrength}
                </span>
              </div>
              <h2 className="text-base font-medium text-white mt-1">
                {alert.buildingName}
              </h2>
              <p className="text-[13px] text-ink-3 mt-0.5">
                Rule: <span className="text-white font-medium">{alert.ruleName}</span> • Detected at{' '}
                <span className="tabular-nums">{alert.detectedAt.replace('T', ' ').slice(0, 19)}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 text-ink-3 hover:text-white rounded-md hover:bg-ink-2 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-[13px]">
          {/* Metrics summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-md border border-line bg-page">
              <span className="text-[13px] text-ink-3 block">Measured flow</span>
              <span className="text-lg tabular-nums font-medium text-ink">
                {Math.round(alert.actualLitres).toLocaleString()}
              </span>
              <span className="text-[13px] text-ink-3 ml-1">L/hr</span>
            </div>
            <div className="p-3 rounded-md border border-line bg-page">
              <span className="text-[13px] text-ink-3 block">Normal</span>
              <span className="text-lg tabular-nums font-medium text-ink">
                {Math.round(alert.expectedLitres).toLocaleString()}
              </span>
              <span className="text-[13px] text-ink-3 ml-1">L/hr</span>
            </div>
            <div className="p-3 rounded-md border border-line bg-page">
              <span className="text-[13px] text-ink-3 block">Extra flow</span>
              <span className="text-lg tabular-nums font-medium text-amber">
                +{Math.round(Math.max(0, alert.actualLitres - alert.expectedLitres)).toLocaleString()}
              </span>
              <span className="text-[13px] text-ink-3 ml-1">L/hr</span>
            </div>
            <div className="p-3 rounded-md border border-line bg-page">
              <span className="text-[13px] text-ink-3 block">Lost per day</span>
              <span className="text-lg tabular-nums font-medium text-wet">
                +{Math.round(alert.estimatedExcessLitres).toLocaleString()}
              </span>
              <span className="text-[13px] text-ink-3 ml-1">L/day</span>
            </div>
          </div>

          {/* Explanation Banner */}
          <div className="p-3.5 rounded-md bg-page border border-line text-ink space-y-1">
            <h4 className="font-medium text-[13px] text-ink flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-water" />
              <span>Why this was flagged</span>
            </h4>
            <p className="text-[13px] text-ink-3 leading-relaxed">
              {alert.explanation}
            </p>
          </div>

          {/* Time Series Context Chart */}
          <div className="p-4 rounded-md border border-line bg-white space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[13px] text-ink">
                36 hours before and after
              </span>
              <div className="flex items-center gap-3 text-[13px]">
                <span className="flex items-center gap-1 text-ink">
                  <span className="w-2 h-2 rounded-sm bg-water" />
                  Actual
                </span>
                <span className="flex items-center gap-1 text-ink-3">
                  <span className="w-2 h-0.5 bg-ink-3" />
                  Normal
                </span>
              </div>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={anomalyChartData} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke="#EAEDED" vertical={false} />
                  <XAxis dataKey="time" stroke="#626C71" fontSize={10} tickLine={false} />
                  <YAxis stroke="#626C71" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#14191B',
                      border: '1px solid #14191B',
                      borderRadius: '6px',
                      color: '#FFFFFF',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                    }}
                  />
                  <Area type="monotone" dataKey="expected" stroke="#626C71" strokeWidth={1} strokeDasharray="3 3" fill="#F3F5F5" fillOpacity={0.4} />
                  <Area type="monotone" dataKey="actual" stroke="#0B6B8F" strokeWidth={1.5} fill="#E1EEF3" fillOpacity={0.6} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Forms for False Positive / Resolve if open */}
          {showFalsePositiveForm && (
            <form onSubmit={handleMarkFalsePositive} className="p-3.5 rounded-md bg-page border border-line space-y-2.5">
              <label className="font-medium text-[13px] text-ink block">
                Why is this a false alarm?
              </label>
              <textarea
                value={falsePositiveReasonInput}
                onChange={(e) => setFalsePositiveReasonInput(e.target.value)}
                placeholder="e.g. Scheduled cooling tower flushing, landscape irrigation override..."
                className="w-full p-2 text-[13px] border border-line rounded-md outline-none focus:border-ink bg-white"
                rows={2}
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFalsePositiveForm(false)}
                  className="px-2.5 py-1 text-[13px] text-ink-3 hover:text-ink rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-[13px] font-medium text-white bg-ink hover:bg-ink-2 rounded-md"
                >
                  Confirm false alarm
                </button>
              </div>
            </form>
          )}

          {showResolveForm && (
            <form onSubmit={handleResolve} className="p-3.5 rounded-md bg-page border border-line space-y-2.5">
              <label className="font-medium text-[13px] text-ink block">
                What fixed it?
              </label>
              <textarea
                value={resolveNotesInput}
                onChange={(e) => setResolveNotesInput(e.target.value)}
                placeholder="e.g. Replaced leaking cistern valve on 3rd floor..."
                className="w-full p-2 text-[13px] border border-line rounded-md outline-none focus:border-ink bg-white"
                rows={2}
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResolveForm(false)}
                  className="px-2.5 py-1 text-[13px] text-ink-3 hover:text-ink rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-[13px] font-medium text-white bg-ok hover:bg-ink-2 rounded-md"
                >
                  Mark resolved
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-page border-t border-line flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div className="flex items-center gap-2">
            {alert.status === 'New' && (
              <button
                onClick={() => acknowledgeAlert(alert.id)}
                className="px-3 py-1.5 bg-white border border-line hover:bg-page text-ink font-medium rounded-md transition-colors cursor-pointer"
              >
                Acknowledge
              </button>
            )}

            {alert.status !== 'False Positive' && alert.status !== 'Resolved' && (
              <>
                <button
                  onClick={() => setShowFalsePositiveForm(true)}
                  className="px-3 py-1.5 bg-white border border-line hover:bg-page text-ink-3 hover:text-ink rounded-md transition-colors cursor-pointer"
                >
                  False alarm
                </button>
                <button
                  onClick={() => setShowResolveForm(true)}
                  className="px-3 py-1.5 bg-water-tint border border-water-tint text-ok hover:bg-ok-tint font-medium rounded-md transition-colors cursor-pointer"
                >
                  Resolve
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onOpenCreateInspection(alert.buildingId, alert.id);
                onClose();
              }}
              className="px-3 py-1.5 bg-ink hover:bg-ink-2 text-white font-medium rounded-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Dispatch inspection</span>
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-white border border-line hover:bg-page text-ink-3 rounded-md transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
