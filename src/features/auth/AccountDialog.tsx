import { useState, type FormEvent } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from './AuthContext';

/** The signed-in person's own details, and a way to change their own password (no admin or developer needed). */
export function AccountDialog({ onClose }: { onClose: () => void }) {
  const { user, profile, logout } = useAuth();
  const toast = useToast();
  const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  async function change(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (next.length < 8) return setErr('Use at least 8 characters for the new password.');
    if (next !== again) return setErr('The two new passwords are not the same.');
    if (next === cur) return setErr('The new password must be different from the current one.');
    if (!user?.email) return setErr('This account has no email address.');
    setBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, cur)); // proves it is really them
      await updatePassword(user, next);
      toast('Password changed. Use the new password next time you sign in.'); onClose();
    } catch (ex) {
      const code = (ex as { code?: string }).code ?? '';
      setErr(code.includes('invalid-credential') || code.includes('wrong-password') ? 'The current password is not correct.'
        : code.includes('weak-password') ? 'That new password is too weak. Use at least 8 characters.'
        : code.includes('too-many-requests') ? 'Too many attempts. Wait a few minutes and try again.' : 'The password could not be changed. Try again.');
      setBusy(false);
    }
  }
  return (
    <Modal title="Your account" onClose={onClose}>
      <dl className="kv" style={{ marginBottom: 20 }}>
        <div><dt>Name</dt><dd>{profile?.displayName}</dd></div>
        <div><dt>Role</dt><dd style={{ textTransform: 'capitalize' }}>{profile?.role}</dd></div>
        <div className="full"><dt>Sign-in email</dt><dd>{user?.email}</dd></div>
      </dl>
      <form onSubmit={change} aria-label="Change password" style={{ display: 'grid', gap: 12 }}>
        <h3>Change password</h3>
        <label className="field">Current password<input type="password" value={cur} onChange={(e) => setCur(e.target.value)} required autoComplete="current-password" /></label>
        <label className="field">New password<input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" /></label>
        <label className="field">New password again<input type="password" value={again} onChange={(e) => setAgain(e.target.value)} required minLength={8} autoComplete="new-password" /></label>
        {err && <p role="alert" style={{ color: 'var(--brick)', fontWeight: 500 }}>{err}</p>}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-danger" onClick={() => { onClose(); logout(); }}>Sign out</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    </Modal>
  );
}
