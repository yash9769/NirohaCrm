import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase/init';
import { useAuth } from './AuthContext';

export function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('');
    try { await login(email.trim(), password); }
    catch { setMsg('Sign-in failed. Check your email and password.'); }
    setBusy(false);
  }
  async function reset() {
    if (!email.trim()) { setMsg('Enter your email first, then click "Forgot password".'); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); } catch { /* do not reveal whether the account exists */ }
    setMsg('If that email has an account, a reset link has been sent.');
  }
  return (
    <main className="login">
      <form onSubmit={submit} className="card">
        <h1>Niroha Solar CRM</h1>
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {msg && <p className="notice">{msg}</p>}
        <button disabled={busy}>Sign in</button>
        <button type="button" className="link" onClick={reset}>Forgot password</button>
      </form>
    </main>
  );
}
