import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal } from './ui';

interface Options { title: string; text?: string; confirmLabel?: string; danger?: boolean; noteLabel?: string; noteRequired?: boolean }
type Ask = (o: Options) => Promise<{ note: string } | null>;
const Ctx = createContext<Ask>(async () => null);

/** In-app replacement for window.confirm / window.prompt: readable on phones, keyboard friendly, optional note field. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [note, setNote] = useState('');
  const resolver = useRef<((v: { note: string } | null) => void) | null>(null);
  const ask = useCallback<Ask>((o) => new Promise((resolve) => { resolver.current = resolve; setNote(''); setOpts(o); }), []);
  const close = (v: { note: string } | null) => { resolver.current?.(v); resolver.current = null; setOpts(null); };
  return (
    <Ctx.Provider value={ask}>
      {children}
      {opts && (
        <Modal title={opts.title} onClose={() => close(null)}>
          <form onSubmit={(e) => { e.preventDefault(); close({ note: note.trim() }); }} style={{ display: 'grid', gap: 14 }} aria-label={opts.title}>
            {opts.text && <p style={{ color: 'var(--ink-2)' }}>{opts.text}</p>}
            {opts.noteLabel && <label className="field">{opts.noteLabel}<input value={note} onChange={(e) => setNote(e.target.value)} required={opts.noteRequired} autoFocus /></label>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => close(null)}>Cancel</button>
              <button className={`btn ${opts.danger ? 'btn-danger' : 'btn-primary'}`} data-confirm autoFocus={!opts.noteLabel}>{opts.confirmLabel ?? 'Confirm'}</button>
            </div>
          </form>
        </Modal>)}
    </Ctx.Provider>
  );
}
export const useConfirm = () => useContext(Ctx);
