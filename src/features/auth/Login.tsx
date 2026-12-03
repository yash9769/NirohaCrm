import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase/init';
import { useAuth } from './AuthContext';
import { Icon, SunMark } from '../../components/Icon';
import { Alert } from '../../components/ui';

export function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await login(email.trim(), password); }
    catch { setMsg({ kind: 'error', text: 'Sign-in failed. Check your email and password.' }); }
    setBusy(false);
  }
  async function reset() {
    if (!email.trim()) { setMsg({ kind: 'info', text: 'Enter your email first, then click "Forgot password?".' }); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); } catch { /* do not reveal whether the account exists */ }
    setMsg({ kind: 'info', text: 'If that email has an account, a reset link has been sent.' });
  }
  return (
    <main className="login">
      <section className="login-art">
        <div className="brand"><span className="brand-mark"><SunMark /></span><div className="brand-text"><b>Niroha</b><span>Solar Solutions</span></div></div>
        <div>
          <h2>From first enquiry to a signed solar quotation.</h2>
          <p>Leads, site visits, customers, quotations and bills in one place.</p>
          <ul>
            <li><Icon name="check" />Pipeline with full history of every call and visit</li>
            <li><Icon name="check" />Quotations priced from your own catalog</li>
            <li><Icon name="check" />Detailed or summary print, GST-ready</li>
          </ul>
        </div>
        <small style={{ color: '#9fc6b6' }}>Niroha Ecotech Foundation · Belapur, Navi Mumbai</small>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div><h1>Welcome back</h1><p className="muted" style={{ marginTop: 6 }}>Sign in to Niroha Solar CRM</p></div>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <label className="field">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="username" /></label>
          <label className="field">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
          <button className="btn btn-primary btn-block" style={{ height: 42 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <button type="button" className="btn btn-ghost" onClick={reset}>Forgot password?</button>
        </form>
      </section>
    </main>
  );
}
