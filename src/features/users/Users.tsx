import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../../components/Toast';
import { resetUsersCache } from '../../firebase/data';
import { collection, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { db, firebaseConfig, pointAuthAtEmulator } from '../../firebase/init';
import { useAuth } from '../auth/AuthContext';
import type { Role, UserProfile } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Avatar, Card, PageHeader } from '../../components/ui';

type Row = UserProfile & { id: string };

/** Admin-only screen. New logins are created through a throw-away second Firebase app
 *  so the admin stays signed in (no Cloud Functions / Admin SDK on the free plan). */
export function Users() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ email: '', displayName: '', password: '', role: 'staff' as Role });

  const load = useCallback(async () => {
    resetUsersCache();
    const s = await getDocs(collection(db, 'users'));
    setRows(s.docs.map((d) => ({ id: d.id, ...(d.data() as UserProfile) })));
  }, []);
  useEffect(() => { load().catch((e) => setErr(String(e))); }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault(); setErr('');
    const second = initializeApp(firebaseConfig, 'secondary-' + Date.now());
    try {
      const secondAuth = getAuth(second);
      pointAuthAtEmulator(secondAuth);
      const cred = await createUserWithEmailAndPassword(secondAuth, f.email.trim(), f.password);
      await signOut(secondAuth);
      await setDoc(doc(db, 'users', cred.user.uid), {
        email: f.email.trim(), displayName: f.displayName.trim(), role: f.role, active: true,
        createdAt: serverTimestamp(), createdBy: user!.uid,
      });
      setF({ email: '', displayName: '', password: '', role: 'staff' }); toast('User added. Ask them to use \u201cForgot password?\u201d to set their own password.');
      await load();
    } catch (ex) {
      const code = (ex as { code?: string }).code ?? '';
      setErr(code.includes('email-already-in-use') ? 'That email already has a login. Use a different email, or reactivate the existing user.'
        : code.includes('weak-password') ? 'Password must be at least 6 characters.'
        : code.includes('invalid-email') ? 'That email address is not valid.' : 'Could not create the user. Please try again.');
    }
    finally { await deleteApp(second); }
  }
  async function patch(id: string, p: Partial<UserProfile>) {
    setErr('');
    try { await updateDoc(doc(db, 'users', id), p); await load(); toast(p.active === false ? 'User deactivated' : p.active === true ? 'User activated' : 'Role updated'); }
    catch { setErr('Update refused (you cannot change your own role or deactivate yourself).'); }
  }

  return (
    <>
      <PageHeader title="Users" sub="People who can sign in to the CRM. Deactivating someone blocks access immediately." />
      <Alert>{err}</Alert>
      <div className="cols">
        <div className="card"><div className="table-wrap"><table className="table stack">
          <thead><tr><th>Name</th><th>Role</th><th>Status</th><th className="r" /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="cell-main"><div className="person"><Avatar name={r.displayName} /><div><div className="primary">{r.displayName}{r.id === user?.uid && <span className="subtle"> (you)</span>}</div><div className="secondary">{r.email}</div></div></div></td>
              <td data-label="Role">{r.id === user?.uid ? <span className={`tag ${r.role}`}>{r.role === 'admin' ? 'Admin' : 'Staff'}</span>
                : <select style={{ width: 110, height: 32 }} value={r.role} onChange={(e) => patch(r.id, { role: e.target.value as Role })} aria-label={`Role for ${r.displayName}`}>
                  <option value="staff">Staff</option><option value="admin">Admin</option></select>}</td>
              <td data-label="Status"><span className={`tag ${r.active ? 'active' : 'inactive'}`}>{r.active ? 'Active' : 'Deactivated'}</span></td>
              <td className="r cell-actions">{r.id !== user?.uid && <button className={`btn btn-sm${r.active ? ' btn-danger' : ''}`} onClick={() => patch(r.id, { active: !r.active })}>{r.active ? 'Deactivate' : 'Activate'}</button>}</td>
            </tr>))}
          </tbody>
        </table></div></div>
        <Card title="Add user" sub="Creates a login for a new team member">
          <form onSubmit={add} style={{ display: 'grid', gap: 12 }} aria-label="Add user">
            <label className="field">Full name<input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} required /></label>
            <label className="field">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
            <label className="field">Temporary password<input type="password" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required placeholder="At least 6 characters" /></label>
            <label className="field">Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}><option value="staff">Staff</option><option value="admin">Admin</option></select></label>
            <button className="btn btn-primary"><Icon name="plus" size={16} />Add user</button>
            <p className="subtle" style={{ fontSize: 12.5 }}>Ask them to use "Forgot password?" on the sign-in page to set their own password.</p>
          </form>
        </Card>
      </div>
    </>
  );
}
