import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase/init';
import { useAuth } from './AuthContext';
import { Icon, SunMark } from '../../components/Icon';
import { SunArt } from '../../components/SunArt';
import { Alert, usePageTitle } from '../../components/ui';

export function Login() {
  usePageTitle('Sign in');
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
      <section className="login-art" aria-hidden="true">
        <SunArt className="sun-art" id="login-sun-fill" />
        <div className="login-brand"><span className="brand-mark"><SunMark size={28} /></span><div><b>Niroha Solar</b><span>CRM, quotations and billing</span></div></div>
        <div>
          <h2>Every lead, from enquiry to sunrise.</h2>
          <p>Leads, site visits and quotations for the Niroha Solar Solutions team in Belapur.</p>
          <ul className="login-points">
            <li><span className="dot"><Icon name="leads" size={17} /></span>Follow every lead through the pipeline</li>
            <li><span className="dot"><Icon name="quote" size={17} /></span>Quote in minutes, print or share on WhatsApp</li>
            <li><span className="dot"><Icon name="calendar" size={17} /></span>Never miss a site visit or follow-up</li>
          </ul>
        </div>
        <small>Niroha Ecotech Foundation, Navi Mumbai</small>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <span className="mark"><SunMark size={28} /></span>
          <div><h1>Sign in</h1><p className="muted" style={{ marginTop: 4 }}>Use the email your administrator set up for you.</p></div>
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
