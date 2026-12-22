import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { X, ClipboardList, Building2, UserCheck, Calendar } from 'lucide-react';

interface CreateInspectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultBuildingId?: string | null;
  defaultAlertId?: string | null;
}

export const CreateInspectionModal: React.FC<CreateInspectionModalProps> = ({
  isOpen,
  onClose,
  defaultBuildingId,
  defaultAlertId,
}) => {
  const { buildings, alerts, createInspection } = useApp();

  const [buildingId, setBuildingId] = useState(defaultBuildingId || (buildings[0]?.id || ''));
  const [alertId, setAlertId] = useState(defaultAlertId || '');
  const [assignedInspector, setAssignedInspector] = useState('Ahmad Faiz (Senior Plumber)');
  const [dueDate, setDueDate] = useState('');
  const [urgencyReason, setUrgencyReason] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');

  useEffect(() => {
    if (defaultBuildingId) setBuildingId(defaultBuildingId);
    if (defaultAlertId) {
      setAlertId(defaultAlertId);
      const alert = alerts.find((a) => a.id === defaultAlertId);
      if (alert) {
        setUrgencyReason(alert.explanation);
        setRecommendedAction(alert.recommendedAction);
      }
    } else {
      const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
      setDueDate(tomorrow);
    }
  }, [defaultBuildingId, defaultAlertId, alerts, isOpen]);

  if (!isOpen) return null;

  const inspectors = [
    'Ahmad Faiz (Senior Plumber)',
    'Tan Wei Ming (HVAC & Water Specialist)',
    'K. Rajan (Plumbing Specialist)',
    'Mohd Rizal (Grounds Specialist)',
    'Nurul Huda (Facility Auditor)',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildingId) return;

    createInspection({
      buildingId,
      alertId: alertId || undefined,
      assignedInspector,
      dueDate: dueDate || new Date().toISOString().slice(0, 10),
      urgencyReason: urgencyReason || 'Scheduled on-site plumbing audit.',
      recommendedAction: recommendedAction || 'Inspect primary distribution manifolds and isolation valves.',
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-lg border border-line overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between border-b border-ink">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-water" />
            <h3 className="font-medium text-sm text-white">Dispatch inspection</h3>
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
          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              Campus Facility *
            </label>
            <select
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white text-ink cursor-pointer"
            >
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.id}) — {b.zone}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Assigned Plumber / Specialist *
              </label>
              <select
                value={assignedInspector}
                onChange={(e) => setAssignedInspector(e.target.value)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water bg-white text-ink cursor-pointer"
              >
                {inspectors.map((ins) => (
                  <option key={ins} value={ins}>
                    {ins}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Target Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              What is wrong
            </label>
            <textarea
              rows={2}
              value={urgencyReason}
              onChange={(e) => setUrgencyReason(e.target.value)}
              placeholder="e.g. Continuous nocturnal minimum flow exceeding 185 L/hr between 01:00 and 05:00."
              className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-ink mb-1">
              What to check
            </label>
            <textarea
              rows={2}
              value={recommendedAction}
              onChange={(e) => setRecommendedAction(e.target.value)}
              placeholder="e.g. Perform acoustic acoustic survey on secondary distribution headers; isolate hostel wing riser valves sequentially."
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
              Dispatch
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
