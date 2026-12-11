import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { STAGE_LABEL, type QuoteStatus, type Stage } from '../domain/types';

const PATH: Stage[] = ['new_lead', 'contacted', 'site_visit', 'quotation_sent', 'negotiation', 'won'];

export function PageHeader({ title, sub, actions, back, badge }: {
  title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }; badge?: ReactNode;
}) {
  usePageTitle(typeof title === 'string' ? title : undefined);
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

/** WCAG 2.4.2: each screen gets its own browser-tab title. */
export function usePageTitle(title?: string) {
  useEffect(() => { document.title = title ? `${title} | Niroha CRM` : 'Niroha CRM'; }, [title]);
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

/** Stage as a 6-step progress meter + label: stages are a sequence, so the meter shows how far a deal has come. */
export function StageBadge({ stage }: { stage: Stage }) {
  const at = PATH.indexOf(stage); // -1 for lost
  return (
    <span className={`stage${stage === 'won' ? ' won' : stage === 'lost' ? ' lost' : ''}`} title={`Stage: ${STAGE_LABEL[stage]}`}>
      <span className="segs" aria-hidden="true">{PATH.map((s, i) => <i key={s} className={stage === 'won' ? 'on' : i < at ? 'on' : i === at ? 'now' : ''} />)}</span>
      {STAGE_LABEL[stage]}
    </span>
  );
}
const Q_LABEL: Record<QuoteStatus, string> = { draft: 'Draft', issued: 'Issued', accepted: 'Accepted', rejected: 'Rejected', cancelled: 'Cancelled' };
export const QuoteBadge = ({ status }: { status: QuoteStatus }) => <span className={`tag ${status}`}>{Q_LABEL[status]}</span>;
export const Tag = ({ kind = '', children }: { kind?: string; children: ReactNode }) => <span className={`tag ${kind}`}>{children}</span>;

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

export const Loading = ({ label = 'Loading…' }: { label?: string }) => (
  <div className="loading" role="status" aria-label={label}>
    <span className="sr-only">{label}</span>
    <div className="sk card" /><div className="sk card" style={{ animationDelay: '.1s' }} /><div className="sk" style={{ width: '60%' }} />
  </div>
);

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info' | 'ok' | 'warn'; children: ReactNode }) {
  if (!children) return null;
  const icon: IconName = kind === 'ok' ? 'check' : kind === 'info' ? 'alert' : 'alert';
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}><Icon name={icon} size={17} /><div>{children}</div></div>;
}

export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // move focus into the dialog (first field if any), and give it back when the dialog closes
    const first = box.current?.querySelector<HTMLElement>('input, select, textarea');
    (first ?? box.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && box.current) { // keep Tab inside the dialog
        const f = [...box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea')];
        if (!f.length) return;
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [onClose]);
  // rendered at the end of <body>: never nested inside a page's own form
  return createPortal((
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} ref={box}>
        <div className="card-head"><h2>{title}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button></div>
        <div className="card-body">{children}</div>
        {footer && <div className="form-foot">{footer}</div>}
      </div>
    </div>
  ), document.body);
}

/** Follow-up chip: red when overdue, amber when due today. */
export function DueChip({ at }: { at?: { toDate(): Date } | null }) {
  if (!at) return null;
  const d = at.toDate(); const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const overdue = d.getTime() < now.getTime() && !sameDay;
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const label = sameDay ? `Today, ${time}` : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return <span className={`due${overdue ? ' overdue' : sameDay ? ' today' : ''}`}><Icon name="clock" size={13} />{overdue ? `Overdue, ${label}` : label}</span>;
}
