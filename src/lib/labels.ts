import type { AlertSeverity, AlertStatus, AnomalyAlert, AnomalyStatus, Building, DetectionRuleType, Inspection, InspectionStatus } from '../types';

export type Tone = 'wet' | 'amber' | 'water' | 'ok' | 'none';

/** Short names for the detection rules, the same words the website uses. */
export const RULE_LABEL: Record<DetectionRuleType, string> = {
  SENSOR_WET: 'Sensor is wet',
  SPIKE: 'Sudden spike',
  CONTINUOUS_OVERNIGHT: 'Flow all night',
  REPEATED_NIGHTTIME: 'Same time every night',
};

export const JOB_STATUS: Record<InspectionStatus, { label: string; tone: Tone }> = {
  None: { label: 'Not assigned', tone: 'none' },
  Open: { label: 'Open', tone: 'wet' },
  Assigned: { label: 'Assigned', tone: 'amber' },
  Inspecting: { label: 'Inspecting', tone: 'water' },
  'Repair Required': { label: 'Needs repair', tone: 'amber' },
  'Repair Completed': { label: 'Repaired', tone: 'water' },
  'Verification Pending': { label: 'Checking repair', tone: 'water' },
  Verified: { label: 'Done', tone: 'ok' },
  'False Positive': { label: 'False alarm', tone: 'none' },
  'Closed Without Repair': { label: 'Closed', tone: 'none' },
};

export const ALERT_STATUS: Record<AlertStatus, { label: string; tone: Tone }> = {
  New: { label: 'New', tone: 'wet' },
  Acknowledged: { label: 'Seen', tone: 'amber' },
  'Under Investigation': { label: 'Being checked', tone: 'water' },
  'Inspection Created': { label: 'Inspection sent', tone: 'water' },
  Resolved: { label: 'Fixed', tone: 'ok' },
  'False Positive': { label: 'False alarm', tone: 'none' },
};

export const URGENCY_TONE: Record<AlertSeverity, Tone> = { Critical: 'wet', High: 'amber', Medium: 'water', Low: 'none' };

export const BUILDING_STATUS: Record<AnomalyStatus, { label: string; tone: Tone }> = {
  'Suspected Leak': { label: 'Possible leak', tone: 'wet' },
  'High Flow': { label: 'High use', tone: 'amber' },
  'Under Inspection': { label: 'Being inspected', tone: 'water' },
  Normal: { label: 'Normal', tone: 'ok' },
};

const CLOSED: InspectionStatus[] = ['Verified', 'False Positive', 'Closed Without Repair'];
export const isJobClosed = (job: Inspection) => CLOSED.includes(job.status);

export const isAlertOpen = (a: AnomalyAlert) => a.status !== 'Resolved' && a.status !== 'False Positive';

const SEVERITY: AlertSeverity[] = ['Critical', 'High', 'Medium', 'Low'];

/** Sorts critical first and low last. */
export const byUrgency = (a: AlertSeverity, b: AlertSeverity) => SEVERITY.indexOf(a) - SEVERITY.indexOf(b);

/** What a job is about in a few words. */
export function jobProblem(job: Inspection, alerts: AnomalyAlert[]): string {
  const alert = alerts.find((a) => a.id === job.alertId);
  return alert ? RULE_LABEL[alert.rule] : job.findings?.causeSuspected ?? job.id;
}

/** The one open alert that best explains why a building is flagged. */
export function mainAlert(alerts: AnomalyAlert[], buildingId: string): AnomalyAlert | undefined {
  return alerts
    .filter((a) => a.buildingId === buildingId && isAlertOpen(a))
    .sort((a, b) => byUrgency(a.severity, b.severity))[0];
}

/** Extra litres a day, worked out the same way the urgency score does it. */
export function extraPerDay(b: Building, alerts: AnomalyAlert[]): number {
  const flagged = alerts.filter((a) => a.buildingId === b.id && isAlertOpen(a)).reduce((sum, a) => sum + a.estimatedExcessLitres, 0);
  return Math.max(0, flagged, b.currentDailyLitres - b.expectedDailyLitres);
}

export const litres = (n: number) => `${Math.round(n).toLocaleString()} L`;
