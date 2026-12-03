import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { collection, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { db, firebaseConfig, pointAuthAtEmulator } from '../../firebase/init';
import { useAuth } from '../auth/AuthContext';
import type { Role, UserProfile } from '../../domain/types';

type Row = UserProfile & { id: string };

/** Admin-only screen. New logins are created through a throw-away second Firebase app
 *  so the admin stays signed in (no Cloud Functions / Admin SDK on the free plan). */
export function Users() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ email: '', displayName: '', password: '', role: 'staff' as Role });

  const load = useCallback(async () => {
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
      setF({ email: '', displayName: '', password: '', role: 'staff' });
      await load();
    } catch (ex) { setErr(ex instanceof Error ? ex.message : 'Could not create user'); }
    finally { await deleteApp(second); }
  }
  async function patch(id: string, p: Partial<UserProfile>) {
    setErr('');
    try { await updateDoc(doc(db, 'users', id), p); await load(); }
    catch { setErr('Update refused (you cannot change your own role or deactivate yourself).'); }
  }

  return (
    <section>
      <h2>Users</h2>
      {err && <p className="error">{err}</p>}
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.displayName}</td><td>{r.email}</td>
            <td>
              <select value={r.role} disabled={r.id === user?.uid} onChange={(e) => patch(r.id, { role: e.target.value as Role })}>
                <option value="staff">Staff</option><option value="admin">Admin</option>
              </select>
            </td>
            <td>{r.active ? 'Active' : 'Deactivated'}</td>
            <td>{r.id !== user?.uid && <button onClick={() => patch(r.id, { active: !r.active })}>{r.active ? 'Deactivate' : 'Activate'}</button>}</td>
          </tr>))}
        </tbody>
      </table>
      <h3>Add user</h3>
      <form onSubmit={add} className="row-form">
        <input placeholder="Full name" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} required />
        <input type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input type="password" placeholder="Temporary password (min 6)" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}><option value="staff">Staff</option><option value="admin">Admin</option></select>
        <button>Add</button>
      </form>
      <p className="hint">Tell the person to use "Forgot password" on the login page to set their own password.</p>
    </section>
  );
}
