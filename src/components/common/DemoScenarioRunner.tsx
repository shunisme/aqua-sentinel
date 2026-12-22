import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Check, X } from 'lucide-react';

export const DemoScenarioRunner: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    readings,
    buildings,
    alerts,
    inspections,
    importReadings,
    createInspection,
    recordRepair,
    verifyInspectionRepair,
    resetToDemoData,
    setCurrentPage,
    setSelectedBuildingId,
    showToast,
  } = useApp();

  const [activeStep, setActiveStep] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState(false);

  const handleTriggerHostelLeak = () => {
    setIsSimulating(true);

    const now = new Date('2026-10-12T22:00:00+08:00').getTime();
    const injectedReadings = [];

    for (let h = 1; h <= 6; h++) {
      const pointTime = new Date(now - h * 3600 * 1000).toISOString();
      injectedReadings.push({
        id: `INJ-HOSTEL-${Date.now()}-${h}`,
        buildingId: 'BLD-102',
        meterId: 'MTR-102-KK5',
        timestamp: pointTime,
        consumptionLitres: 185,
        expectedLitres: 15,
        isAnomalous: true,
        anomalyRule: 'CONTINUOUS_OVERNIGHT' as const,
      });
    }

    importReadings(injectedReadings);

    setTimeout(() => {
      setIsSimulating(false);
      setActiveStep(1);
      setSelectedBuildingId('BLD-102');
      setCurrentPage('alerts');
      showToast('Night leak found in Kolej Kediaman 5, 185 L an hour');
    }, 400);
  };

  const handleDispatchPlumber = () => {
    setIsSimulating(true);

    const relatedAlert = alerts.find(
      (a) => a.buildingId === 'BLD-102' && a.status !== 'Resolved'
    );

    const newInspection = createInspection({
      buildingId: 'BLD-102',
      alertId: relatedAlert?.id,
      assignedInspector: 'Ahmad Faiz (Senior Plumber)',
      dueDate: new Date().toISOString().slice(0, 10),
      urgencyReason: '185 L an hour ran all night in the washrooms',
      recommendedAction: 'Check the toilet flapper valves on floor 3',
    });

    setTimeout(() => {
      setIsSimulating(false);
      setActiveStep(2);
      setCurrentPage('maintenance');
      showToast(`${newInspection.id} sent to Ahmad Faiz`);
    }, 400);
  };

  const handleCompleteRepairAndVerify = () => {
    setIsSimulating(true);

    const bldInspection = inspections.find((i) => i.buildingId === 'BLD-102');
    const inspId = bldInspection ? bldInspection.id : 'INS-102-001';

    recordRepair(inspId, {
      repairDescription: 'Replaced 4 worn flapper seals in the floor 3 toilets',
      completedAt: new Date().toISOString(),
      technician: 'Ahmad Faiz',
      partsReplaced: '4 flapper seals',
      costRM: 140,
    });

    verifyInspectionRepair(inspId);

    // Inject low restored readings for BLD-102
    const now = new Date('2026-10-12T23:00:00+08:00').getTime();
    const restoredReadings = [];

    for (let h = 1; h <= 4; h++) {
      const pointTime = new Date(now + h * 3600 * 1000).toISOString();
      restoredReadings.push({
        id: `REST-HOSTEL-${Date.now()}-${h}`,
        buildingId: 'BLD-102',
        meterId: 'MTR-102-KK5',
        timestamp: pointTime,
        consumptionLitres: 14,
        expectedLitres: 15,
        isAnomalous: false,
      });
    }

    importReadings(restoredReadings);

    setTimeout(() => {
      setIsSimulating(false);
      setActiveStep(3);
      showToast('Repair checked, back to 14 L an hour');
    }, 400);
  };

  const handleReset = () => {
    resetToDemoData();
    setActiveStep(0);
    setCurrentPage('overview');
    showToast('Demo data reset');
  };

  const steps: Array<[string, () => void]> = [
    ['Start a night leak', handleTriggerHostelLeak],
    ['Send a plumber', handleDispatchPlumber],
    ['Repair and check', handleCompleteRepairAndVerify],
  ];

  return (
    <section aria-label="Demo scenario" className="animate-fade-in fixed inset-x-4 bottom-4 z-40 rounded-xl border border-line bg-white p-4 shadow-[0_8px_24px_rgba(20,25,27,0.08)] print:hidden sm:left-auto sm:w-72">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm">Demo scenario</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">A running toilet in Kolej Kediaman 5</p>
        </div>
        <button onClick={onClose} aria-label="Close demo" className="-mr-1 -mt-1 flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-2 hover:bg-page hover:text-ink">
          <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
        </button>
      </div>
      <ol className="mt-3 space-y-1">
        {steps.map(([label, run], i) => (
          <li key={label}>
            <button
              onClick={run}
              disabled={isSimulating || activeStep !== i}
              className={`flex h-9 w-full items-center justify-between rounded-lg px-3 text-sm ${activeStep === i ? 'cursor-pointer bg-ink font-medium text-white hover:bg-ink-2' : 'text-ink-3'}`}
            >
              {i + 1}. {label}
              {activeStep > i && <Check className="h-[18px] w-[18px] text-ok" strokeWidth={1.5} aria-label="Done" />}
            </button>
          </li>
        ))}
      </ol>
      {activeStep > 0 && <button onClick={handleReset} className="btn-quiet mt-3 w-full">Start over</button>}
    </section>
  );
};
