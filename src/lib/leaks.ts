import type { AlertSeverity, AnomalyAlert, AppSettings, Building, Inspection } from '../types';
import { calculateBuildingPriorityScore } from '../services/priorityScorer';
import { byUrgency, isAlertOpen, isJobClosed, RULE_LABEL, type Tone } from './labels';

/** Where a leak is on its way from alert to repair. */
export type LeakStage = 'new' | 'sent' | 'repair' | 'done';

export const STAGE: Record<LeakStage, { label: string; tone: Tone }> = {
  new: { label: 'Needs a plumber', tone: 'wet' },
  sent: { label: 'Plumber sent', tone: 'water' },
  repair: { label: 'Needs repair', tone: 'amber' },
  done: { label: 'Closed', tone: 'ok' },
};

/** One leak from start to finish: its alerts, and the plumber's job once there is one. */
export interface Leak {
  /** The id of its first alert, or of the job when nobody raised an alert. It stays the same through every stage. */
  id: string;
  buildingId: string;
  buildingName: string;
  problem: string;
  stage: LeakStage;
  urgency: AlertSeverity;
  /** Orders leaks of the same urgency, highest first. */
  score: number;
  alert?: AnomalyAlert;
  alerts: AnomalyAlert[];
  job?: Inspection;
}

/** The same problem in the same place, so a second alert for it is not a second leak. */
export const sameProblem = (a: AnomalyAlert, b: AnomalyAlert) => a.buildingId === b.buildingId && a.rule === b.rule && a.deviceId === b.deviceId;

function jobStage(job: Inspection): LeakStage {
  if (isJobClosed(job)) return 'done';
  if (job.status === 'Repair Required' || job.status === 'Repair Completed' || job.status === 'Verification Pending') return 'repair';
  return job.findings?.leakConfirmed === 'Yes' ? 'repair' : 'sent';
}

export function buildLeaks(alerts: AnomalyAlert[], jobs: Inspection[], buildings: Building[], settings: AppSettings): Leak[] {
  const left = new Set(alerts);
  const take = (test: (a: AnomalyAlert) => boolean) => {
    const taken = [...left].filter(test);
    taken.forEach((a) => left.delete(a));
    return taken;
  };
  const worstFirst = (a: AnomalyAlert, b: AnomalyAlert) => byUrgency(a.severity, b.severity) || b.estimatedExcessLitres - a.estimatedExcessLitres;
  const scores = new Map(buildings.map((b) => [b.id, calculateBuildingPriorityScore(b, alerts, settings).score]));
  const leaks: Leak[] = [];

  const add = (list: AnomalyAlert[], job?: Inspection) => {
    const alert = list.find((a) => a.id === job?.alertId) ?? list[0];
    const buildingId = job?.buildingId ?? alert.buildingId;
    const stage = job ? jobStage(job) : isAlertOpen(alert) ? 'new' : 'done';
    leaks.push({
      id: job ? job.alertId ?? job.id : alert.id,
      buildingId,
      buildingName: job?.buildingName ?? alert.buildingName,
      problem: alert ? (stage === 'done' && alert.rule === 'SENSOR_WET' ? 'Sensor was wet' : RULE_LABEL[alert.rule]) : job?.findings?.causeSuspected || job?.repair?.repairDescription || 'Routine check',
      stage,
      urgency: list[0]?.severity ?? job!.priorityTier,
      score: scores.get(buildingId) ?? 0,
      alert,
      alerts: list,
      job,
    });
  };

  // Alerts that belong to a job by number come first, so a look-alike never takes them.
  const owned = new Map(jobs.map((job) => [job, take((a) => a.id === job.alertId || a.inspectionId === job.id)]));
  for (const job of jobs) {
    const list = owned.get(job)!;
    if (!isJobClosed(job) && list.length > 0) list.push(...take((a) => isAlertOpen(a) && list.some((o) => sameProblem(o, a))));
    // Older jobs do not name their alert.
    if (isJobClosed(job) && list.length === 0) list.push(...take((a) => !isAlertOpen(a) && a.buildingId === job.buildingId));
    add(list.sort(worstFirst), job);
  }
  for (const alert of [...left].filter(isAlertOpen).sort(worstFirst)) {
    if (left.has(alert)) add(take((a) => isAlertOpen(a) && sameProblem(a, alert)).sort(worstFirst));
  }
  [...left].forEach((a) => add([a]));

  // Critical first, low last. A wet sensor is certain, so it leads its group.
  return leaks.sort((a, b) => byUrgency(a.urgency, b.urgency) || Number(b.alert?.rule === 'SENSOR_WET') - Number(a.alert?.rule === 'SENSOR_WET') || b.score - a.score);
}

/** When a finished leak was finished. */
export const closedAt = (leak: Leak) => leak.job?.repair?.completedAt ?? leak.alert?.resolvedAt ?? leak.job?.findings?.inspectedAt ?? leak.job?.createdAt ?? '';
