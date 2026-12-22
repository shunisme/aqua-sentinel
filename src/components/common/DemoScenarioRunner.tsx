import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  PlayCircle,
  Play,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Wrench,
  Droplets,
  ChevronUp,
  ChevronDown,
  X,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';

export const DemoScenarioRunner: React.FC = () => {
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

  const [isExpanded, setIsExpanded] = useState(false);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState(false);

  // Scenario 1: Step 1 - Trigger Midnight Leak in BLD-102 (Hostel Block C)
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

  // Scenario 1: Step 2 - Dispatch Plumber Ahmad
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
      urgencyReason: 'Urgent: Overnight continuous flow of 185 L/hr detected in Hostel Block C washrooms.',
      recommendedAction: 'Inspect Level 3 toilet flapper valves and secondary isolation risers.',
    });

    setTimeout(() => {
      setIsSimulating(false);
      setActiveStep(2);
      setCurrentPage('maintenance');
      showToast(`${newInspection.id} sent to Ahmad Faiz`);
    }, 400);
  };

  // Scenario 1: Step 3 - Plumber logs repair & telemetry verifies -92% drop
  const handleCompleteRepairAndVerify = () => {
    setIsSimulating(true);

    const bldInspection = inspections.find((i) => i.buildingId === 'BLD-102');
    const inspId = bldInspection ? bldInspection.id : 'INS-102-001';

    recordRepair(inspId, {
      repairDescription: 'Replaced 4 perished flapper seals on Level 3 washroom cisterns; tightened ballcock valve.',
      completedAt: new Date().toISOString(),
      technician: 'Ahmad Faiz',
      partsReplaced: 'Fluidmaster 2-inch flappers x4, Teflon seal tape',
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
      showToast('Repair verified. Flow restored to 14 L/hr. +3,840 L/day saved');
    }, 400);
  };

  const handleReset = () => {
    resetToDemoData();
    setActiveStep(0);
    setCurrentPage('overview');
    showToast('Demo data reset');
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 print:hidden font-sans">
      {!isExpanded ? (
        <button
          onClick={() => setIsExpanded(true)}
          className="h-9 flex items-center gap-2 px-3 bg-white hover:bg-page text-ink rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.06)] border border-line text-[13px] transition-colors cursor-pointer"
          title="Open Pitch Demo Scenario Controller"
        >
          <PlayCircle className="w-3.5 h-3.5 text-ink-3" />
          <span>Demo scenario</span>
          <ChevronUp className="w-3.5 h-3.5 text-ink-3 ml-0.5" />
        </button>
      ) : (
        <div className="bg-white rounded-lg shadow-xl border border-line w-80 sm:w-92 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-white text-ink flex items-center justify-between border-b border-line">
            <div className="flex items-center gap-2">
              <PlayCircle className="w-3.5 h-3.5 text-ink-3" />
              <span className="font-medium text-[13px] text-ink">Demo scenario</span>
            </div>
            <button
              onClick={() => setIsExpanded(false)}
              className="text-ink-3 hover:text-ink p-0.5 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3">
            <p className="text-[13px] text-ink-3 leading-snug">
              Walk one leak through the dashboard, from the first alert to the checked repair.
            </p>

            {/* Scenario 1: Step-by-Step Flow */}
            <div className="space-y-2 border border-line rounded-md p-3 bg-page">
              <span className="text-[13px] font-medium text-ink-3 block">
                Running toilet in Kolej Kediaman 5
              </span>

              {/* Step 1 Button */}
              <button
                onClick={handleTriggerHostelLeak}
                disabled={isSimulating}
                className={`w-full flex items-center justify-between p-2 rounded-md text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeStep === 0
                    ? 'bg-wet text-white'
                    : 'bg-white hover:bg-page text-ink border border-line'
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>1. Start a night leak</span>
                </div>
                {activeStep >= 1 && <CheckCircle2 className="w-3.5 h-3.5 text-ok" />}
              </button>

              {/* Step 2 Button */}
              <button
                onClick={handleDispatchPlumber}
                disabled={isSimulating}
                className={`w-full flex items-center justify-between p-2 rounded-md text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeStep === 1
                    ? 'bg-amber text-white'
                    : 'bg-white hover:bg-page text-ink border border-line'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Wrench className="w-3.5 h-3.5" />
                  <span>2. Send a plumber</span>
                </div>
                {activeStep >= 2 && <CheckCircle2 className="w-3.5 h-3.5 text-ok" />}
              </button>

              {/* Step 3 Button */}
              <button
                onClick={handleCompleteRepairAndVerify}
                disabled={isSimulating}
                className={`w-full flex items-center justify-between p-2 rounded-md text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeStep === 2
                    ? 'bg-ok text-white'
                    : 'bg-white hover:bg-page text-ink border border-line'
                }`}
              >
                <div className="flex items-center gap-2">
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>3. Repair and check</span>
                </div>
                {activeStep >= 3 && <CheckCircle2 className="w-3.5 h-3.5 text-ok" />}
              </button>
            </div>

            {/* Quick Reset */}
            <div className="pt-1 flex items-center justify-between text-[13px]">
              <span className="text-[13px] text-ink-3">
                Start over
              </span>
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 px-2.5 py-1 text-ink hover:text-black font-medium bg-page hover:bg-line rounded-md transition-colors cursor-pointer border border-line"
              >
                <RotateCcw className="w-3 h-3 text-ink-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
