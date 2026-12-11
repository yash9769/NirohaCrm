import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { rupeesToPaise } from '../../domain/money';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';
import { changeStage } from './api';

/** Move a lead to another stage. Lost needs a reason and Won needs the order value (same rules as the lead page). */
export function MoveStageDialog({ lead, initialTo, onClose, onMoved }: { lead: Lead; initialTo?: Stage; onClose: () => void; onMoved: (to: Stage) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const choices = STAGES.filter((s) => s !== lead.stage);
  const [to, setTo] = useState<Stage>(initialTo && initialTo !== lead.stage ? initialTo : choices[0]);
  const [note, setNote] = useState(''); const [reason, setReason] = useState(''); const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await changeStage(lead, { to, note: note || undefined, lostReason: reason || undefined, wonValuePaise: to === 'won' ? rupeesToPaise(value) : undefined }, user!.uid);
      toast(`${lead.name} moved to ${STAGE_LABEL[to]}`); onMoved(to); onClose();
    } catch { setErr('That could not be saved. Check the fields and try again.'); setBusy(false); }
  }
  return (
    <Modal title={`Move ${lead.name}`} onClose={onClose}>
      <form onSubmit={submit} aria-label="Move lead to a stage" style={{ display: 'grid', gap: 14 }}>
        <p className="muted">Now in <b>{STAGE_LABEL[lead.stage]}</b>.</p>
        <label className="field">Move to
          <select value={to} onChange={(e) => setTo(e.target.value as Stage)}>{choices.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
        {to === 'lost' && <label className="field">Why was it lost? (required)<input value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus /></label>}
        {to === 'won' && <label className="field">Order value in ₹ (required)<input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus /></label>}
        <label className="field">Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {err && <p className="error" role="alert" style={{ color: 'var(--brick)' }}>{err}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Moving…' : `Move to ${STAGE_LABEL[to]}`}</button></div>
      </form>
    </Modal>
  );
}
