import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Inspection, InspectionFindings } from '../../types';
import { X, SearchCheck, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';

interface RecordFindingsModalProps {
  inspection: Inspection | null;
  onClose: () => void;
}

export const RecordFindingsModal: React.FC<RecordFindingsModalProps> = ({
  inspection,
  onClose,
}) => {
  const { recordInspectionFindings } = useApp();

  const [causeSuspected, setCauseSuspected] = useState('');
  const [leakConfirmed, setLeakConfirmed] = useState<'Yes' | 'No' | 'Inconclusive'>('Yes');
  const [notes, setNotes] = useState('');
  const [inspector, setInspector] = useState(inspection?.assignedInspector || 'On-Site Plumber');

  if (!inspection) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!causeSuspected.trim()) return;

    const findings: InspectionFindings = {
      causeSuspected: causeSuspected.trim(),
      leakConfirmed,
      notes: notes.trim(),
      inspectedAt: new Date().toISOString(),
      inspector,
    };

    recordInspectionFindings(inspection.id, findings);
    onClose();
  };

  const commonCauses = [
    'Faulty toilet cistern flapper valves leaking continuously',
    'Underground distribution line hairline fracture',
    'Rooftop cooling tower make-up float valve stuck open',
    'Automated irrigation timer bypass / valve malfunction',
    'Urinal flushometer diaphragm failure',
    'Corroded copper pipe joint in service shaft',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-lg border border-line overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between border-b border-ink">
          <div className="flex items-center gap-2">
            <SearchCheck className="w-4 h-4 text-water" />
            <div>
              <h3 className="font-medium text-sm text-white">Record findings</h3>
              <p className="text-[13px] text-ink-3">
                {inspection.buildingName} ({inspection.id})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-ink-3 hover:text-white rounded-md hover:bg-ink-2 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Telemetry Context Box */}
          <div className="p-3 bg-page rounded-md border border-line text-[13px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ink-3">Why this was flagged:</span>
              <span className="tabular-nums text-wet font-medium">
                +{Math.round(inspection.estimatedExcessLitresDay).toLocaleString()} L/day excess
              </span>
            </div>
            <p className="text-ink font-medium">{inspection.urgencyReason}</p>
          </div>

          {/* Leak Confirmed Radio Group */}
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1.5">
              Physical Leak Confirmed? *
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setLeakConfirmed('Yes')}
                className={`py-2 px-3 text-[13px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                  leakConfirmed === 'Yes'
                    ? 'bg-water-tint border-ok text-ok'
                    : 'bg-white border-line text-ink-3 hover:bg-page'
                }`}
              >
                Leak found
              </button>
              <button
                type="button"
                onClick={() => setLeakConfirmed('No')}
                className={`py-2 px-3 text-[13px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                  leakConfirmed === 'No'
                    ? 'bg-wet-tint border-wet text-wet'
                    : 'bg-white border-line text-ink-3 hover:bg-page'
                }`}
              >
                No leak
              </button>
              <button
                type="button"
                onClick={() => setLeakConfirmed('Inconclusive')}
                className={`py-2 px-3 text-[13px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                  leakConfirmed === 'Inconclusive'
                    ? 'bg-amber-tint border-amber text-amber'
                    : 'bg-white border-line text-ink-3 hover:bg-page'
                }`}
              >
                Not sure
              </button>
            </div>
          </div>

          {/* Root Cause Input & Quick Chips */}
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Diagnosed Root Cause *
            </label>
            <input
              type="text"
              required
              value={causeSuspected}
              onChange={(e) => setCauseSuspected(e.target.value)}
              placeholder="e.g. 2nd floor male washroom flush valve jammed open"
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
            />
            <div className="mt-2 space-y-1">
              <span className="text-[13px] text-ink-3 font-medium">Common causes</span>
              <div className="flex flex-wrap gap-1">
                {commonCauses.slice(0, 4).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCauseSuspected(c)}
                    className="text-[13px] px-2 py-0.5 rounded-md bg-page hover:bg-line text-ink border border-line cursor-pointer"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Inspected by
              </label>
              <input
                type="text"
                required
                value={inspector}
                onChange={(e) => setInspector(e.target.value)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Next step
              </label>
              <div className="text-[13px] px-3 py-2 border border-line rounded-md bg-page text-ink-3 truncate">
                {leakConfirmed === 'Yes' ? 'Schedule Repair Work Order' : 'Close Ticket or Remonitor'}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe access conditions, valve isolate status, or required replacement parts..."
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-[13px] font-medium text-ink-3 hover:bg-page rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-[13px] font-medium bg-ink hover:bg-ink-2 text-white rounded-md cursor-pointer transition-colors"
            >
              Save findings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
