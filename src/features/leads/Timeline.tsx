import { fmtDate, type UserMap } from '../../firebase/data';
import { STAGE_LABEL, type Interaction } from '../../domain/types';
import { Icon, type IconName } from '../../components/Icon';
import { Empty } from '../../components/ui';

const META: Record<string, [string, IconName]> = {
  call: ['Call', 'phone'], whatsapp: ['WhatsApp', 'chat'], email: ['Email', 'mail'], meeting: ['Meeting', 'users'],
  site_visit: ['Site visit', 'pin'], note: ['Note', 'note'], stage_change: ['Stage changed', 'stage'], document: ['Document', 'doc'],
};

export function Timeline({ items, users }: { items: Interaction[]; users: UserMap }) {
  if (!items.length) return <Empty icon="history" title="No history yet" text="Calls, visits and stage changes will appear here." />;
  return (
    <ul className="timeline">
      {items.map((i) => {
        const [label, icon] = META[i.type] ?? [i.type, 'note'];
        return (
          <li key={i.id}>
            <span className={`tl-icon ${i.type}`}><Icon name={icon} size={16} /></span>
            <div className="tl-main">
              <div className="tl-title">
                {label}
                {i.type === 'stage_change' && i.fromStage && i.toStage && <span className="muted" style={{ fontWeight: 500 }}>{STAGE_LABEL[i.fromStage]} → {STAGE_LABEL[i.toStage]}</span>}
                {i.type === 'site_visit' && i.visitAt && <span className="muted" style={{ fontWeight: 500 }}>visited {fmtDate(i.visitAt)}</span>}
              </div>
              {i.outcome && <div className="tl-body">Outcome: {i.outcome}</div>}
              {i.body && <div className="tl-body">{i.body}</div>}
              <span className="tl-meta"><span>{users[i.createdBy]?.displayName ?? 'Unknown'}</span><span>{fmtDate(i.createdAt)}</span></span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
