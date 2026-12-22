import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { MeterReading } from '../../types';
import {
  Building2,
  Download,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  ComposedChart,
  Scatter,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export const WaterMonitoringPage: React.FC = () => {
  const { buildings, readings, settings, currentUser, themeMode } = useApp();

  const isResident = currentUser.role === 'resident';
  const residentBuildingId = currentUser.assignedBuildingId || 'BLD-102';

  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(
    isResident ? residentBuildingId : 'ALL'
  );
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [granularity, setGranularity] = useState<'hourly' | 'daily'>('hourly');
  const [unit, setUnit] = useState<'litres' | 'm3'>('litres');
  const [showOnlyAnomalies, setShowOnlyAnomalies] = useState(false);
  const [tablePage, setTablePage] = useState(1);
  const PAGE_SIZE = 15;

  const unitFactor = unit === 'm3' ? 0.001 : 1;
  const unitLabel = unit === 'm3' ? 'm³' : 'L';

  const effectiveBuildingId = isResident ? residentBuildingId : selectedBuildingId;

  // Filter Readings
  const filteredReadings = useMemo(() => {
    const now = new Date('2026-10-12T22:00:00+08:00').getTime();
    let hoursCutoff = 24 * 7;
    if (timeRange === '24h') hoursCutoff = 24;
    else if (timeRange === '30d') hoursCutoff = 24 * 30;

    const cutoffMillis = now - hoursCutoff * 3600 * 1000;

    return readings.filter((r) => {
      const matchBuilding =
        effectiveBuildingId === 'ALL' || r.buildingId === effectiveBuildingId;
      const matchTime = new Date(r.timestamp).getTime() >= cutoffMillis;
      return matchBuilding && matchTime;
    });
  }, [readings, effectiveBuildingId, timeRange]);

  // Aggregate Chart Data
  const chartData = useMemo(() => {
    if (granularity === 'hourly') {
      const timeMap = new Map<string, {
        time: string;
        timestamp: string;
        actual: number;
        expected: number;
        excess: number;
        isAnomalous: boolean;
        anomalyFlow: number | null;
        anomalyExcess: number | null;
      }>();

      filteredReadings.forEach((r) => {
        const key = r.timestamp.slice(0, 13) + ':00';
        const displayTime = `${r.timestamp.slice(5, 10)} ${r.timestamp.slice(11, 13)}:00`;
        const existing = timeMap.get(key) || {
          time: displayTime,
          timestamp: r.timestamp,
          actual: 0,
          expected: 0,
          excess: 0,
          isAnomalous: false,
          anomalyFlow: null,
          anomalyExcess: null,
        };

        existing.actual += r.consumptionLitres * unitFactor;
        existing.expected += r.expectedLitres * unitFactor;
        existing.excess += Math.max(0, r.consumptionLitres - r.expectedLitres) * unitFactor;

        if (r.isAnomalous) {
          existing.isAnomalous = true;
          existing.anomalyFlow = existing.actual;
          existing.anomalyExcess = existing.excess;
        }

        timeMap.set(key, existing);
      });

      return Array.from(timeMap.values()).sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    } else {
      const dayMap = new Map<string, {
        time: string;
        timestamp: string;
        actual: number;
        expected: number;
        excess: number;
        isAnomalous: boolean;
        anomalyFlow: number | null;
      }>();

      filteredReadings.forEach((r) => {
        const dateKey = r.timestamp.slice(0, 10);
        const existing = dayMap.get(dateKey) || {
          time: dateKey.slice(5),
          timestamp: r.timestamp,
          actual: 0,
          expected: 0,
          excess: 0,
          isAnomalous: false,
          anomalyFlow: null,
        };

        existing.actual += r.consumptionLitres * unitFactor;
        existing.expected += r.expectedLitres * unitFactor;
        existing.excess += Math.max(0, r.consumptionLitres - r.expectedLitres) * unitFactor;

        if (r.isAnomalous) {
          existing.isAnomalous = true;
        }

        dayMap.set(dateKey, existing);
      });

      const list = Array.from(dayMap.values()).sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

      list.forEach((item) => {
        if (item.isAnomalous || item.actual > item.expected * 1.15) {
          item.anomalyFlow = item.actual;
        }
      });

      return list;
    }
  }, [filteredReadings, granularity, unitFactor]);

  // Aggregated Summary Metrics
  const totalConsumed = useMemo(() => {
    return filteredReadings.reduce((sum, r) => sum + r.consumptionLitres, 0) * unitFactor;
  }, [filteredReadings, unitFactor]);

  const totalExpected = useMemo(() => {
    return filteredReadings.reduce((sum, r) => sum + r.expectedLitres, 0) * unitFactor;
  }, [filteredReadings, unitFactor]);

  const totalExcess = useMemo(() => {
    return (
      filteredReadings.reduce(
        (sum, r) => sum + Math.max(0, r.consumptionLitres - r.expectedLitres),
        0
      ) * unitFactor
    );
  }, [filteredReadings, unitFactor]);

  const anomalousPointsCount = useMemo(() => {
    return filteredReadings.filter((r) => r.isAnomalous).length;
  }, [filteredReadings]);

  const peakReading = useMemo(() => {
    if (filteredReadings.length === 0) return null;
    return [...filteredReadings].sort((a, b) => b.consumptionLitres - a.consumptionLitres)[0];
  }, [filteredReadings]);

  // Table Data with Filter
  const tableRows = useMemo(() => {
    let list = filteredReadings;
    if (showOnlyAnomalies) {
      list = list.filter((r) => r.isAnomalous);
    }
    return [...list].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [filteredReadings, showOnlyAnomalies]);

  const totalPages = Math.ceil(tableRows.length / PAGE_SIZE) || 1;
  const paginatedRows = tableRows.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['reading_id', 'building_id', 'meter_id', 'timestamp', 'consumption_litres', 'expected_litres', 'excess_litres', 'is_anomalous', 'anomaly_rule'];
    const rows = filteredReadings.map((r) => [
      r.id,
      r.buildingId,
      r.meterId,
      r.timestamp,
      r.consumptionLitres,
      r.expectedLitres,
      Math.max(0, r.consumptionLitres - r.expectedLitres),
      r.isAnomalous ? 'YES' : 'NO',
      r.anomalyRule || 'NONE',
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `aqua_sentinel_readings_${effectiveBuildingId}_${timeRange}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const buildingLookup = useMemo(() => {
    const m: Record<string, string> = {};
    buildings.forEach((b) => (m[b.id] = b.name));
    return m;
  }, [buildings]);

  const residentBuilding = buildings.find((b) => b.id === residentBuildingId);

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="bg-white p-3.5 rounded-lg border border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Facility Selector */}
          {isResident ? (
            <div className="flex items-center gap-2 bg-water-tint border border-water-tint px-2.5 py-1 rounded-md text-[13px] font-medium text-ink">
              <Building2 className="w-3.5 h-3.5" />
              <span>Residence: {residentBuilding?.name || 'Hostel Block C'}</span>
              <span className="text-[13px] tabular-nums bg-white px-1.5 py-0.2 rounded-md border border-water-tint">
                {residentBuildingId}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-white border border-line px-2.5 py-1 rounded-md text-[13px] font-medium">
              <Building2 className="w-3.5 h-3.5 text-ink" />
              <select
                value={selectedBuildingId}
                onChange={(e) => {
                  setSelectedBuildingId(e.target.value);
                  setTablePage(1);
                }}
                className="bg-transparent text-ink outline-none cursor-pointer max-w-[220px] truncate"
              >
                <option value="ALL">All buildings</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Time Range */}
          <div className="flex items-center bg-page p-0.5 rounded-md border border-line text-[13px]">
            <button
              onClick={() => setTimeRange('24h')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                timeRange === '24h' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              24h
            </button>
            <button
              onClick={() => setTimeRange('7d')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                timeRange === '7d' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              7d
            </button>
            <button
              onClick={() => setTimeRange('30d')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                timeRange === '30d' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              30d
            </button>
          </div>

          {/* Granularity */}
          <div className="flex items-center bg-page p-0.5 rounded-md border border-line text-[13px]">
            <button
              onClick={() => setGranularity('hourly')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                granularity === 'hourly' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              Hourly
            </button>
            <button
              onClick={() => setGranularity('daily')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                granularity === 'daily' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              Daily
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Unit Toggle */}
          <div className="flex items-center bg-page p-0.5 rounded-md border border-line text-[13px]">
            <button
              onClick={() => setUnit('litres')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                unit === 'litres' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              Litres (L)
            </button>
            <button
              onClick={() => setUnit('m3')}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                unit === 'm3' ? 'bg-white text-ink font-medium border border-line' : 'text-ink-3 hover:text-ink'
              }`}
            >
              m³
            </button>
          </div>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-page text-ink rounded-md text-[13px] font-medium border border-line transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-ink-3" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-md border border-line">
          <span className="text-[13px] text-ink-3 font-medium block">Water used</span>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl tabular-nums font-medium text-ink">
              {Math.round(totalConsumed).toLocaleString()}
            </span>
            <span className="text-[13px] text-ink-3 tabular-nums">{unitLabel}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-md border border-line">
          <span className="text-[13px] text-ink-3 font-medium block">Normal use</span>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl tabular-nums font-medium text-ink-3">
              {Math.round(totalExpected).toLocaleString()}
            </span>
            <span className="text-[13px] text-ink-3 tabular-nums">{unitLabel}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-md border border-line">
          <span className="text-[13px] text-ink-3 font-medium block">Extra water</span>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              className={`text-2xl tabular-nums font-medium ${
                totalExcess > 0 ? 'text-amber' : 'text-ok'
              }`}
            >
              {totalExcess > 0 ? `+${Math.round(totalExcess).toLocaleString()}` : '0'}
            </span>
            <span className="text-[13px] text-ink-3 tabular-nums">{unitLabel}</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-raised text-[13px] text-amber tabular-nums">
            ≈ RM {(((unit === 'm3' ? totalExcess : totalExcess / 1000) * settings.waterTariffRMPerM3)).toFixed(2)} cost loss
          </div>
        </div>

        <div className="bg-white p-4 rounded-md border border-line">
          <span className="text-[13px] text-ink-3 font-medium block">Flagged hours</span>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl tabular-nums font-medium text-wet">
              {anomalousPointsCount}
            </span>
            <span className="text-[13px] text-ink-3">hours</span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-raised flex items-center justify-between text-[13px] tabular-nums">
            <span className="text-wet">
              {anomalousPointsCount > 0 ? 'Threshold Violation' : 'Nominal'}
            </span>
            <span className="text-ink-3">
              Peak: {peakReading ? Math.round(peakReading.consumptionLitres * unitFactor).toLocaleString() : 0} {unitLabel}/h
            </span>
          </div>
        </div>
      </div>

      {/* Main Time-Series Chart */}
      <div className="bg-white p-5 rounded-md border border-line">
        <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
          <div>
            <h2 className="text-sm font-medium text-ink">
              Flow against normal
            </h2>
            <p className="text-[13px] text-ink-3 mt-0.5">
              Hourly meter readings, with flagged hours in red
            </p>
          </div>
          <div className="flex items-center gap-3 text-[13px]">
            <span className="flex items-center gap-1.5 text-ink font-medium">
              <span className="w-2.5 h-1 rounded-full bg-water" />
              Measured
            </span>
            <span className="flex items-center gap-1.5 text-ink-3">
              <span className="w-2.5 h-0.5 bg-ink-3 border-b border-dashed" />
              Normal
            </span>
            <span className="flex items-center gap-1.5 text-wet font-medium">
              <span className="w-2 h-2 rounded-full bg-wet" />
              Flagged
            </span>
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 2" stroke="#EAEDED" vertical={false} />
              <XAxis dataKey="time" stroke="#626C71" fontSize={10} tickLine={false} />
              <YAxis stroke="#626C71" fontSize={10} tickLine={false} tickFormatter={(v) => `${Math.round(v)}`} />
              <Tooltip
                formatter={(val: any, name: any) => [
                  `${Math.round(Number(val) || 0).toLocaleString()} ${unitLabel}`,
                  name || 'Flow',
                ]}
                contentStyle={{
                  backgroundColor: '#14191B',
                  border: '1px solid #14191B',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                }}
              />
              <Area
                type="monotone"
                dataKey="expected"
                stroke="#626C71"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill="#F3F5F5"
                fillOpacity={0.5}
                name="Expected Baseline"
              />
              <Area
                type="monotone"
                dataKey="actual"
                stroke="#0B6B8F"
                strokeWidth={2}
                fill="#E1EEF3"
                fillOpacity={0.4}
                name="Actual Flow"
              />
              <Bar
                dataKey="anomalyFlow"
                fill="#C2301C"
                stroke="#C2301C"
                strokeWidth={0.5}
                name="Anomaly Event"
                maxBarSize={12}
                radius={[2, 2, 0, 0]}
                opacity={0.85}
              />
              <Scatter dataKey="anomalyFlow" fill="#C2301C" shape="circle" name="Flagged Reading" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Readings Data Table */}
      <div className="bg-white rounded-md border border-line overflow-hidden">
        <div className="p-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-page">
          <div>
            <h3 className="text-sm font-medium text-ink">Readings</h3>
            <p className="text-[13px] text-ink-3 mt-0.5">
              {tableRows.length.toLocaleString()} meter readings
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={showOnlyAnomalies}
                onChange={(e) => {
                  setShowOnlyAnomalies(e.target.checked);
                  setTablePage(1);
                }}
                className="w-3.5 h-3.5 text-ink rounded-md"
              />
              <span>Only flagged</span>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="enterprise-table min-w-[920px]">
            <thead>
              <tr>
                <th>Time</th>
                <th>Building</th>
                <th>Meter</th>
                <th>Measured</th>
                <th>Normal</th>
                <th>Extra water</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-3 text-[13px]">
                    No readings match these filters
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r) => {
                  const excess = Math.max(0, r.consumptionLitres - r.expectedLitres);

                  return (
                    <tr
                      key={r.id}
                      className={r.isAnomalous ? 'bg-page' : ''}
                    >
                      <td className="tabular-nums text-[13px] text-ink-3">
                        {r.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td>
                        <span className="font-medium text-ink">
                          {buildingLookup[r.buildingId] || r.buildingId}
                        </span>
                        <span className="text-[13px] text-ink-3 ml-1 tabular-nums">
                          ({r.buildingId})
                        </span>
                      </td>
                      <td className="tabular-nums text-[13px] text-ink-3">{r.meterId}</td>
                      <td className="tabular-nums text-[13px] font-medium text-ink">
                        {Math.round(r.consumptionLitres * unitFactor).toLocaleString()} {unitLabel}
                      </td>
                      <td className="tabular-nums text-[13px] text-ink-3">
                        {Math.round(r.expectedLitres * unitFactor).toLocaleString()} {unitLabel}
                      </td>
                      <td className="tabular-nums text-[13px]">
                        {excess > 0 ? (
                          <span className="font-medium text-amber">
                            +{Math.round(excess * unitFactor).toLocaleString()} {unitLabel}
                          </span>
                        ) : (
                          <span className="text-ink-3">0</span>
                        )}
                      </td>
                      <td>
                        {r.isAnomalous ? (
                          <span className="px-1.5 py-0.2 rounded-md text-[13px] tabular-nums bg-wet-tint text-wet border border-wet-tint flex items-center gap-1 w-max">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{r.anomalyRule || 'Anomaly'}</span>
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded-md text-[13px] tabular-nums bg-page text-ink-3 border border-line">
                            Normal
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="p-3 bg-page border-t border-line flex items-center justify-between text-[13px] text-ink-3">
          <span className="tabular-nums text-[13px]">
            Showing {(tablePage - 1) * PAGE_SIZE + 1} to{' '}
            {Math.min(tablePage * PAGE_SIZE, tableRows.length)} of {tableRows.length} readings
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              disabled={tablePage === 1}
              className="p-1 rounded-md border border-line bg-white hover:bg-page disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="tabular-nums text-[13px] text-ink px-2">
              {tablePage} / {totalPages}
            </span>
            <button
              onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
              disabled={tablePage === totalPages}
              className="p-1 rounded-md border border-line bg-white hover:bg-page disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
