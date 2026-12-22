import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Inspection, RepairRecord } from '../../types';
import { X, Wrench, CheckCircle2, DollarSign } from 'lucide-react';

interface RecordRepairModalProps {
  inspection: Inspection | null;
  onClose: () => void;
}

export const RecordRepairModal: React.FC<RecordRepairModalProps> = ({
  inspection,
  onClose,
}) => {
  const { recordRepair } = useApp();

  const [repairDescription, setRepairDescription] = useState('');
  const [technician, setTechnician] = useState(inspection?.assignedInspector || 'K. Rajan & Team');
  const [partsReplaced, setPartsReplaced] = useState('');
  const [costRM, setCostRM] = useState(250);

  if (!inspection) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairDescription.trim()) return;

    const repair: RepairRecord = {
      repairDescription: repairDescription.trim(),
      completedAt: new Date().toISOString(),
      technician,
      partsReplaced: partsReplaced.trim(),
      costRM,
    };

    recordRepair(inspection.id, repair);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-lg border border-line overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between border-b border-ink">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-water" />
            <div>
              <h3 className="font-medium text-sm text-white">Record repair</h3>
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
          {/* Diagnostic Context */}
          <div className="p-3 bg-page rounded-md border border-line text-[13px] space-y-1">
            <span className="font-medium text-ink-3 text-[13px] block">Problem:</span>
            <p className="text-ink font-medium">
              {inspection.findings?.causeSuspected || inspection.urgencyReason}
            </p>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Plumbing Work Executed *
            </label>
            <textarea
              required
              rows={2}
              value={repairDescription}
              onChange={(e) => setRepairDescription(e.target.value)}
              placeholder="e.g. Replaced leaking cistern flapper valves and calibrated float arm on Level 2 & 3 washrooms."
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Parts used
            </label>
            <input
              type="text"
              value={partsReplaced}
              onChange={(e) => setPartsReplaced(e.target.value)}
              placeholder="e.g. 2x Fluidmaster 2-inch flapper, 1x 15mm isolation ball valve"
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Repaired by
              </label>
              <input
                type="text"
                required
                value={technician}
                onChange={(e) => setTechnician(e.target.value)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Cost (RM)
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={costRM}
                onChange={(e) => setCostRM(parseFloat(e.target.value) || 0)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
              />
            </div>
          </div>

          <div className="p-3 bg-ok-tint border border-ok-tint rounded-md text-[13px] text-ok flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-ok flex-shrink-0" />
            <span>
              Submitting records this issue as <strong>Completed</strong>, restores building baseline, and reports resolution directly to administration.
            </span>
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
              Mark solved
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
