import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  X,
  Printer,
  Droplets,
  DollarSign,
  TrendingDown,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Building2,
  AlertTriangle,
} from 'lucide-react';

interface ExecutiveSummaryPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExecutiveSummaryPrintModal: React.FC<ExecutiveSummaryPrintModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { buildings, alerts, inspections, settings } = useApp();

  if (!isOpen) return null;

  // Filter verified repairs
  const verifiedRepairs = inspections.filter((i) => i.status === 'Verified');
  const completedRepairs = inspections.filter(
    (i) => i.status === 'Repair Completed' || i.status === 'Verification Pending' || i.status === 'Verified'
  );

  const dailySavedLitres = verifiedRepairs.reduce(
    (sum, i) => sum + (i.verification?.dailySavedLitres || 0),
    0
  );

  const dailySavedRM = (dailySavedLitres / 1000) * settings.waterTariffRMPerM3;
  const monthlySavedRM = dailySavedRM * 30;
  const annualSavedRM = monthlySavedRM * 12;

  const totalCampusExcessLitres = alerts
    .filter((a) => a.status !== 'Resolved' && a.status !== 'False Positive')
    .reduce((sum, a) => sum + a.estimatedExcessLitres, 0);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-4xl rounded-lg shadow-xl border border-line overflow-hidden flex flex-col max-h-[95vh] print:fixed print:inset-0 print:m-0 print:p-0 print:max-w-none print:rounded-none print:shadow-none print:border-none">
        {/* Modal Top Bar (Hidden during print) */}
        <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between border-b border-ink print:hidden">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <Printer className="w-4 h-4 text-water" />
            <span>Printable Executive ESG & Water Conservation Audit</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-ink hover:bg-water text-white text-[13px] font-medium rounded-md transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 text-ink-3 hover:text-white rounded-md hover:bg-ink-2 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-8 overflow-y-auto space-y-6 text-ink print:p-10 font-sans">
          {/* Official Letterhead */}
          <div className="border-b-2 border-ink pb-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-ink text-white flex items-center justify-center font-medium text-sm">
                  AS
                </div>
                <div>
                  <h1 className="text-lg font-medium text-ink">
                    Aqua Sentinel
                  </h1>
                  <p className="text-[13px] font-medium text-water">
                    Smart Water Infrastructure & Inspection Platform
                  </p>
                </div>
              </div>
              <p className="text-[13px] text-ink-3 mt-1.5">
                Universiti Malaya • Sustainability & Campus Water Operations Division
              </p>
            </div>

            <div className="text-right text-[13px] space-y-0.5">
              <span className="tabular-nums font-medium text-ink text-[13px] block">
                AUDIT-2026-Q4-UM
              </span>
              <span className="text-ink-3">Date: October 14, 2026</span>
              <span className="text-ink-3 block">Status: Verified Official Audit</span>
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1">
            <h2 className="text-base font-medium text-ink">
              Executive Water Anomaly & Financial Conservation Audit
            </h2>
            <p className="text-[13px] text-ink-3 leading-relaxed">
              Automated empirical audit synthesized from 20 monitored campus facilities, 336 hourly telemetry readings, 
              and post-repair smart meter verification.
            </p>
          </div>

          {/* 4 Executive KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-md border border-line bg-page">
              <span className="text-[13px] font-medium text-ink-3 block">
                Daily Water Conserved
              </span>
              <p className="text-lg font-medium text-ok mt-1 tabular-nums">
                +{Math.round(dailySavedLitres).toLocaleString()} <span className="text-[13px] font-normal">L/day</span>
              </p>
              <span className="text-[13px] text-ink-3 block mt-0.5">
                ≈ {(dailySavedLitres / 1000).toFixed(2)} m³ saved daily
              </span>
            </div>

            <div className="p-3.5 rounded-md border border-line bg-page">
              <span className="text-[13px] font-medium text-ink-3 block">
                Monthly Utility Savings
              </span>
              <p className="text-lg font-medium text-ink mt-1 tabular-nums">
                RM {monthlySavedRM.toFixed(2)}
              </p>
              <span className="text-[13px] text-ink-3 block mt-0.5">
                ≈ RM {annualSavedRM.toFixed(0)} projected annually
              </span>
            </div>

            <div className="p-3.5 rounded-md border border-line bg-page">
              <span className="text-[13px] font-medium text-ink-3 block">
                Verified Repaired Leaks
              </span>
              <p className="text-lg font-medium text-ink mt-1 tabular-nums">
                {verifiedRepairs.length} <span className="text-[13px] font-normal">facilities</span>
              </p>
              <span className="text-[13px] text-ok block mt-0.5">
                48-hour telemetry confirmed
              </span>
            </div>

            <div className="p-3.5 rounded-md border border-line bg-page">
              <span className="text-[13px] font-medium text-ink-3 block">
                Remaining Excess Risk
              </span>
              <p className="text-lg font-medium text-amber mt-1 tabular-nums">
                +{Math.round(totalCampusExcessLitres).toLocaleString()} <span className="text-[13px] font-normal">L/day</span>
              </p>
              <span className="text-[13px] text-ink-3 block mt-0.5">
                Under active inspection triage
              </span>
            </div>
          </div>

          {/* Verified Repair Outcomes Table */}
          <div>
            <h3 className="text-[13px] font-medium text-ink mb-2">
              Empirical Post-Repair Telemetry Verification Table
            </h3>
            <div className="border border-line rounded-md overflow-hidden text-[13px]">
              <table className="w-full text-left">
                <thead className="bg-page text-ink-3 font-medium text-[13px] border-b border-line">
                  <tr>
                    <th className="p-2.5">Facility Name</th>
                    <th className="p-2.5">Meter ID</th>
                    <th className="p-2.5">Pre-Repair Flow</th>
                    <th className="p-2.5">Post-Repair Flow</th>
                    <th className="p-2.5">Saved Litres / Day</th>
                    <th className="p-2.5 text-right">Monthly Savings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums text-[13px]">
                  {verifiedRepairs.map((ins) => {
                    const building = buildings.find((b) => b.id === ins.buildingId);
                    const pre = ins.verification?.preRepairAverageHourlyLitres || 0;
                    const post = ins.verification?.postRepairAverageHourlyLitres || 0;
                    const saved = ins.verification?.dailySavedLitres || 0;
                    const rm = ((saved / 1000) * settings.waterTariffRMPerM3) * 30;

                    return (
                      <tr key={ins.id} className="hover:bg-page">
                        <td className="p-2.5 font-sans font-medium text-ink">
                          {ins.buildingName}
                        </td>
                        <td className="p-2.5 text-ink-3">{building?.meterId || 'MTR-Main'}</td>
                        <td className="p-2.5 text-wet font-medium">{pre} L/h</td>
                        <td className="p-2.5 text-ok font-medium">{post} L/h</td>
                        <td className="p-2.5 text-ink font-medium">+{saved.toLocaleString()} L</td>
                        <td className="p-2.5 text-right font-medium text-ink">
                          RM {rm.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ESG Alignment Badges */}
          <div className="p-4 rounded-md border border-line bg-page space-y-2">
            <h4 className="text-[13px] font-medium text-ink">
              United Nations Sustainable Development Goals (SDG) Alignment
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-md bg-water text-white tabular-nums font-medium text-[13px] flex items-center justify-center flex-shrink-0">
                  6
                </span>
                <div>
                  <p className="font-medium text-ink">SDG 6.4: Water-Use Efficiency</p>
                  <p className="text-[13px] text-ink-3">
                    Substantially increases water-use efficiency by eliminating continuous nocturnal leakage.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-md bg-amber text-white tabular-nums font-medium text-[13px] flex items-center justify-center flex-shrink-0">
                  11
                </span>
                <div>
                  <p className="font-medium text-ink">SDG 11.6: Sustainable Campus Operations</p>
                  <p className="text-[13px] text-ink-3">
                    Reduces university ecological footprint through empirical infrastructure management.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Official Sign-off Block */}
          <div className="pt-6 border-t border-line grid grid-cols-2 gap-8 text-[13px] text-ink-3">
            <div>
              <p className="font-medium text-ink">Prepared & Certified By:</p>
              <p className="mt-4 font-serif text-ink text-sm">Eng. Faizul Rahman</p>
              <p className="text-[13px]">Lead Campus Facility Operations Director</p>
              <p className="text-[13px]">Universiti Malaya</p>
            </div>
            <div className="text-right">
              <p className="font-medium text-ink">Verified By Maintenance Team:</p>
              <p className="mt-4 font-serif text-ink text-sm">Ahmad Faiz</p>
              <p className="text-[13px]">Senior Field Technician & Plumbing Operations</p>
              <p className="text-[13px]">Universiti Malaya</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
