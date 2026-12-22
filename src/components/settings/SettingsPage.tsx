import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AppSettings } from '../../types';
import {
  Settings,
  Sliders,
  Save,
  RotateCcw,
  RefreshCw,
  Info,
  DollarSign,
  Clock,
  Zap,
  Scale,
  CheckCircle2,
  AlertTriangle,
  Database,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    rerunDetection,
    resetToDemoData,
    supabaseConfigured,
    supabaseUrl,
    setSupabaseCredentials,
  } = useApp();

  const [formSettings, setFormSettings] = useState<AppSettings>(settings);
  const [isSaved, setIsSaved] = useState(false);
  const [sbUrl, setSbUrl] = useState(supabaseUrl || '');
  const [sbKey, setSbKey] = useState('');
  const [sbSavedNotice, setSbSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(formSettings);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleRerun = () => {
    updateSettings(formSettings);
    rerunDetection();
  };

  const totalWeights =
    formSettings.priorityWeights.potentialExcess +
    formSettings.priorityWeights.persistence +
    formSettings.priorityWeights.severity +
    formSettings.priorityWeights.evidenceStrength;

  return (
    <div className="space-y-6 max-w-4xl w-full">
      {/* Top Header */}
      <div className="bg-white p-5 rounded-lg border border-line flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-2">Changes apply to new readings. Re-check to apply them to old ones too</p>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRerun}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-ink hover:bg-ink-2 text-white rounded-md text-[13px] font-medium transition-colors cursor-pointer border border-ink"
          >
            <RefreshCw className="w-3.5 h-3.5 text-water" />
            <span>Re-check all readings</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Organisation & Financial Tariffs */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-water" />
              <span>Campus and water price</span>
            </h2>
            <span className="text-[13px] text-ink-3">Used to work out money lost and saved</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Campus name
              </label>
              <input
                type="text"
                value={formSettings.orgName}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, orgName: e.target.value })
                }
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water text-ink"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Water Utility Tariff (RM per m³) *
              </label>
              <input
                type="number"
                step="0.05"
                min="0.5"
                max="20"
                value={formSettings.waterTariffRMPerM3}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    waterTariffRMPerM3: parseFloat(e.target.value) || 2.20,
                  })
                }
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
              />
              <p className="text-[13px] text-ink-3 mt-1">
                Current standard: RM 2.20 / m³ (Air Selangor Commercial Band 1 / Educational Institution)
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Anomaly Detection Engine Sensitivity */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber" />
              <span>When a meter raises an alert</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Rule A Settings */}
            <div className="p-3.5 bg-page rounded-md space-y-3 border border-line">
              <h3 className="text-[13px] font-medium text-ink">
                Sudden spike
              </h3>
              <div>
                <label className="block text-[13px] font-medium text-ink-3 mb-1">
                  Share of normal use (%)
                </label>
                <input
                  type="number"
                  min="120"
                  max="500"
                  value={formSettings.spikeThresholdPercent}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      spikeThresholdPercent: parseInt(e.target.value) || 200,
                    })
                  }
                  className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                />
                <span className="text-[13px] text-ink-3">Default 200%, twice the normal use</span>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-ink-3 mb-1">
                  Smallest spike to flag (L/hour)
                </label>
                <input
                  type="number"
                  min="50"
                  max="1000"
                  value={formSettings.minSpikeExcessLitres}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      minSpikeExcessLitres: parseInt(e.target.value) || 150,
                    })
                  }
                  className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                />
                <span className="text-[13px] text-ink-3">Default 150 L/hour</span>
              </div>
            </div>

            {/* Rule B Settings */}
            <div className="p-3.5 bg-page rounded-md space-y-3 border border-line">
              <h3 className="text-[13px] font-medium text-ink">
                Flow all night
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[13px] font-medium text-ink-3 mb-1">
                    Night starts (hour)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="23"
                    value={formSettings.lowUsageStartHour}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        lowUsageStartHour: parseInt(e.target.value) || 1,
                      })
                    }
                    className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-ink-3 mb-1">
                    Night ends (hour)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="23"
                    value={formSettings.lowUsageEndHour}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        lowUsageEndHour: parseInt(e.target.value) || 5,
                      })
                    }
                    className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-ink-3 mb-1">
                  Hours in a row
                </label>
                <input
                  type="number"
                  min="2"
                  max="6"
                  value={formSettings.continuousFlowMinHours}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      continuousFlowMinHours: parseInt(e.target.value) || 3,
                    })
                  }
                  className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                />
                <span className="text-[13px] text-ink-3">Default 3 hours</span>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-ink-3 mb-1">
                  Smallest flow to flag (L/hour)
                </label>
                <input
                  type="number"
                  min="20"
                  max="300"
                  value={formSettings.continuousFlowThresholdLitres}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      continuousFlowThresholdLitres: parseInt(e.target.value) || 80,
                    })
                  }
                  className="w-full text-[13px] px-3 py-1.5 bg-white border border-line rounded-md outline-none focus:border-water tabular-nums text-ink"
                />
                <span className="text-[13px] text-ink-3">Default 80 L/hour</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Smart Inspection Priority Score Weights */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-2">
              <Scale className="w-4 h-4 text-water" />
              <span>How urgency is scored</span>
            </h2>
          </div>

          {/* Formula & Calculation Method Explanation */}
          <div className="p-4 bg-page rounded-md border border-line space-y-3 text-[13px] text-ink">
            <p className="font-medium text-ink">
              Each part gets 0 to 100 points, then counts for the share you set below
            </p>
            <div className="p-3 bg-white rounded-md border border-line tabular-nums text-[13px] text-ink">
              Urgency = (Extra water × {formSettings.priorityWeights.potentialExcess}%) + (How long × {formSettings.priorityWeights.persistence}%) + (Severity × {formSettings.priorityWeights.severity}%) + (Evidence × {formSettings.priorityWeights.evidenceStrength}%)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] pt-1">
              <div className="p-2.5 bg-white rounded-md border border-line">
                <span className="font-medium text-water block mb-1">Extra water</span>
                <span className="text-ink-3">
                  Litres a day above normal. 8,000 L/day scores 100.
                </span>
              </div>
              <div className="p-2.5 bg-white rounded-md border border-line">
                <span className="font-medium text-amber block mb-1">How long</span>
                <span className="text-ink-3">
                  Hours it has been going on, and how many nights it came back.
                </span>
              </div>
              <div className="p-2.5 bg-white rounded-md border border-line">
                <span className="font-medium text-wet block mb-1">Severity</span>
                <span className="text-ink-3">
                  Critical scores 100, high 75, medium 50, low 25.
                </span>
              </div>
              <div className="p-2.5 bg-white rounded-md border border-line">
                <span className="font-medium text-ink block mb-1">Evidence</span>
                <span className="text-ink-3">
                  High scores 100, moderate 65, preliminary 35.
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-[13px] font-medium mb-1">
                <span className="text-ink">Extra water:</span>
                <span className="text-water tabular-nums font-medium">
                  {formSettings.priorityWeights.potentialExcess}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="60"
                value={formSettings.priorityWeights.potentialExcess}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    priorityWeights: {
                      ...formSettings.priorityWeights,
                      potentialExcess: parseInt(e.target.value),
                    },
                  })
                }
                className="w-full accent-water cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px] font-medium mb-1">
                <span className="text-ink">How long:</span>
                <span className="text-amber tabular-nums font-medium">
                  {formSettings.priorityWeights.persistence}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="50"
                value={formSettings.priorityWeights.persistence}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    priorityWeights: {
                      ...formSettings.priorityWeights,
                      persistence: parseInt(e.target.value),
                    },
                  })
                }
                className="w-full accent-amber cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px] font-medium mb-1">
                <span className="text-ink">Severity:</span>
                <span className="text-wet tabular-nums font-medium">
                  {formSettings.priorityWeights.severity}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="40"
                value={formSettings.priorityWeights.severity}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    priorityWeights: {
                      ...formSettings.priorityWeights,
                      severity: parseInt(e.target.value),
                    },
                  })
                }
                className="w-full accent-wet cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px] font-medium mb-1">
                <span className="text-ink">Evidence:</span>
                <span className="text-ink tabular-nums font-medium">
                  {formSettings.priorityWeights.evidenceStrength}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="40"
                value={formSettings.priorityWeights.evidenceStrength}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    priorityWeights: {
                      ...formSettings.priorityWeights,
                      evidenceStrength: parseInt(e.target.value),
                    },
                  })
                }
                className="w-full accent-ink cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Supabase Cloud Auth & Database Connection */}
        <div className="bg-white p-5 rounded-lg border border-line space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-[13px] font-medium text-ink flex items-center gap-2">
              <Database className="w-4 h-4 text-line" />
              <span>Supabase</span>
            </h2>
            <span
              className={`text-[13px] tabular-nums px-2 py-0.5 rounded-md font-medium flex items-center gap-1.5 ${
                supabaseConfigured
                  ? 'bg-ok-tint text-ok border border-ok-tint'
                  : 'bg-amber-tint text-amber border border-amber-tint'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  supabaseConfigured ? 'bg-ok' : 'bg-amber'
                }`}
              />
              {supabaseConfigured ? 'Connected' : 'Not connected'}
            </span>
          </div>

          <p className="text-[13px] text-ink-3">
            Supabase holds the accounts and the readings your boards send.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Project URL
              </label>
              <input
                type="url"
                placeholder="https://your-project.supabase.co"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-line text-ink"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-ink mb-1">
                Anon key
              </label>
              <div className="relative">
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  className="w-full text-[13px] px-3 py-2 border border-line rounded-md outline-none focus:border-line text-ink"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[13px] text-ink-3">
              Credentials can also be stored in <code className="bg-raised px-1 py-0.5 rounded-md text-ink">.env</code> as <code className="bg-raised px-1 py-0.5 rounded-md text-ink">VITE_SUPABASE_URL</code> and <code className="bg-raised px-1 py-0.5 rounded-md text-ink">VITE_SUPABASE_ANON_KEY</code>.
            </span>
            <button
              type="button"
              onClick={() => {
                setSupabaseCredentials(sbUrl, sbKey);
                setSbSavedNotice(true);
                setTimeout(() => setSbSavedNotice(false), 3000);
              }}
              className="px-3.5 py-1.5 bg-ink hover:bg-ink-2 text-white rounded-md text-[13px] font-medium cursor-pointer flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-water-deep" />
              <span>Connect Supabase</span>
            </button>
          </div>

          {sbSavedNotice && (
            <p className="text-[13px] text-ok font-medium tabular-nums">
              ✓ Supabase connection keys updated and re-initialized.
            </p>
          )}
        </div>

        {/* Save and Rerun Bar */}
        <div className="p-4 bg-white rounded-lg border border-line flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[13px]">
            {isSaved ? (
              <span className="text-ok font-medium flex items-center gap-1 tabular-nums">
                <CheckCircle2 className="w-4 h-4" />
                Saved
              </span>
            ) : (
              <span className="text-ink-3">
                Save and re-check also applies the new rules to old readings
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 bg-white hover:bg-page text-ink border border-line rounded-md text-[13px] font-medium transition-colors cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={handleRerun}
              className="px-4 py-2 bg-ink hover:bg-ink-2 text-white rounded-md text-[13px] font-medium transition-colors cursor-pointer"
            >
              Save and re-check
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
