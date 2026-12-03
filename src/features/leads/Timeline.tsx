import { fmtDate, type UserMap } from '../../firebase/data';
import { STAGE_LABEL, type Interaction } from '../../domain/types';

const LABEL: Record<string, string> = {
  call: 'Call', whatsapp: 'WhatsApp', email: 'Email', meeting: 'Meeting', site_visit: 'Site visit',
  note: 'Note', stage_change: 'Stage change', document: 'Document',
};

export function Timeline({ items, users }: { items: Interaction[]; users: UserMap }) {
  if (!items.length) return <p className="hint">No history yet.</p>;
  return (
    <ul className="tl">
      {items.map((i) => (
        <li key={i.id}>
          <b>{LABEL[i.type] ?? i.type}</b>
          {i.type === 'stage_change' && i.fromStage && i.toStage && <> — {STAGE_LABEL[i.fromStage]} → {STAGE_LABEL[i.toStage]}</>}
          {i.type === 'site_visit' && i.visitAt && <> — visited {fmtDate(i.visitAt)}</>}
          {i.outcome && <> — outcome: {i.outcome}</>}
          {i.body && <div>{i.body}</div>}
          <small>{users[i.createdBy]?.displayName ?? 'Unknown'} · {fmtDate(i.createdAt)}</small>
        </li>
      ))}
    </ul>
  );
}
