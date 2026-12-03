import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { STAGE_LABEL, type QuoteStatus, type Stage } from '../domain/types';

export function PageHeader({ title, sub, actions, back, badge }: {
  title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }; badge?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div style={{ minWidth: 0 }}>
        {back && <Link className="back" to={back.to}><Icon name="back" size={15} />{back.label}</Link>}
        <div className="title-row"><h1>{title}</h1>{badge}</div>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, sub, actions, children, className = '', bodyClass = '' }: {
  title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && <div className="card-head"><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div>{actions}</div>}
      <div className={`card-body ${bodyClass}`}>{children}</div>
    </section>
  );
}

export const StageBadge = ({ stage }: { stage: Stage }) => <span className={`badge s-${stage}`}>{STAGE_LABEL[stage]}</span>;
const Q_LABEL: Record<QuoteStatus, string> = { draft: 'Draft', issued: 'Issued', accepted: 'Accepted', rejected: 'Rejected', cancelled: 'Cancelled' };
export const QuoteBadge = ({ status }: { status: QuoteStatus }) => <span className={`badge q-${status}`}>{Q_LABEL[status]}</span>;

export function Avatar({ name, lg }: { name: string; lg?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  return <span className={`avatar${lg ? ' lg' : ''}`} aria-hidden="true">{initials || '?'}</span>;
}

export function Empty({ icon = 'doc', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ico"><Icon name={icon} size={22} /></div>
      <h3>{title}</h3>{text && <p>{text}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export const Loading = ({ label = 'Loading…' }: { label?: string }) => <div className="loading"><span className="spinner" />{label}</div>;

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info' | 'ok' | 'warn'; children: ReactNode }) {
  if (!children) return null;
  const icon: IconName = kind === 'ok' ? 'check' : kind === 'info' ? 'alert' : 'alert';
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}><Icon name={icon} size={17} /><div>{children}</div></div>;
}

export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="card-head"><h2>{title}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button></div>
        <div className="card-body">{children}</div>
        {footer && <div className="form-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Follow-up chip: red when overdue, amber when due today. */
export function DueChip({ at }: { at?: { toDate(): Date } | null }) {
  if (!at) return null;
  const d = at.toDate(); const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const overdue = d.getTime() < now.getTime() && !sameDay;
  const label = sameDay ? `Today ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return <span className={`due${overdue ? ' overdue' : sameDay ? ' today' : ''}`}><Icon name="clock" size={12} />{overdue ? `${label} · overdue` : label}</span>;
}
