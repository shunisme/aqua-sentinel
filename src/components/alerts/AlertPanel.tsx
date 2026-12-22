import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { shortDate } from '../../lib/dates';
import { ALERT_STATUS, isAlertOpen, litres, RULE_LABEL, URGENCY_TONE } from '../../lib/labels';
import { groupUsage } from '../../lib/usage';
import type { AnomalyAlert } from '../../types';
import { DetailPanel, Facts, Note } from '../common/DetailPanel';
import { Choice, Field, FormPanel } from '../common/FormPanel';
import { Status } from '../common/Status';
import { UsageChart } from '../common/UsageChart';

const AROUND = 36 * 3600 * 1000;

interface AlertPanelProps {
  alert: AnomalyAlert;
  onClose: () => void;
  onDispatch: () => void;
}

export const AlertPanel: React.FC<AlertPanelProps> = ({ alert, onClose, onDispatch }) => {
  const { readings, settings, acknowledgeAlert, resolveAlert, markAlertFalsePositive } = useApp();
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState<'fixed' | 'false'>('fixed');
  const [note, setNote] = useState('');
  const open = isAlertOpen(alert);
  const fromSensor = alert.rule === 'SENSOR_WET';

  const usage = useMemo(() => {
    if (fromSensor) return [];
    const at = new Date(alert.detectedAt).getTime();
    return groupUsage(readings.filter((r) => r.buildingId === alert.buildingId && Math.abs(new Date(r.timestamp).getTime() - at) <= AROUND), 'hour');
  }, [readings, alert.buildingId, alert.detectedAt, fromSensor]);

  if (closing) {
    return (
      <FormPanel
        title="Close alert"
        note={alert.buildingName}
        submit="Close alert"
        onClose={() => setClosing(false)}
        onSubmit={() => {
          if (reason === 'fixed') resolveAlert(alert.id, note.trim() || 'Fixed');
          else markAlertFalsePositive(alert.id, note.trim());
          onClose();
        }}
      >
        <Choice label="Why?" columns="grid-cols-2" value={reason} onChange={setReason} options={[['fixed', 'It is fixed'], ['false', 'False alarm']]} />
        <Field label={reason === 'fixed' ? 'What fixed it?' : 'What was it?'}>
          <textarea className="field" rows={3} required value={note} onChange={(e) => setNote(e.target.value.trimStart())} />
        </Field>
      </FormPanel>
    );
  }

  const actions = open ? (
    <>
      {!alert.inspectionId && <button className="btn-primary" data-guide={`dispatch-${alert.id}`} onClick={onDispatch}>Dispatch inspection</button>}
      {alert.status === 'New' && <button className="btn-quiet" onClick={() => acknowledgeAlert(alert.id)}>Mark as seen</button>}
      <button className="btn-quiet" onClick={() => setClosing(true)}>Close alert</button>
    </>
  ) : undefined;

  return (
    <DetailPanel title={RULE_LABEL[alert.rule]} note={alert.buildingName} onClose={onClose} actions={actions}>
      <Facts
        rows={[
          ['Status', <Status tone={ALERT_STATUS[alert.status].tone}>{ALERT_STATUS[alert.status].label}</Status>],
          ['Urgency', <Status tone={URGENCY_TONE[alert.severity]}>{alert.severity}</Status>],
          ['Found', shortDate(alert.detectedAt)],
          alert.estimatedExcessLitres > 0 ? ['Extra water', `${litres(alert.estimatedExcessLitres)}, about RM ${((alert.estimatedExcessLitres / 1000) * settings.waterTariffRMPerM3).toFixed(2)}`] : null,
        ]}
      />
      {usage.length > 1 && <UsageChart points={usage} className="h-44" />}
      <Note title="What happened">{alert.explanation}</Note>
      {open && <Note title="What to do">{alert.recommendedAction}</Note>}
      {alert.resolutionNotes && <Note title="What fixed it">{alert.resolutionNotes}</Note>}
      {alert.falsePositiveReason && <Note title="Why it was a false alarm">{alert.falsePositiveReason}</Note>}
    </DetailPanel>
  );
};
